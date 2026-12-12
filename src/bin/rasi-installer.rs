#![windows_subsystem = "windows"]

use std::{env, fs, path::Path, process::Command};

#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, kind: u32) -> i32;
}

fn message(text: &str, kind: u32) -> i32 {
    let text: Vec<u16> = text.encode_utf16().chain(Some(0)).collect();
    let title: Vec<u16> = "RASI Bengkulu".encode_utf16().chain(Some(0)).collect();
    unsafe { MessageBoxW(0, text.as_ptr(), title.as_ptr(), kind) }
}

fn install(dir: &Path, shortcuts: bool) -> Result<(), Box<dyn std::error::Error>> {
    fs::create_dir_all(dir.join("web"))?;
    fs::write(dir.join("RASI Bengkulu.exe"), include_bytes!("../../target/release/rasi-bengkulu.exe"))?;
    fs::write(dir.join("web/index.html"), include_bytes!("../../web/index.html"))?;
    fs::write(dir.join("web/style.css"), include_bytes!("../../web/style.css"))?;
    fs::write(dir.join("web/app.js"), include_bytes!("../../web/app.js"))?;
    fs::write(dir.join("web/logo.svg"), include_bytes!("../../web/logo.svg"))?;
    fs::write(dir.join("web/forecast.js"), include_bytes!("../../web/forecast.js"))?;
    if shortcuts {
        let script = "$ErrorActionPreference='Stop'; $w=New-Object -ComObject WScript.Shell; $d=$env:RASI_INSTALL_DIR; $s=[Environment]::GetFolderPath('Programs'); $l=$w.CreateShortcut((Join-Path $s 'RASI Bengkulu.lnk')); $l.TargetPath=Join-Path $d 'RASI Bengkulu.exe'; $l.WorkingDirectory=$d; $l.IconLocation=(Join-Path $d 'RASI Bengkulu.exe')+',0'; $l.Save()";
        let status = Command::new("powershell.exe").args(["-NoProfile", "-NonInteractive", "-Command", script]).env("RASI_INSTALL_DIR", dir).status()?;
        if !status.success() { return Err("Gagal membuat pintasan menu Start".into()); }
    }
    Ok(())
}

/// Update mode, started by RASI itself: wait until the running app has closed,
/// replace the program files (never `data/`), then optionally reopen RASI.
fn update(args: &[String]) {
    let value = |flag: &str| args.iter().position(|a| a == flag).and_then(|i| args.get(i + 1)).cloned();
    let Some(dir) = value("--dir").map(std::path::PathBuf::from) else { return };
    let launch = args.iter().any(|a| a == "--launch");
    let exe = dir.join("RASI Bengkulu.exe");
    if !exe.is_file() { message("Pembaruan dibatalkan: RASI Bengkulu tidak ditemukan di folder tujuan.", 0x10); return; }
    // The old program file stays locked until RASI has fully closed.
    let started = std::time::Instant::now();
    let result = loop {
        match install(&dir, false) {
            Ok(()) => break Ok(()),
            Err(e) if started.elapsed() < std::time::Duration::from_secs(120) => { let _ = e; std::thread::sleep(std::time::Duration::from_millis(700)); }
            Err(e) => break Err(e),
        }
    };
    match result {
        Ok(()) => { if launch { let _ = Command::new(&exe).current_dir(&dir).spawn(); } }
        Err(err) => { message(&format!("Pembaruan RASI Bengkulu gagal: {err}\n\nVersi lama tetap bisa dipakai. Anda juga bisa memasang installer terbaru secara manual."), 0x10); }
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("--update") { update(&args); return; }
    let test_dir = env::var_os("RASI_INSTALL_TEST_DIR");
    let dir = match &test_dir {
        Some(dir) => std::path::PathBuf::from(dir),
        None => match env::var_os("LOCALAPPDATA") {
            Some(base) => std::path::PathBuf::from(base).join("Programs").join("RASI Bengkulu"),
            None => { message("Folder instalasi Windows tidak ditemukan.", 0x10); return; }
        },
    };
    if test_dir.is_none() && message(&format!("Pasang RASI Bengkulu di {}?\n\nTutup RASI sebelum melanjutkan.", dir.display()), 0x24) != 6 { return; }
    match install(&dir, test_dir.is_none()) {
        Ok(()) => { if test_dir.is_none() { message("RASI Bengkulu selesai dipasang. Buka melalui menu Start.\n\nUntuk menggunakan Claude, pasang Claude Code dan masuk dengan akun Anda.", 0x40); } },
        Err(err) => { if test_dir.is_some() { std::process::exit(1); } message(&format!("Instalasi gagal: {err}"), 0x10); }
    }
}
