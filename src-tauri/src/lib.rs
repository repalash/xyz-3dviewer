// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

#[cfg(any(windows, target_os = "linux"))]
use std::env;
use std::sync::Mutex;
// use std::any::Any;
use std::fs::read;
use tauri::{command, ipc::Response, Manager};

#[command]
async fn read_file(path: &str) -> Result<Response, String> {
    let contents = read(path).map_err(|e| e.to_string())?;
    Ok(Response::new(contents))
}

struct OpenedUrls(Mutex<Option<Vec<url::Url>>>);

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
            .plugin(tauri_plugin_process::init())
            .plugin(tauri_plugin_shell::init())
            .plugin(tauri_plugin_dialog::init());
    }

    builder
        .invoke_handler(tauri::generate_handler![read_file])
        .manage(OpenedUrls(Default::default()))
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
