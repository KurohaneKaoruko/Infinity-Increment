mod saves;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            // Use the launching profile's roaming folder. A QA process can
            // provide its own APPDATA and WebView2 profile without touching
            // an installed player's saves.
            #[cfg(windows)]
            let data = std::env::var_os("APPDATA")
                .map(std::path::PathBuf::from)
                .filter(|p| p.is_absolute())
                .map(|p| p.join(&app.config().identifier))
                .unwrap_or(data);
            let store = saves::SaveStore::open(data.join("saves"));
            // A second process must never race the active game's autosaves.
            if matches!(&store, Err(error) if error.kind() == std::io::ErrorKind::WouldBlock) {
                app.handle().exit(0);
            }
            // Read-only profiles still get the WebView save and export dialog.
            app.manage(saves::Storage(store.ok()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            saves::read_saves,
            saves::write_save
        ])
        .run(tauri::generate_context!("tauri.conf.json"))
        .expect("error while running INFINITY // terminal");
}
