// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

#[cfg(any(windows, target_os = "linux"))]
use std::env;
use std::sync::Mutex;
use tauri::Manager;
// Opened files are loaded by the page through the asset protocol (asset://), see src/tauri-helpers.ts.
//
// A file can arrive before the page is ready for it: on iOS, a file shared to the app that starts it comes in a
// RunEvent::Opened after the window was made, while the page is still loading. So files wait here until the page
// takes them (take_opened_files, once it can load them); after that each one goes to the page right away.

#[derive(Default)]
struct OpenedFilesState {
    /// files not given to the page yet
    pending: Vec<String>,
    /// the page took the pending files and handles new ones itself (window.onFileOpen)
    page_ready: bool,
}

struct OpenedFiles(Mutex<OpenedFilesState>);

/// iOS: a file opened in place (Files, the open button of Quick Look) stays in its own storage, which the app may
/// read only while it holds security-scoped access to the file. It is copied into the app's cache under that access,
/// and the page loads the copy (one model at a time; the copies are removed when the app starts). A file iOS copied
/// into the app already (shared from another app, in Documents/Inbox) needs no access and is used as it is.
/// The web view covers the whole window, under the status bar and the home indicator: the page keeps clear of them
/// itself (viewport-fit=cover and env(safe-area-inset-*), src/style.css). Since tao 0.38 (UIScene) the view wry puts
/// the web view in starts below the status bar, which left a black band above the page.
#[cfg(target_os = "ios")]
fn webview_covers_window(window: &tauri::WebviewWindow) {
    use objc2::{msg_send, runtime::AnyObject};
    use objc2_foundation::NSRect;
    let _ = window.with_webview(|webview| unsafe {
        let Some(wk) = (webview.inner() as *mut AnyObject).as_ref() else { return };
        let ui_window: *mut AnyObject = msg_send![wk, window];
        let superview: *mut AnyObject = msg_send![wk, superview];
        let (Some(ui_window), Some(superview)) = (ui_window.as_ref(), superview.as_ref()) else { return };
        let before: NSRect = msg_send![wk, frame];
        let bounds: NSRect = msg_send![ui_window, bounds];
        let frame: NSRect = msg_send![superview, convertRect: bounds, fromView: ui_window];
        let _: () = msg_send![wk, setFrame: frame];
        // the page lays itself out under the bars; no inset from the scroll view on top of that
        let scroll: *mut AnyObject = msg_send![wk, scrollView];
        if let Some(scroll) = scroll.as_ref() {
            let _: () = msg_send![scroll, setContentInsetAdjustmentBehavior: 2isize]; // UIScrollViewContentInsetAdjustmentNever
        }
        tauri_plugin_log::log::info!("web view frame {:?} -> {:?}", before, frame);
    });
}

#[cfg(target_os = "ios")]
fn opened_file_for_page(app: &tauri::AppHandle, url: &url::Url) -> String {
    use objc2_foundation::{NSString, NSURL};
    let Ok(path) = url.to_file_path() else { return url.to_string() };
    let ns_url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
    // false: not a security-scoped URL, the app can read it already
    if !unsafe { ns_url.startAccessingSecurityScopedResource() } {
        return url.to_string();
    }
    let copied = (|| -> Result<url::Url, String> {
        let dir = opened_copies_dir(app)?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let dest = dir.join(path.file_name().ok_or("the opened file has no name")?);
        std::fs::copy(&path, &dest).map_err(|e| e.to_string())?;
        url::Url::from_file_path(&dest).map_err(|_| format!("not a file path: {}", dest.display()))
    })();
    unsafe { ns_url.stopAccessingSecurityScopedResource() };
    match copied {
        Ok(copy) => copy.to_string(),
        Err(e) => {
            eprintln!("could not copy the opened file {}: {e}", path.display());
            url.to_string()
        }
    }
}

#[cfg(target_os = "ios")]
fn opened_copies_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("opened"))
}

/// The files opened with the app so far (from the command line, the Finder, or another app), for the page to load.
/// From now on the page gets new ones through window.onFileOpen.
#[tauri::command]
fn take_opened_files(state: tauri::State<OpenedFiles>) -> Vec<String> {
    let mut state = state.0.lock().unwrap();
    state.page_ready = true;
    std::mem::take(&mut state.pending)
}

// Libraries the page downloads the first time a file needs them (rhino3dm for .3dm files), kept in the app's cache
// directory so those files open offline later. The page fetches them from their CDN and saves them here; next time it
// loads them from disk through the asset protocol (src/library-cache.ts).

/// A library or file name: letters, digits, '@', '.', '_' and '-' only, so it stays a single path segment
fn safe_name(name: &str) -> Result<&str, String> {
    let ok = !name.is_empty()
        && name.len() <= 100
        && name != "."
        && name != ".."
        && name.chars().all(|c| c.is_ascii_alphanumeric() || "@._-".contains(c));
    if ok { Ok(name) } else { Err(format!("invalid name: {name}")) }
}

fn library_dir(app: &tauri::AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
    let base = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(base.join("libraries").join(safe_name(name)?))
}

/// The folder of a cached library when all its files are there, else None
#[tauri::command]
fn cached_library(app: tauri::AppHandle, name: String, files: Vec<String>) -> Result<Option<String>, String> {
    let dir = library_dir(&app, &name)?;
    for f in &files {
        if !dir.join(safe_name(f)?).is_file() {
            return Ok(None);
        }
    }
    Ok(Some(dir.to_string_lossy().into_owned()))
}

/// Saves one file of a library: the raw request body, with the names in the `library` and `file` headers. Written to
/// a .part file first and renamed, so a file that is there is complete.
#[tauri::command]
fn save_library_file(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let header = |key: &str| -> Result<String, String> {
        request.headers().get(key).and_then(|v| v.to_str().ok()).map(str::to_string)
            .ok_or_else(|| format!("missing header {key}"))
    };
    let name = header("library")?;
    let file = header("file")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file's bytes as the request body".into());
    };
    let dir = library_dir(&app, &name)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(safe_name(&file)?);
    let part = dir.join(format!("{}.part", safe_name(&file)?));
    std::fs::write(&part, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&part, &target).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .target(tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::Stdout,
                ))
                .target(tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::LogDir {
                        file_name: Some("3d-viewer".to_string()),
                    },
                ))
                // .level(tauri_plugin_log::log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_os::init());

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_shell::init())
            .plugin(tauri_plugin_dialog::init());
    }

    builder
        .manage(OpenedFiles(Default::default()))
        .invoke_handler(tauri::generate_handler![cached_library, save_library_file, take_opened_files])
        .setup(|app| {

            // https://github.com/tauri-apps/tauri/blob/753900dd6e549aaf56f419144382669e3b246404/examples/file-associations/src-tauri/src/main.rs
            #[cfg(any(windows, target_os = "linux"))]
            {
                // NOTICE: `args` may include URL protocol (`your-app-protocol://`) or arguments (`--`) if app supports them.
                let urls = env::args()
                    .skip(1)
                    .filter_map(|arg| url::Url::parse(&arg).ok())
                    .map(|u| u.to_string());
                app.state::<OpenedFiles>().0.lock().unwrap().pending.extend(urls);
            }

            #[cfg(target_os = "ios")]
            if let Ok(dir) = opened_copies_dir(app.handle()) {
                let _ = std::fs::remove_dir_all(dir); // the copies of files opened last time
            }

            let mut window_builder = tauri::WebviewWindowBuilder::new(app, "main", Default::default());

            #[cfg(desktop)]
            {
                window_builder = window_builder
                    .inner_size(800.0, 650.0) // TODO: Fix window size API in Tauri 2.0
                    .fullscreen(false)
                    .resizable(true)
                    .title("3D Model Viewer")
                    .disable_drag_drop_handler()
            }

            let window = window_builder.build().unwrap();
            #[cfg(target_os = "ios")]
            webview_covers_window(&window);
            #[cfg(not(target_os = "ios"))]
            let _ = window;

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = event {
                #[cfg(target_os = "ios")]
                let urls: Vec<String> = urls.iter().map(|u| opened_file_for_page(app, u)).collect();
                #[cfg(not(target_os = "ios"))]
                let urls: Vec<String> = urls.iter().map(|u| u.to_string()).collect();
                let state = app.state::<OpenedFiles>();
                let mut state = state.0.lock().unwrap();
                let window = app.get_webview_window("main");
                match window {
                    Some(w) if state.page_ready => {
                        // JSON strings are valid JavaScript strings
                        let js = format!("window.onFileOpen(...{})", serde_json::to_string(&urls).unwrap());
                        if let Err(e) = w.eval(&js) {
                            eprintln!("could not give the opened files to the page: {e}");
                        }
                    }
                    // the page takes them when it is ready (take_opened_files)
                    _ => state.pending.extend(urls),
                }
            }
        });
}
