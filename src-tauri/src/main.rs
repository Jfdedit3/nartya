#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod proxy;

use tauri::{webview::NewWindowResponse, Manager, WebviewUrl, WebviewWindowBuilder};

/// Seule l'interface de l'app occupe la fenêtre : une pub ne peut pas la rediriger.
/// Limité à Windows : ailleurs, ce filtre verrait aussi passer les iframes des lecteurs.
#[cfg(windows)]
fn is_app_url(url: &tauri::Url) -> bool {
    matches!(url.scheme(), "tauri" | "about")
        || url.host_str() == Some("tauri.localhost")
        || (cfg!(debug_assertions) && url.host_str() == Some("localhost"))
}

fn main() {
    tauri::Builder::default()
        // Premier plugin : une seconde instance ramène la fenêtre existante.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            app.manage(proxy::Proxy::new()?);
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Nartya Local")
                .inner_size(1280.0, 800.0)
                .min_inner_size(480.0, 480.0)
                // Pubs des lecteurs : aucune nouvelle fenêtre.
                .on_new_window(|_url, _features| NewWindowResponse::Deny);
            #[cfg(windows)]
            let window = window.on_navigation(is_app_url);
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            proxy::catalogue,
            proxy::anime,
            proxy::season,
            proxy::lien,
            proxy::flux,
            proxy::planning,
            proxy::scan
        ])
        .run(tauri::generate_context!())
        .expect("échec du démarrage de Nartya Local");
}
