//! Automatic updates from GitHub Releases.
//!
//! The app checks the latest release, downloads the installer in the
//! background and verifies it. The installer then runs in update mode either
//! right away when the app is idle, or when the user asks for it. Simulation data
//! lives in `data/` and is never touched by the installer.

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{path::PathBuf, sync::{LazyLock, Mutex}, time::Duration};

const REPO: &str = "Rianfirnanda/civis-lab";
const ASSET: &str = "Civis-Lab-Setup.exe";
/// Name used up to 0.3.x. Releases keep a copy so old installs can still update.
const LEGACY_ASSET: &str = "RASI-Bengkulu-Setup.exe";
const PREFIX: &str = "Civis-Lab-Setup-";
const LEGACY_PREFIX: &str = "RASI-Bengkulu-Setup-";
pub const CURRENT: &str = env!("CARGO_PKG_VERSION");
const INSTALLED_NAMES: &[&str] = &["Civis Lab.exe", "RASI Bengkulu.exe"];

#[derive(Clone, Default, Serialize)]
pub struct State {
 /// idle, checking, current, available, downloading, ready, error
 pub state: String,
 pub current: String,
 pub latest: String,
 pub notes: String,
 pub page: String,
 pub progress: u8,
 pub error: String,
 /// True when this copy was installed by the installer and can update itself.
 pub installable: bool,
 pub checked_at: String,
 #[serde(skip)]
 file: Option<PathBuf>,
}

static STATE: LazyLock<Mutex<State>> = LazyLock::new(|| Mutex::new(State { state: "idle".into(), current: CURRENT.into(), installable: installable(), ..Default::default() }));

pub fn snapshot() -> State { STATE.lock().map(|s| s.clone()).unwrap_or_default() }
fn set(f: impl FnOnce(&mut State)) { if let Ok(mut s) = STATE.lock() { f(&mut s); } }

pub fn version_parts(v: &str) -> Vec<u64> {
 v.trim().trim_start_matches(['v', 'V']).split(['.', '-', '+']).take(3).map(|p| p.parse().unwrap_or(0)).collect()
}
pub fn newer(latest: &str, current: &str) -> bool {
 let (mut a, mut b) = (version_parts(latest), version_parts(current));
 a.resize(3, 0); b.resize(3, 0);
 a > b
}

fn exe_dir() -> Option<PathBuf> { std::env::current_exe().ok()?.parent().map(PathBuf::from) }
fn installable() -> bool {
 cfg!(windows) && std::env::current_exe().ok().and_then(|p| p.file_name().map(|n| { let n = n.to_string_lossy(); INSTALLED_NAMES.iter().any(|x| n.eq_ignore_ascii_case(x)) })).unwrap_or(false)
}
fn update_dir() -> PathBuf { PathBuf::from("data").join("update") }

fn sha256_hex(bytes: &[u8]) -> String { Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect() }

/// Remove what a RASI Bengkulu installation left behind after it was moved to
/// the new name. Only runs when the old program file is gone.
fn tidy_old_install() {
 let Some(dir) = exe_dir() else { return };
 if !dir.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("Civis Lab")) { return; }
 let Some(old) = dir.parent().map(|p| p.join("RASI Bengkulu")) else { return };
 if !old.is_dir() || old.join("RASI Bengkulu.exe").exists() { return; }
 // Delete only when every data file (downloaded installers aside) already exists in the new folder.
 fn all_moved(from: &std::path::Path, to: &std::path::Path) -> bool {
  let Ok(entries) = std::fs::read_dir(from) else { return true };
  entries.flatten().all(|e| {
   let (f, t) = (e.path(), to.join(e.file_name()));
   if f.is_dir() { e.file_name() == "update" || all_moved(&f, &t) } else { t.exists() }
  })
 }
 if all_moved(&old.join("data"), &dir.join("data")) { let _ = std::fs::remove_dir_all(old); }
}

/// Remove installers of versions that are already installed.
fn tidy() {
 tidy_old_install();
 let Ok(entries) = std::fs::read_dir(update_dir()) else { return };
 for e in entries.flatten() {
  let name = e.file_name().to_string_lossy().to_string();
  let ver = name.trim_start_matches(PREFIX).trim_start_matches(LEGACY_PREFIX).trim_end_matches(".exe").trim_end_matches(".part");
  if name.ends_with(".part") || !newer(ver, CURRENT) { let _ = std::fs::remove_file(e.path()); }
 }
}

/// Check at start and every 6 hours. A downloaded update is installed right
/// away as soon as `busy` reports that no simulation or setup is running.
pub fn spawn_loop(busy: impl Fn() -> bool + Send + Sync + 'static) {
 tokio::spawn(async move {
  tidy();
  tokio::time::sleep(Duration::from_secs(8)).await;
  let mut last: Option<std::time::Instant> = None;
  loop {
   if last.is_none_or(|t| t.elapsed() >= Duration::from_secs(6 * 3600)) { check().await; last = Some(std::time::Instant::now()); }
   if snapshot().state == "ready" && !busy() { install_now(&busy).await; }
   tokio::time::sleep(Duration::from_secs(30)).await;
  }
 });
}

/// Install a ready update and restart. Each version is tried automatically
/// only once, so a failing installer can never cause a restart loop; after
/// that the user can still press Perbarui.
async fn install_now(busy: &(impl Fn() -> bool + Send + Sync)) {
 let latest = snapshot().latest;
 let marker = update_dir().join(format!("{PREFIX}{latest}.auto"));
 if marker.exists() { return; }
 // Give the page a few seconds to tell the user before the window closes.
 set(|s| s.state = "installing".into());
 tokio::time::sleep(Duration::from_secs(8)).await;
 if busy() { set(|s| s.state = "ready".into()); return; }
 let _ = std::fs::write(&marker, CURRENT);
 match apply(true) {
  Ok(()) => { tokio::time::sleep(Duration::from_millis(600)).await; std::process::exit(0); }
  Err(e) => set(|s| { s.state = "ready".into(); s.error = e; }),
 }
}

/// Check GitHub for a newer release and download it when this copy can update itself.
pub async fn check() {
 let busy = { let s = snapshot(); s.state == "checking" || s.state == "downloading" };
 if busy { return; }
 set(|s| { s.state = "checking".into(); s.error.clear(); });
 let result = check_inner().await;
 set(|s| {
  s.checked_at = chrono::Local::now().format("%d-%m-%Y %H.%M").to_string();
  if let Err(e) = result { s.state = "error".into(); s.error = e; }
 });
}

async fn check_inner() -> Result<(), String> {
 let client = reqwest::Client::builder().timeout(Duration::from_secs(600)).user_agent(format!("Civis-Lab/{CURRENT}")).build().map_err(|e| e.to_string())?;
 let res = client.get(format!("https://api.github.com/repos/{REPO}/releases/latest")).header("Accept", "application/vnd.github+json").send().await
  .map_err(|_| "Tidak dapat menghubungi GitHub. Periksa koneksi internet.".to_string())?;
 if res.status().as_u16() == 404 { set(|s| s.state = "current".into()); return Ok(()); }
 if !res.status().is_success() { return Err(format!("GitHub menolak pemeriksaan pembaruan (HTTP {}).", res.status().as_u16())); }
 let rel: Value = res.json().await.map_err(|_| "Data rilis dari GitHub tidak dapat dibaca.".to_string())?;
 let tag = rel["tag_name"].as_str().unwrap_or_default().to_string();
 let latest = tag.trim_start_matches(['v', 'V']).to_string();
 let notes = rel["body"].as_str().unwrap_or_default().chars().take(1500).collect::<String>();
 let page = rel["html_url"].as_str().unwrap_or_default().to_string();
 set(|s| { s.latest = latest.clone(); s.notes = notes; s.page = page; });
 if latest.is_empty() || !newer(&latest, CURRENT) { set(|s| s.state = "current".into()); return Ok(()); }
 let find = |name: &str| rel["assets"].as_array().and_then(|a| a.iter().find(|x| x["name"].as_str() == Some(name)).cloned());
 let asset = find(ASSET).or_else(|| find(LEGACY_ASSET));
 let Some(asset) = asset else { set(|s| s.state = "available".into()); return Ok(()); };
 if !installable() { set(|s| s.state = "available".into()); return Ok(()); }

 let url = asset["browser_download_url"].as_str().ok_or("Tautan installer tidak ditemukan.")?.to_string();
 let size = asset["size"].as_u64().unwrap_or(0);
 let digest = asset["digest"].as_str().and_then(|d| d.strip_prefix("sha256:")).map(str::to_lowercase);
 let dir = update_dir();
 std::fs::create_dir_all(&dir).map_err(|_| "Folder pembaruan tidak dapat dibuat.".to_string())?;
 let file = dir.join(format!("{PREFIX}{latest}.exe"));
 let verify = |bytes: &[u8]| -> bool { (size == 0 || bytes.len() as u64 == size) && digest.as_ref().is_none_or(|d| *d == sha256_hex(bytes)) };

 if std::fs::read(&file).is_ok_and(|b| verify(&b)) {
  set(|s| { s.state = "ready".into(); s.progress = 100; s.file = Some(file); });
  return Ok(());
 }
 set(|s| { s.state = "downloading".into(); s.progress = 0; });
 let mut res = client.get(&url).send().await.map_err(|_| "Unduhan pembaruan terputus.".to_string())?;
 if !res.status().is_success() { return Err(format!("Unduhan pembaruan gagal (HTTP {}).", res.status().as_u16())); }
 let total = res.content_length().unwrap_or(size).max(1);
 let mut bytes = Vec::with_capacity(total as usize);
 while let Some(chunk) = res.chunk().await.map_err(|_| "Unduhan pembaruan terputus.".to_string())? {
  bytes.extend_from_slice(&chunk);
  let p = ((bytes.len() as u64 * 100) / total).min(99) as u8;
  set(|s| s.progress = p);
 }
 if !verify(&bytes) { return Err("Berkas pembaruan rusak atau tidak cocok. Akan dicoba lagi nanti.".into()); }
 let part = file.with_extension("exe.part");
 std::fs::write(&part, &bytes).and_then(|_| std::fs::rename(&part, &file)).map_err(|_| "Berkas pembaruan tidak dapat disimpan.".to_string())?;
 set(|s| { s.state = "ready".into(); s.progress = 100; s.file = Some(file); });
 Ok(())
}

/// Start the downloaded installer in update mode. With `launch` the app is
/// reopened afterwards; without it the update is applied quietly on exit.
pub fn apply(launch: bool) -> Result<(), String> {
 let s = snapshot();
 let file = s.file.filter(|f| (s.state == "ready" || s.state == "installing") && f.is_file()).ok_or("Belum ada pembaruan yang siap dipasang.")?;
 let dir = exe_dir().ok_or("Folder aplikasi tidak ditemukan.")?;
 let mut cmd = std::process::Command::new(&file);
 cmd.arg("--update").arg("--dir").arg(&dir);
 if launch { cmd.arg("--launch"); }
 cmd.spawn().map_err(|e| format!("Installer pembaruan tidak dapat dijalankan ({e})."))?;
 set(|s| s.state = "installing".into());
 Ok(())
}

/// Called when the window closes: install a ready update without reopening.
pub fn apply_on_exit() { if snapshot().state == "ready" { let _ = apply(false); } }

#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn versions_compare_numerically() {
  assert!(newer("v0.3.10", "0.3.9"));
  assert!(newer("0.4.0", "0.3.2"));
  assert!(newer("v1.0", "0.9.9"));
  assert!(!newer("v0.3.2", "0.3.2"));
  assert!(!newer("0.3.1", "0.3.2"));
  assert!(!newer("", "0.3.2"));
 }
}
