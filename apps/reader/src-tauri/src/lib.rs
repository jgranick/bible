/// The desktop shell: a window onto the same web build, with the two plugins the reader's host
/// capabilities use (the clipboard, and the platform's name for shortcut labels).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_os::init())
        .run(tauri::generate_context!())
        .expect("the reader could not start");
}
