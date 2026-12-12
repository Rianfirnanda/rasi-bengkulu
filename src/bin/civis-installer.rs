#![windows_subsystem = "windows"]

//! Installer for Civis Lab. Also moves an existing RASI Bengkulu
//! installation (its history, settings and browser profile) to the new name.

use std::{env, fs, io, path::{Path, PathBuf}, process::Command, thread::sleep, time::{Duration, Instant}};

const APP: &str = "Civis Lab";
const EXE: &str = "Civis Lab.exe";
const OLD_APP: &str = "RASI Bengkulu";
const OLD_EXE: &str = "RASI Bengkulu.exe";

#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, kind: u32) -> i32;
}

fn message(text: &str, kind: u32) -> i32 {
    let text: Vec<u16> = text.encode_utf16().chain(Some(0)).collect();
    let title: Vec<u16> = APP.encode_utf16().chain(Some(0)).collect();
    unsafe { MessageBoxW(0, text.as_ptr(), title.as_ptr(), kind) }
}

fn write_files(dir: &Path) -> io::Result<()> {
    fs::create_dir_all(dir.join("web"))?;
    fs::write(dir.join(EXE), include_bytes!("../../target/release/civis-lab.exe"))?;
    fs::write(dir.join("web/index.html"), include_bytes!("../../web/index.html"))?;
    fs::write(dir.join("web/style.css"), include_bytes!("../../web/style.css"))?;
    fs::write(dir.join("web/app.js"), include_bytes!("../../web/app.js"))?;
    fs::write(dir.join("web/logo.svg"), include_bytes!("../../web/logo.svg"))?;
    fs::write(dir.join("web/forecast.js"), include_bytes!("../../web/forecast.js"))?;
    Ok(())
}

/// Retry an operation while a closing program still holds its files.
fn retry<T>(limit: Duration, mut f: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    let start = Instant::now();
    loop {
        match f() {
            Ok(v) => return Ok(v),
            Err(e) if start.elapsed() >= limit => return Err(e),
            Err(_) => sleep(Duration::from_millis(700)),
        }
    }
}

/// Move entries from `src` into `dst`, keeping anything that already exists in
/// `dst`. A file that cannot be moved (for example this installer, which runs
/// from the old data folder) is copied instead.
fn merge(src: &Path, dst: &Path) -> io::Result<()> {
    if !dst.exists() && fs::rename(src, dst).is_ok() { return Ok(()); }
    fs::create_dir_all(dst)?;
    for e in fs::read_dir(src)?.flatten() {
        let (from, to) = (e.path(), dst.join(e.file_name()));
        if from.is_dir() { merge(&from, &to)?; }
        else if !to.exists() && fs::rename(&from, &to).is_err() { fs::copy(&from, &to)?; }
    }
    Ok(())
}

/// Move a RASI Bengkulu installation into the new folder. Waits until the old
/// program has closed, because its program file stays locked until then.
fn migrate(old: &Path, new: &Path, wait: Duration) -> io::Result<()> {
    if !old.is_dir() || old == new { return Ok(()); }
    let old_exe = old.join(OLD_EXE);
    if old_exe.exists() { retry(wait, || fs::remove_file(&old_exe))?; }
    if old.join("data").is_dir() { retry(Duration::from_secs(30), || merge(&old.join("data"), &new.join("data")))?; }
    // Browser profile: theme and last opened page. Not critical, so a failure is ignored.
    let profile = old.join(format!("{OLD_EXE}.WebView2"));
    let target = new.join(format!("{EXE}.WebView2"));
    if profile.is_dir() && !target.exists() { let _ = retry(Duration::from_secs(20), || fs::rename(&profile, &target)); }
    let _ = fs::remove_dir_all(old.join("web"));
    let _ = fs::remove_dir(old.join("data"));
    let _ = fs::remove_dir(old);
    Ok(())
}

/// Start menu shortcut for the new name; removes the old RASI shortcut.
fn shortcuts(dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
    if env::var_os("CIVIS_NO_SHORTCUT").is_some() { return Ok(()); }
    let script = "$ErrorActionPreference='Stop'; $w=New-Object -ComObject WScript.Shell; $d=$env:CIVIS_INSTALL_DIR; $s=[Environment]::GetFolderPath('Programs'); $l=$w.CreateShortcut((Join-Path $s 'Civis Lab.lnk')); $l.TargetPath=Join-Path $d 'Civis Lab.exe'; $l.WorkingDirectory=$d; $l.IconLocation=(Join-Path $d 'Civis Lab.exe')+',0'; $l.Save(); $o=Join-Path $s 'RASI Bengkulu.lnk'; if (Test-Path -LiteralPath $o) { Remove-Item -LiteralPath $o -Force }";
    let mut cmd = Command::new("powershell.exe");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]).env("CIVIS_INSTALL_DIR", dir);
    { use std::os::windows::process::CommandExt; cmd.creation_flags(0x0800_0000); }
    if !cmd.status()?.success() { return Err("Gagal membuat pintasan menu Start".into()); }
    Ok(())
}

fn programs_dir() -> Option<PathBuf> { env::var_os("LOCALAPPDATA").map(|b| PathBuf::from(b).join("Programs")) }

/// Update mode, started by the running app: replace the program files (never
/// `data/`), move a RASI installation to the new name, then optionally reopen.
fn update(args: &[String]) {
    let value = |flag: &str| args.iter().position(|a| a == flag).and_then(|i| args.get(i + 1)).cloned();
    let Some(dir) = value("--dir").map(PathBuf::from) else { return };
    let launch = args.iter().any(|a| a == "--launch");
    let renamed = dir.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(OLD_APP));
    let target = if renamed { dir.parent().map(|p| p.join(APP)).unwrap_or_else(|| dir.clone()) } else { dir.clone() };
    let wait = Duration::from_secs(120);
    let result: Result<(), Box<dyn std::error::Error>> = (|| {
        // In place, the program file stays locked until the old app has closed.
        retry(wait, || write_files(&target))?;
        if renamed { migrate(&dir, &target, wait)?; shortcuts(&target)?; }
        Ok(())
    })();
    match result {
        Ok(()) => { if launch { let _ = Command::new(target.join(EXE)).current_dir(&target).spawn(); } }
        Err(err) => { message(&format!("Pembaruan {APP} gagal: {err}\n\nVersi lama tetap bisa dipakai. Anda juga bisa memasang installer terbaru secara manual."), 0x10); }
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("--update") { update(&args); return; }

    let test_dir = env::var_os("CIVIS_INSTALL_TEST_DIR").or_else(|| env::var_os("RASI_INSTALL_TEST_DIR"));
    if let Some(dir) = &test_dir {
        let ok = write_files(Path::new(dir)).is_ok();
        std::process::exit(if ok { 0 } else { 1 });
    }
    let Some(programs) = programs_dir() else { message("Folder instalasi Windows tidak ditemukan.", 0x10); return; };
    let dir = programs.join(APP);
    let old = programs.join(OLD_APP);
    let note = if old.join(OLD_EXE).exists() { format!("\n\n{OLD_APP} yang lama akan diganti, dan riwayat serta pengaturannya ikut dipindahkan. Tutup {OLD_APP} terlebih dahulu.") } else { format!("\n\nTutup {APP} sebelum melanjutkan.") };
    if message(&format!("Pasang {APP} di {}?{note}", dir.display()), 0x24) != 6 { return; }
    let result: Result<(), Box<dyn std::error::Error>> = (|| {
        write_files(&dir).map_err(|e| format!("{e}. Tutup {APP} lalu coba lagi."))?;
        migrate(&old, &dir, Duration::from_secs(5)).map_err(|e| format!("{OLD_APP} masih terbuka atau terkunci ({e}). Tutup aplikasinya lalu jalankan installer ini lagi."))?;
        shortcuts(&dir)?;
        Ok(())
    })();
    match result {
        Ok(()) => { message(&format!("{APP} selesai dipasang. Buka melalui menu Start.\n\nUntuk memakai Claude, pasang Claude Code dan masuk dengan akun Anda."), 0x40); }
        Err(err) => { message(&format!("Instalasi gagal: {err}"), 0x10); }
    }
}
