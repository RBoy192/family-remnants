// Family Remnants desktop program: the family tree page (app/www) in a native window.
// Everything stays on this computer. The plugins are only for saving a copy of the tree
// where the person chooses and for opening web links in their own browser.
// The one command below installs a newer version of the program from inside the program.
mod update;

use tauri::{AppHandle, Emitter};

// kind is "windows" or "mac". The file always comes from familyremnants.com and must match the checksum
// the website lists for it. On Windows the installer then runs by itself with no window (the popup shows the progress) and reopens the program.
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
            .args(["/S", "/UPDATE", "/R"])
            .spawn()
            .map_err(|e| format!("Could not start the installer: {e}"))?;
        // The installer runs with no window of its own; the popup shows the progress. It closes this program
        // itself when it is ready to replace the files, then opens the new one. If that never happens, say so.
        std::thread::sleep(std::time::Duration::from_secs(120));
        return Err("The installer did not finish. Close the program, then run the update again.".into());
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
