// Family Remnants desktop program: the family tree page (app/www) in a native window.
// Everything stays on this computer. The plugins are only for saving a copy of the tree
// where the person chooses and for opening web links in their own browser.
// The one command below installs a newer version of the program from inside the program.
mod update;

use tauri::{AppHandle, Emitter};

// kind is "windows" or "mac". The file always comes from familyremnants.com and must match the checksum
// the website lists for it. On Windows the installer then runs by itself (progress only) and reopens the program.
#[tauri::command]
async fn install_update(app: AppHandle, kind: String, sha256: String) -> Result<(), String> {
    let name = match kind.as_str() {
        "windows" => "Family-Remnants-Update.exe",
        "mac" => "Family-Remnants-Update.dmg",
        _ => return Err("This kind of computer can't update itself yet.".into()),
    };
    let url = format!("https://familyremnants.com/download/{kind}");
    let dest = std::env::temp_dir().join("FamilyRemnantsUpdate").join(name);
    let a = app.clone();
    let d = dest.clone();
    tauri::async_runtime::spawn_blocking(move || {
        update::fetch_verified(&url, &d, &sha256, |done, total| {
            let _ = a.emit("update-progress", serde_json::json!({ "done": done, "total": total }));
        })
    })
    .await
    .map_err(|e| e.to_string())??;
    let _ = app.emit("update-progress", serde_json::json!({ "stage": "installing" }));
    if kind == "windows" {
        std::process::Command::new(&dest)
            .args(["/P", "/UPDATE", "/R"])
            .spawn()
            .map_err(|e| format!("Could not start the installer: {e}"))?;
        std::thread::sleep(std::time::Duration::from_millis(1200));
        app.exit(0);
    } else {
        std::process::Command::new("open")
            .arg(&dest)
            .spawn()
            .map_err(|e| format!("Could not open the installer: {e}"))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![install_update])
        .run(tauri::generate_context!())
        .expect("error while running Family Remnants");
}
