//! The `files://` protocol: how the page reads the model files opened in the app, and the files they link to
//! (a .blend's or .obj's textures, a .gltf's .bin).
//!
//! Why not the asset protocol: `convertFileSrc` encodes the whole path as one URL segment, so a texture's relative
//! path (`textures/wood.png`, `../shared/wood.png`) can't resolve against the model's URL. Here the URL is the path,
//! `files://localhost/<path>` (`http://files.localhost/<path>` on Windows and Android), each segment percent-encoded
//! (src/tauri-helpers.ts, filesUrl).
//!
//! What it reads:
//! - files the app was opened with, read directly. On iOS a file opened in place (from Files, iCloud Drive, Quick
//!   Look) comes with access for the app; the security-scoped access it may need is held while the app runs
//!   (`opened`, `apple::keep_access`). Read directly, as 0.3.4 did (it copied the file); a coordinated read only
//!   when the direct one fails inside a granted folder. A refused read keeps its reason (take_blocked_reads), which
//!   the load report's details show. Paths are read in their `/private/var` form (`normalize`).
//! - files inside a folder the person gave the app access to (`pick_folder`). iOS, and the sandboxed Mac app, let an
//!   app read only the file it was opened with; a model's textures in other files are out of reach until their folder
//!   is granted. Each granted folder is kept as a bookmark (`folders.json` in the app's data) and accessed again at
//!   launch. They are read through NSFileCoordinator, as Apple asks for folders from the document picker
//!   (https://developer.apple.com/documentation/uikit/providing-access-to-directories): it also downloads a file
//!   that is only in iCloud.
//! - the app's own container (on iOS, a file shared to the app is copied to Documents/Inbox).
//!
//! Any other file is answered 403 and remembered (`take_blocked_reads`), so the page can offer to grant the folder
//! (src/load-report.ts). A file that doesn't exist is a 404. Range requests are answered (the .blend preview reads
//! only the start of the file).

use serde::{Deserialize, Serialize};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime};

#[cfg(any(target_os = "ios", target_os = "macos"))]
use apple::Access;
#[cfg(not(any(target_os = "ios", target_os = "macos")))]
struct Access;

struct Granted {
    path: PathBuf,
    bookmark: Vec<u8>,
    _access: Option<Access>,
}

struct Opened {
    path: PathBuf,
    _access: Option<Access>,
    /// how access was kept when the file was opened, for the reason of a refused read
    how: String,
}

#[derive(Default)]
struct State {
    folders: Vec<Granted>,
    opened: Vec<Opened>,
    /// reads refused since the page last asked (take_blocked_reads)
    blocked: Vec<BlockedRead>,
}

#[derive(Default)]
pub struct Files(Mutex<State>);

/// A read the page was refused, and why (shown in the load report's details)
#[derive(Serialize, Clone)]
pub struct BlockedRead {
    path: String,
    reason: String,
}

/// How a path may be read
enum Reach {
    /// a file the app was opened with: a direct read, then a coordinated one when it's also in a granted folder
    Opened { in_folder: bool },
    /// inside a granted folder: a coordinated read
    Coordinated,
    /// the app's own container
    Own,
    /// outside everything the app was given
    Blocked,
}

impl Files {
    fn reach(&self, path: &Path, own: Option<&Path>) -> Reach {
        if cfg!(not(any(target_os = "ios", target_os = "macos"))) {
            return Reach::Own; // no sandbox: the asset protocol reads any path too
        }
        let state = self.0.lock().unwrap();
        let in_folder = state.folders.iter().any(|f| path.starts_with(&f.path));
        if state.opened.iter().any(|f| f.path == path) {
            Reach::Opened { in_folder }
        } else if in_folder {
            Reach::Coordinated
        } else if own.is_some_and(|own| path.starts_with(own)) {
            Reach::Own
        } else {
            Reach::Blocked
        }
    }

    fn opened_how(&self, path: &Path) -> String {
        let state = self.0.lock().unwrap();
        state.opened.iter().find(|o| o.path == path).map(|o| o.how.clone()).unwrap_or_default()
    }

    fn block(&self, path: &Path, reason: impl Into<String>) {
        let mut state = self.0.lock().unwrap();
        let p = path.to_string_lossy().into_owned();
        let reason = reason.into();
        log::warn!("files://: no access to {p}: {reason}");
        if !state.blocked.iter().any(|b| b.path == p) && state.blocked.len() < 200 {
            state.blocked.push(BlockedRead { path: p, reason });
        }
    }
}

/// `/private/var/...` and `/var/...` are the same folder on iOS and macOS (`/var` links to `/private/var`, likewise
/// `/tmp` and `/etc`): paths come in both forms, so they are compared, and read, in the long one. Not the short one:
/// a sandboxed iPhone app may not follow the `/var` link, so a file opened in place was "Operation not permitted"
/// through `/var/mobile/...` (0.3.5 builds 133-139), while `/private/var/mobile/...` reads (0.3.4 kept iOS's path).
/// `.` and `..` are resolved without touching the disk (the files may not be readable).
pub fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in path.components() {
        match c {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            c => out.push(c),
        }
    }
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    for dir in ["var", "tmp", "etc"] {
        if let Ok(rest) = out.strip_prefix(Path::new("/").join(dir)) {
            return Path::new("/private").join(dir).join(rest);
        }
    }
    out
}

/// A file the app was opened with (RunEvent::Opened). On iOS the app keeps security-scoped access to it while it
/// runs; files shared to the app (Documents/Inbox) need none. Returns the file's URL for the page, in the
/// normalized form, so the page's URLs and the paths here agree.
pub fn opened<R: Runtime>(app: &AppHandle<R>, url: &url::Url) -> String {
    let Ok(path) = url.to_file_path() else { return url.to_string() };
    let path = normalize(&path);
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    let (access, how) = apple::keep_access(&path);
    #[cfg(not(any(target_os = "ios", target_os = "macos")))]
    let (access, how): (Option<Access>, String) = (None, "no sandbox".into());
    log::info!("opened {}: {how}", path.display());
    let files = app.state::<Files>();
    let mut state = files.0.lock().unwrap();
    // opened again: the new access replaces the old one, which may have ended
    state.opened.retain(|o| o.path != path);
    state.opened.push(Opened { path: path.clone(), _access: access, how });
    url::Url::from_file_path(&path).map(|u| u.to_string()).unwrap_or_else(|_| url.to_string())
}

// ---- granted folders ----

#[derive(Serialize, Deserialize)]
struct SavedFolder {
    path: String,
    /// the bookmark's bytes, as hex
    bookmark: String,
}

fn saved_folders_file<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("folders.json"))
}

fn save<R: Runtime>(app: &AppHandle<R>, state: &State) -> Result<(), String> {
    let list: Vec<SavedFolder> = state.folders.iter().map(|f| SavedFolder {
        path: f.path.to_string_lossy().into_owned(),
        bookmark: f.bookmark.iter().map(|b| format!("{b:02x}")).collect(),
    }).collect();
    let file = saved_folders_file(app)?;
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let part = file.with_extension("json.part");
    std::fs::write(&part, serde_json::to_vec_pretty(&list).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(&part, &file).map_err(|e| e.to_string())
}

/// At launch: the granted folders, accessed again from their bookmarks. A bookmark that no longer resolves (the
/// folder was deleted) is dropped; a stale one (the folder moved) is made again.
pub fn load<R: Runtime>(app: &AppHandle<R>) {
    let Ok(file) = saved_folders_file(app) else { return };
    let Ok(bytes) = std::fs::read(&file) else { return };
    let Ok(list) = serde_json::from_slice::<Vec<SavedFolder>>(&bytes) else {
        log::warn!("could not read {}", file.display());
        return;
    };
    let files = app.state::<Files>();
    let mut state = files.0.lock().unwrap();
    let mut changed = false;
    for saved in list {
        let Some(bookmark) = from_hex(&saved.bookmark) else { changed = true; continue };
        match restore(&bookmark) {
            Ok(granted) => {
                changed |= granted.bookmark != bookmark || granted.path.to_string_lossy() != saved.path;
                state.folders.push(granted);
            }
            Err(e) => {
                log::warn!("dropped the folder {}: {e}", saved.path);
                changed = true;
            }
        }
    }
    if changed {
        if let Err(e) = save(app, &state) {
            log::warn!("could not save the folders: {e}");
        }
    }
}

#[cfg(any(target_os = "ios", target_os = "macos"))]
fn restore(bookmark: &[u8]) -> Result<Granted, String> {
    let (url, stale) = apple::resolve(bookmark)?;
    let path = normalize(&apple::path_of(&url).ok_or("the bookmark has no path")?);
    let access = apple::Access::start(url.clone());
    let bookmark = if stale { apple::bookmark_of(&url)? } else { bookmark.to_vec() };
    Ok(Granted { path, bookmark, _access: access })
}

#[cfg(not(any(target_os = "ios", target_os = "macos")))]
fn restore(_bookmark: &[u8]) -> Result<Granted, String> {
    Err("folder access is only needed on iOS and macOS".into())
}

fn from_hex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 {
        return None;
    }
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok()).collect()
}

fn add<R: Runtime>(app: &AppHandle<R>, granted: Granted) -> Result<String, String> {
    let files = app.state::<Files>();
    let mut state = files.0.lock().unwrap();
    let path = granted.path.to_string_lossy().into_owned();
    state.folders.retain(|f| f.path != granted.path);
    state.folders.push(granted);
    save(app, &state)?;
    Ok(path)
}

/// The folders the app was given access to
#[tauri::command]
pub fn list_folders(files: tauri::State<Files>) -> Vec<String> {
    files.0.lock().unwrap().folders.iter().map(|f| f.path.to_string_lossy().into_owned()).collect()
}

/// Takes away the app's access to a folder
#[tauri::command]
pub fn forget_folder<R: Runtime>(app: AppHandle<R>, path: String) -> Result<(), String> {
    let files = app.state::<Files>();
    let mut state = files.0.lock().unwrap();
    let path = normalize(Path::new(&path));
    state.folders.retain(|f| f.path != path); // dropping it stops the access
    save(&app, &state)
}

/// The reads refused since the last call: files the page asked for that are outside what the app was given
#[tauri::command]
pub fn take_blocked_reads(files: tauri::State<Files>) -> Vec<BlockedRead> {
    std::mem::take(&mut files.0.lock().unwrap().blocked)
}

/// Asks the person for a folder (the Files folder picker on iOS, the open panel on the Mac), starting in `start`, and
/// keeps the access. Returns the folder's path, or None when they cancelled.
#[tauri::command]
pub async fn pick_folder<R: Runtime>(app: AppHandle<R>, window: tauri::WebviewWindow<R>, start: Option<String>) -> Result<Option<String>, String> {
    let start = start.map(|s| normalize(Path::new(&s)));
    #[cfg(target_os = "ios")]
    {
        let picked = tauri::async_runtime::spawn_blocking(move || apple::picker::pick(&window, start))
            .await.map_err(|e| e.to_string())??;
        match picked {
            Some(granted) => add(&app, granted).map(Some),
            None => Ok(None),
        }
    }
    #[cfg(target_os = "macos")]
    {
        use tauri_plugin_dialog::DialogExt;
        let _ = window;
        let dialog = app.clone();
        let picked = tauri::async_runtime::spawn_blocking(move || {
            let mut builder = dialog.dialog().file().set_title("Allow access to a folder");
            if let Some(start) = start {
                builder = builder.set_directory(start);
            }
            builder.blocking_pick_folder()
        }).await.map_err(|e| e.to_string())?;
        let Some(picked) = picked else { return Ok(None) };
        let path = picked.into_path().map_err(|e| e.to_string())?;
        // the open panel gave the app access to the folder for now; the bookmark keeps it for later launches
        let bookmark = apple::bookmark_of(&apple::file_url(&path, true))?;
        add(&app, restore(&bookmark)?).map(Some)
    }
    #[cfg(not(any(target_os = "ios", target_os = "macos")))]
    {
        let _ = (app, window, start);
        Err("folder access is only needed on iOS and macOS".into())
    }
}

// ---- the protocol ----

/// The `files` URI scheme handler (registered in lib.rs). Reads happen on a thread of their own: a coordinated read
/// waits while iCloud downloads the file.
pub fn handle<R: Runtime>(app: &AppHandle<R>, request: Request<Vec<u8>>, responder: tauri::UriSchemeResponder) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || responder.respond(respond(&app, &request)));
}

fn respond<R: Runtime>(app: &AppHandle<R>, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let response = respond_inner(app, request);
    log::debug!("files:// {} {} {}", request.method(), response.status().as_u16(), request.uri().path());
    response
}

fn respond_inner<R: Runtime>(app: &AppHandle<R>, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let status = base_status;
    if request.method() == tauri::http::Method::OPTIONS {
        return status(StatusCode::NO_CONTENT);
    }
    let raw = percent_encoding::percent_decode(request.uri().path().as_bytes()).decode_utf8_lossy().into_owned();
    // Windows: /C:/Users/... is C:/Users/...
    let raw = if cfg!(windows) { raw.trim_start_matches('/').to_string() } else { raw };
    let path = normalize(Path::new(&raw));
    if !path.is_absolute() {
        return status(StatusCode::BAD_REQUEST);
    }
    let files = app.state::<Files>();
    let own = app.path().home_dir().ok().map(|h| normalize(&h));
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok()).map(str::to_string);
    let head = request.method() == tauri::http::Method::HEAD;
    let read = |p: &Path| read_file(p, range.as_deref(), head);
    let result = match files.reach(&path, own.as_deref()) {
        Reach::Blocked => {
            files.block(&path, "outside the files and folders the app was given");
            return status(StatusCode::FORBIDDEN);
        }
        Reach::Own => read(&path),
        #[cfg(any(target_os = "ios", target_os = "macos"))]
        Reach::Opened { in_folder } => match read(&path) {
            Err(e) if in_folder && e.kind() != std::io::ErrorKind::InvalidInput => apple::coordinated_read(&path, read),
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {
                files.block(&path, format!("{e}; when opened: {}", files.opened_how(&path)));
                return status(StatusCode::FORBIDDEN);
            }
            r => r,
        },
        #[cfg(not(any(target_os = "ios", target_os = "macos")))]
        Reach::Opened { .. } => read(&path),
        #[cfg(any(target_os = "ios", target_os = "macos"))]
        Reach::Coordinated => apple::coordinated_read(&path, read),
        #[cfg(not(any(target_os = "ios", target_os = "macos")))]
        Reach::Coordinated => read(&path),
    };
    match result {
        Ok(read) => {
            let mut response = with_cors(Response::builder())
                .header(header::CONTENT_TYPE, mime_of(&path))
                .header(header::ACCEPT_RANGES, "bytes")
                .header(header::CONTENT_LENGTH, read.length);
            if let Some((start, end, total)) = read.range {
                response = response.status(StatusCode::PARTIAL_CONTENT)
                    .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{total}"));
            }
            response.body(read.body).unwrap()
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => status(StatusCode::NOT_FOUND),
        Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {
            files.block(&path, e.to_string());
            status(StatusCode::FORBIDDEN)
        }
        Err(e) if e.kind() == std::io::ErrorKind::InvalidInput => status(StatusCode::RANGE_NOT_SATISFIABLE),
        Err(e) => {
            log::warn!("files://: could not read {}: {e}", path.display());
            status(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

fn with_cors(builder: tauri::http::response::Builder) -> tauri::http::response::Builder {
    builder
        // the files can change on disk, and a refused file can be allowed a moment later (pick_folder)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "range")
        .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "content-length, content-range")
}

fn base_status(status: StatusCode) -> Response<Vec<u8>> {
    with_cors(Response::builder()).status(status).body(Vec::new()).unwrap()
}

struct FileRead {
    body: Vec<u8>,
    length: u64,
    /// (first byte, last byte, file size) for a range request
    range: Option<(u64, u64, u64)>,
}

/// The file, or the bytes of a `Range: bytes=a-b` request (one range; `a-`, `-n` too)
fn read_file(path: &Path, range: Option<&str>, head: bool) -> std::io::Result<FileRead> {
    let mut file = std::fs::File::open(path)?;
    let size = file.metadata()?.len();
    let range = match range.and_then(|r| r.strip_prefix("bytes=")).map(|r| r.split(',').next().unwrap_or("").trim()) {
        Some(r) => {
            let (a, b) = r.split_once('-').ok_or(std::io::ErrorKind::InvalidInput)?;
            let (start, end) = match (a.trim(), b.trim()) {
                ("", n) => {
                    let n: u64 = n.parse().map_err(|_| std::io::ErrorKind::InvalidInput)?;
                    (size.saturating_sub(n), size.saturating_sub(1))
                }
                (a, "") => (a.parse().map_err(|_| std::io::ErrorKind::InvalidInput)?, size.saturating_sub(1)),
                (a, b) => (
                    a.parse().map_err(|_| std::io::ErrorKind::InvalidInput)?,
                    b.parse::<u64>().map_err(|_| std::io::ErrorKind::InvalidInput)?.min(size.saturating_sub(1)),
                ),
            };
            if size == 0 || start > end || start >= size {
                return Err(std::io::ErrorKind::InvalidInput.into());
            }
            Some((start, end))
        }
        None => None,
    };
    let (start, length) = match range {
        Some((start, end)) => (start, end - start + 1),
        None => (0, size),
    };
    let mut body = Vec::new();
    if !head {
        file.seek(SeekFrom::Start(start))?;
        body.reserve_exact(length as usize);
        file.take(length).read_to_end(&mut body)?;
    }
    Ok(FileRead { body, length, range: range.map(|(s, e)| (s, e, size)) })
}

fn mime_of(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).as_deref() {
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("avif") => "image/avif",
        Some("gif") => "image/gif",
        Some("bmp") => "image/bmp",
        Some("svg") => "image/svg+xml",
        Some("gltf") => "model/gltf+json",
        Some("glb") => "model/gltf-binary",
        Some("json") => "application/json",
        Some("mtl" | "obj" | "txt") => "text/plain",
        _ => "application/octet-stream",
    }
}

#[cfg(any(target_os = "ios", target_os = "macos"))]
mod apple {
    use super::*;
    use objc2::rc::Retained;
    use objc2::runtime::Bool;
    use objc2_foundation::{
        NSData, NSError, NSFileCoordinator, NSFileCoordinatorReadingOptions, NSString, NSURLBookmarkCreationOptions,
        NSURLBookmarkResolutionOptions, NSURL,
    };
    use std::cell::RefCell;
    use std::ptr::NonNull;

    /// Security-scoped access to a file or folder, held until dropped.
    pub struct Access(Retained<NSURL>);
    // Safety: NSURL is an immutable value object (Swift's URL, which bridges to it, is Sendable). Only
    // start/stopAccessingSecurityScopedResource are called on it.
    unsafe impl Send for Access {}
    unsafe impl Sync for Access {}

    impl Access {
        /// None when the URL isn't security-scoped: the app can read it already
        pub fn start(url: Retained<NSURL>) -> Option<Self> {
            unsafe { url.startAccessingSecurityScopedResource() }.then(|| Self(url))
        }
    }

    impl Drop for Access {
        fn drop(&mut self) {
            unsafe { self.0.stopAccessingSecurityScopedResource() }
        }
    }

    /// Access to a file the app was opened with, kept while the app runs, and how it was kept. iOS gives the app
    /// access to a file opened in place with the URL it delivers, for as long as that URL lives; tao passes on only
    /// its string, so access is started on a URL made from the path, and when that gives none, on the URL of a
    /// bookmark made now, while the delivered URL still gives access (bookmarks keep access, Apple's DTS:
    /// https://developer.apple.com/forums/thread/797469). 0.3.4 copied the file here instead.
    pub fn keep_access(path: &Path) -> (Option<Access>, String) {
        let readable = match std::fs::File::open(path) {
            Ok(_) => "readable".to_string(),
            Err(e) => format!("not readable ({e})"),
        };
        if let Some(access) = Access::start(file_url(path, false)) {
            return (Some(access), format!("{readable}, access started"));
        }
        match bookmark_of(&file_url(path, false)).and_then(|b| resolve(&b)) {
            Ok((url, _)) => match Access::start(url) {
                Some(access) => (Some(access), format!("{readable}, access started from a bookmark")),
                None => (None, format!("{readable}, no access from a bookmark")),
            },
            Err(e) => (None, format!("{readable}, no bookmark: {e}")),
        }
    }

    pub fn file_url(path: &Path, dir: bool) -> Retained<NSURL> {
        NSURL::fileURLWithPath_isDirectory(&NSString::from_str(&path.to_string_lossy()), dir)
    }

    pub fn path_of(url: &NSURL) -> Option<PathBuf> {
        url.path().map(|p| PathBuf::from(p.to_string()))
    }

    fn message(e: &NSError) -> String {
        e.localizedDescription().to_string()
    }

    // The Mac keeps the security scope in the bookmark (read only is all the app needs). On iOS a plain bookmark
    // carries it; iOS has no security-scope option (Apple's DTS: https://developer.apple.com/forums/thread/797469).
    #[cfg(target_os = "macos")]
    const CREATE: NSURLBookmarkCreationOptions = NSURLBookmarkCreationOptions(
        NSURLBookmarkCreationOptions::WithSecurityScope.0 | NSURLBookmarkCreationOptions::SecurityScopeAllowOnlyReadAccess.0,
    );
    #[cfg(target_os = "ios")]
    const CREATE: NSURLBookmarkCreationOptions = NSURLBookmarkCreationOptions(0);
    #[cfg(target_os = "macos")]
    const RESOLVE: NSURLBookmarkResolutionOptions = NSURLBookmarkResolutionOptions::WithSecurityScope;
    #[cfg(target_os = "ios")]
    const RESOLVE: NSURLBookmarkResolutionOptions = NSURLBookmarkResolutionOptions(0);

    pub fn bookmark_of(url: &NSURL) -> Result<Vec<u8>, String> {
        url.bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(CREATE, None, None)
            .map(|d| d.to_vec())
            .map_err(|e| format!("could not keep access: {}", message(&e)))
    }

    /// The bookmark's URL, and whether the bookmark is stale (made again then)
    pub fn resolve(bookmark: &[u8]) -> Result<(Retained<NSURL>, bool), String> {
        let data = NSData::with_bytes(bookmark);
        let mut stale = Bool::NO;
        let url = unsafe {
            NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(&data, RESOLVE, None, &mut stale)
        }.map_err(|e| message(&e))?;
        Ok((url, stale.as_bool()))
    }

    /// Reads under NSFileCoordinator: for a file in iCloud that isn't on the device yet, it waits for the download.
    pub fn coordinated_read<T>(path: &Path, read: impl Fn(&Path) -> std::io::Result<T>) -> std::io::Result<T> {
        let url = file_url(path, false);
        let coordinator = NSFileCoordinator::new();
        let result: RefCell<Option<std::io::Result<T>>> = RefCell::new(None);
        let accessor = block2::StackBlock::new(|u: NonNull<NSURL>| {
            let u = unsafe { u.as_ref() };
            let p = path_of(u).unwrap_or_else(|| path.to_path_buf());
            *result.borrow_mut() = Some(read(&p));
        });
        let mut error: Option<Retained<NSError>> = None;
        coordinator.coordinateReadingItemAtURL_options_error_byAccessor(
            &url,
            NSFileCoordinatorReadingOptions(0),
            Some(&mut error),
            &accessor,
        );
        if let Some(r) = result.into_inner() {
            return r;
        }
        // the coordinator didn't call the accessor: NSCocoaErrorDomain codes from FoundationErrors.h
        let (kind, text) = match &error {
            Some(e) => (match e.code() {
                4 | 260 => std::io::ErrorKind::NotFound, // NSFileNoSuchFileError, NSFileReadNoSuchFileError
                257 => std::io::ErrorKind::PermissionDenied, // NSFileReadNoPermissionError
                _ => std::io::ErrorKind::Other,
            }, message(e)),
            None => (std::io::ErrorKind::Other, "file coordination failed".to_string()),
        };
        Err(std::io::Error::new(kind, text))
    }

    /// The Files folder picker (UIDocumentPickerViewController with the folder type), shown over the app
    #[cfg(target_os = "ios")]
    pub mod picker {
        use super::*;
        use objc2::rc::Retained;
        use objc2::runtime::ProtocolObject;
        use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
        use objc2_foundation::{NSArray, NSObject, NSObjectProtocol};
        use objc2_ui_kit::{UIDocumentPickerDelegate, UIDocumentPickerViewController, UIViewController};
        use objc2_uniform_type_identifiers::UTTypeFolder;
        use std::sync::mpsc::{channel, Sender};

        type Picked = Result<Option<Granted>, String>;

        pub struct Ivars {
            done: RefCell<Option<Sender<Picked>>>,
        }

        define_class!(
            // the picker's delegate: gets the chosen folder (or the cancel) and sends it to pick()
            #[unsafe(super(NSObject))]
            #[thread_kind = MainThreadOnly]
            #[name = "ThreeDViewerFolderPickerDelegate"]
            #[ivars = Ivars]
            pub struct Delegate;

            unsafe impl NSObjectProtocol for Delegate {}

            unsafe impl UIDocumentPickerDelegate for Delegate {
                #[unsafe(method(documentPicker:didPickDocumentsAtURLs:))]
                fn did_pick(&self, _picker: &UIDocumentPickerViewController, urls: &NSArray<NSURL>) {
                    self.finish(urls.firstObject().map(granted).transpose());
                }

                #[unsafe(method(documentPickerWasCancelled:))]
                fn cancelled(&self, _picker: &UIDocumentPickerViewController) {
                    self.finish(Ok(None));
                }
            }
        );

        thread_local! {
            // the picker holds its delegate weakly: it lives here while the picker is shown
            static SHOWN: RefCell<Option<Retained<Delegate>>> = const { RefCell::new(None) };
        }

        impl Delegate {
            fn new(mtm: MainThreadMarker, done: Sender<Picked>) -> Retained<Self> {
                let this = Self::alloc(mtm).set_ivars(Ivars { done: RefCell::new(Some(done)) });
                unsafe { msg_send![super(this), init] }
            }

            fn finish(&self, picked: Picked) {
                if let Some(done) = self.ivars().done.borrow_mut().take() {
                    let _ = done.send(picked);
                }
                SHOWN.with(|s| s.borrow_mut().take());
            }
        }

        /// The chosen folder's URL is security-scoped: access starts now and the bookmark keeps it for later launches.
        fn granted(url: Retained<NSURL>) -> Result<Granted, String> {
            let path = normalize(&path_of(&url).ok_or("the folder has no path")?);
            let access = Access::start(url.clone());
            let bookmark = bookmark_of(&url)?;
            Ok(Granted { path, bookmark, _access: access })
        }

        /// Shows the picker and waits for the choice (call it off the main thread)
        pub fn pick<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>, start: Option<PathBuf>) -> Picked {
            let (done, chosen) = channel();
            let failed = done.clone();
            window.with_webview(move |webview| {
                let Some(mtm) = MainThreadMarker::new() else {
                    let _ = failed.send(Err("not on the main thread".into()));
                    return;
                };
                let controller = webview.view_controller() as *const UIViewController;
                let Some(controller) = (unsafe { controller.as_ref() }) else {
                    let _ = failed.send(Err("the app has no view controller".into()));
                    return;
                };
                let types = NSArray::from_slice(&[unsafe { UTTypeFolder }]);
                let picker = UIDocumentPickerViewController::initForOpeningContentTypes(UIDocumentPickerViewController::alloc(mtm), &types);
                if let Some(start) = &start {
                    picker.setDirectoryURL(Some(&file_url(start, true)));
                }
                let delegate = Delegate::new(mtm, done);
                picker.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
                SHOWN.with(|s| *s.borrow_mut() = Some(delegate));
                controller.presentViewController_animated_completion(&picker, true, None);
            }).map_err(|e| e.to_string())?;
            chosen.recv().map_err(|_| "the folder picker closed without an answer".to_string())?
        }
    }
}
