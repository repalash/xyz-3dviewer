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

struct OpenedUrls(Mutex<Option<Vec<url::Url>>>);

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
        .manage(OpenedUrls(Default::default()))
        .invoke_handler(tauri::generate_handler![cached_library, save_library_file])
        .setup(|app| {

            // https://github.com/tauri-apps/tauri/blob/753900dd6e549aaf56f419144382669e3b246404/examples/file-associations/src-tauri/src/main.rs
            #[cfg(any(windows, target_os = "linux"))]
            {
                // NOTICE: `args` may include URL protocol (`your-app-protocol://`) or arguments (`--`) if app supports them.
                let mut urls = Vec::new();
                for arg in env::args().skip(1) {
                    if let Ok(url) = url::Url::parse(&arg) {
                        urls.push(url);
                    }
                }

                if !urls.is_empty() {
                    app.state::<OpenedUrls>().0.lock().unwrap().replace(urls);
                }
            }

            let opened_urls = if let Some(urls) = &*app.state::<OpenedUrls>().0.lock().unwrap() {
                urls
                    .iter()
                    .map(|u| u.as_str().replace("\\", "\\\\"))
                    .collect::<Vec<_>>()
                    .join(", ")
            } else {
                "".into()
            };

            let mut window_builder = tauri::WebviewWindowBuilder::new(app, "main", Default::default())
                .initialization_script(&format!("window.openedUrls = [`{opened_urls}`]"))
                // .initialization_script(&format!("console.log(`{opened_urls}`)"))
                ;

            #[cfg(desktop)]
            {
                window_builder = window_builder
                    .inner_size(800.0, 650.0) // TODO: Fix window size API in Tauri 2.0
                    .fullscreen(false)
                    .resizable(true)
                    .title("3D Model Viewer")
                    .disable_drag_drop_handler()
            }

            window_builder.build().unwrap();

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = event {
                if let Some(w) = app.get_webview_window("main") {
                    let url_strings = urls
                        .iter()
                        .map(|u| {
                            // Properly escape the URL for JavaScript
                            let escaped = u.as_str().replace("\\", "\\\\").replace("`", "\\`").replace("$", "\\$");
                            format!("`{}`", escaped)
                        })
                        .collect::<Vec<_>>()
                        .join(",");

                    let js_call = format!("window.onFileOpen && window.onFileOpen({})", url_strings);
                    let result = w.eval(&js_call);
                    if let Err(e) = result {
                        eprintln!("[Tauri ERROR] Failed to eval JavaScript: {}", e);
                    }
                }

                app.state::<OpenedUrls>().0.lock().unwrap().replace(urls);
            }
        });
}
