//! Time-series projection: TimesFM (via a local Python environment) with a
//! Holt-Winters fallback written in Rust, plus table extraction for CSV/Excel.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{path::PathBuf, process::Stdio, sync::{Arc, Mutex}, time::Duration};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

#[cfg(windows)] const NO_WINDOW: u32 = 0x0800_0000;
const RUNNER: &str = include_str!("../assets/timesfm_runner.py");

/* ------------------------------------------------------------------ */
/* Records                                                             */
/* ------------------------------------------------------------------ */
#[derive(Clone, Serialize, Deserialize, Default)]
pub struct Backtest { pub holdout: usize, pub mae: f64, pub mape: Option<f64>, pub baseline_mae: f64, pub baseline_mape: Option<f64>, pub actual: Vec<f64>, pub predicted: Vec<f64> }
#[derive(Clone, Serialize, Deserialize, Default)]
pub struct SeriesOut { pub name: String, pub dates: Vec<String>, pub values: Vec<f64>, pub forecast: Vec<f64>, pub lower: Vec<f64>, pub upper: Vec<f64>, #[serde(default)] pub backtest: Option<Backtest> }
#[derive(Clone, Serialize, Deserialize, Default)]
pub struct Forecast {
 pub id: String, pub title: String, #[serde(default)] pub unit: String, #[serde(default)] pub source: String, pub created_at: String,
 pub engine: String, pub engine_label: String, #[serde(default)] pub note: String, pub horizon: usize, #[serde(default)] pub period: usize, #[serde(default)] pub freq: String,
 pub future_dates: Vec<String>, pub series: Vec<SeriesOut>, #[serde(default)] pub explanation: String,
}
#[derive(Deserialize)]
pub struct SeriesIn { pub name: String, pub dates: Vec<String>, pub values: Vec<f64> }
#[derive(Deserialize)]
pub struct ForecastIn {
 pub title: String, #[serde(default)] pub unit: String, #[serde(default)] pub source: String, pub series: Vec<SeriesIn>,
 pub future_dates: Vec<String>, pub horizon: usize, #[serde(default)] pub period: usize, #[serde(default)] pub freq: String,
 #[serde(default)] pub engine: String, #[serde(default)] pub backtest: bool,
}

pub fn brief(f: &Forecast) -> String {
 let mut s = format!("Proyeksi \"{}\" ({}), {} periode ke depan sampai {}.", f.title, f.engine_label, f.horizon, f.future_dates.last().cloned().unwrap_or_default());
 for x in f.series.iter().take(6) {
  let (Some(last), Some(end)) = (x.values.last(), x.forecast.last()) else { continue };
  let change = if last.abs() > 1e-9 { format!("{:+.1}%", (end - last) / last.abs() * 100.0) } else { "n/a".into() };
  s.push_str(&format!("\n- {}: nilai terakhir {} ({}), proyeksi akhir {} ({}), perubahan {}, rentang 80% {} sampai {}{}.",
   x.name, num(*last), x.dates.last().cloned().unwrap_or_default(), num(*end), f.future_dates.last().cloned().unwrap_or_default(), change,
   num(*x.lower.last().unwrap_or(end)), num(*x.upper.last().unwrap_or(end)), if f.unit.is_empty() { String::new() } else { format!(" {}", f.unit) }));
 }
 s
}
pub fn num(v: f64) -> String { if v.abs() >= 100.0 { format!("{:.0}", v) } else { format!("{:.2}", v) } }

/* ------------------------------------------------------------------ */
/* Holt-Winters (additive, damped) fallback                            */
/* ------------------------------------------------------------------ */
pub struct Fit { pub forecast: Vec<f64>, pub lower: Vec<f64>, pub upper: Vec<f64> }
pub fn holt_winters(y: &[f64], h: usize, period: usize) -> Fit {
 let n = y.len();
 if n == 0 { return Fit { forecast: vec![0.0; h], lower: vec![0.0; h], upper: vec![0.0; h] }; }
 if n < 3 { let v = y[n - 1]; return Fit { forecast: vec![v; h], lower: vec![v; h], upper: vec![v; h] }; }
 let m = if period >= 2 && n >= 2 * period { period } else { 0 };
 let phi = 0.95;
 let run = |a: f64, b: f64, g: f64, keep: bool| -> (f64, Vec<f64>, f64, f64, Vec<f64>) {
  let (mut level, mut trend);
  let mut season = vec![0.0; m.max(1)];
  if m > 0 {
   let first: f64 = y[..m].iter().sum::<f64>() / m as f64;
   let second: f64 = y[m..2 * m].iter().sum::<f64>() / m as f64;
   level = first; trend = (second - first) / m as f64;
   for i in 0..m { season[i] = y[i] - first; }
  } else { level = y[0]; trend = y[1] - y[0]; }
  let mut sse = 0.0; let mut resid = Vec::new();
  for (t, &obs) in y.iter().enumerate().skip(if m > 0 { m } else { 1 }) {
   let s = if m > 0 { season[t % m] } else { 0.0 };
   let pred = level + phi * trend + s;
   let e = obs - pred; sse += e * e; if keep { resid.push(e); }
   let new_level = a * (obs - s) + (1.0 - a) * (level + phi * trend);
   trend = b * (new_level - level) + (1.0 - b) * phi * trend;
   if m > 0 { season[t % m] = g * (obs - new_level) + (1.0 - g) * s; }
   level = new_level;
  }
  (sse, resid, level, trend, season)
 };
 let mut best = (f64::INFINITY, 0.3, 0.05, 0.1);
 for &a in &[0.1, 0.2, 0.3, 0.5, 0.7, 0.9] { for &b in &[0.01, 0.05, 0.1, 0.2] { for &g in if m > 0 { &[0.05, 0.1, 0.2, 0.4][..] } else { &[0.0][..] } {
  let (sse, ..) = run(a, b, g, false); if sse < best.0 { best = (sse, a, b, g); }
 } } }
 let (_, resid, level, trend, season) = run(best.1, best.2, best.3, true);
 let sigma = if resid.len() > 1 { (resid.iter().map(|e| e * e).sum::<f64>() / (resid.len() - 1) as f64).sqrt() } else { 0.0 };
 let positive = y.iter().all(|v| *v >= 0.0);
 let (mut f, mut lo, mut hi) = (Vec::new(), Vec::new(), Vec::new());
 let mut damp = 0.0;
 for k in 1..=h {
  damp += phi.powi(k as i32);
  let s = if m > 0 { season[(n + k - 1) % m] } else { 0.0 };
  let v = level + damp * trend + s;
  let w = 1.2816 * sigma * (1.0 + (k as f64 - 1.0) * best.1 * best.1).sqrt();
  let clampv = |x: f64| if positive { x.max(0.0) } else { x };
  f.push(clampv(v)); lo.push(clampv(v - w)); hi.push(clampv(v + w));
 }
 Fit { forecast: f, lower: lo, upper: hi }
}
fn errors(actual: &[f64], pred: &[f64]) -> (f64, Option<f64>) {
 let n = actual.len().min(pred.len()).max(1);
 let mae = actual.iter().zip(pred).map(|(a, p)| (a - p).abs()).sum::<f64>() / n as f64;
 let pairs: Vec<f64> = actual.iter().zip(pred).filter(|(a, _)| a.abs() > 1e-9).map(|(a, p)| ((a - p) / a).abs()).collect();
 (mae, if pairs.is_empty() { None } else { Some(pairs.iter().sum::<f64>() / pairs.len() as f64 * 100.0) })
}

/* ------------------------------------------------------------------ */
/* TimesFM engine management                                           */
/* ------------------------------------------------------------------ */
#[derive(Clone, Serialize, Default)]
pub struct Job { pub state: String, pub step: String, pub step_index: u8, pub log: Vec<String>, pub error: Option<String> }
pub type JobRef = Arc<Mutex<Job>>;

pub fn base_dir() -> PathBuf {
 std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("data")).join("RASI") // kept from the RASI era so the installed engine is reused
}
fn env_python() -> PathBuf { if cfg!(windows) { base_dir().join("timesfm-env").join("Scripts").join("python.exe") } else { base_dir().join("timesfm-env").join("bin").join("python") } }
fn marker(model: &str) -> PathBuf { base_dir().join("timesfm-env").join(format!(".rasi-ready-{model}")) }
fn runner_path() -> PathBuf { base_dir().join("timesfm_runner.py") }
pub fn ready(model: &str) -> bool { env_python().is_file() && marker(model).is_file() }

fn cmd(program: &std::path::Path) -> tokio::process::Command {
 let mut c = tokio::process::Command::new(program);
 #[cfg(windows)] c.creation_flags(NO_WINDOW);
 c.env("HF_HOME", base_dir().join("timesfm-cache")).env("PYTHONIOENCODING", "utf-8").env("PYTHONUTF8", "1").kill_on_drop(true);
 c
}
/// Finds a system Python 3.10+ to create the isolated environment.
pub async fn find_python() -> Option<(PathBuf, String)> {
 let mut candidates: Vec<(PathBuf, Vec<&str>)> = Vec::new();
 if cfg!(windows) { for v in ["-3.13", "-3.12", "-3.11", "-3.10"] { candidates.push((PathBuf::from("py"), vec![v])); } }
 candidates.push((PathBuf::from("python"), vec![])); candidates.push((PathBuf::from("python3"), vec![]));
 for (prog, pre) in candidates {
  let mut c = cmd(&prog);
  c.args(&pre).args(["-c", "import sys; print(sys.executable); print('%d.%d' % sys.version_info[:2])"]).stdout(Stdio::piped()).stderr(Stdio::null());
  let Ok(Ok(out)) = tokio::time::timeout(Duration::from_secs(15), c.output()).await else { continue };
  if !out.status.success() { continue; }
  let text = String::from_utf8_lossy(&out.stdout);
  let mut lines = text.lines();
  let (Some(exe), Some(ver)) = (lines.next(), lines.next()) else { continue };
  if exe.contains("WindowsApps") { continue; }
  let ok = ver.split('.').nth(1).and_then(|m| m.parse::<u32>().ok()).is_some_and(|m| ver.starts_with("3.") && m >= 10);
  if ok { return Some((PathBuf::from(exe.trim()), ver.trim().to_string())); }
 }
 None
}
pub async fn status(job: &JobRef) -> Value {
 let python = find_python().await;
 let j = job.lock().unwrap().clone();
 json!({
  "python": python.as_ref().map(|(p, v)| json!({"path": p.display().to_string(), "version": v})),
  "env": env_python().is_file(),
  "ready": ready("2.5"), "ready3": ready("3.0"),
  "location": base_dir().display().to_string(),
  "job": j,
 })
}
fn set(job: &JobRef, f: impl FnOnce(&mut Job)) { if let Ok(mut j) = job.lock() { f(&mut j); } }
async fn stream(job: &JobRef, mut c: tokio::process::Command) -> Result<(), String> {
 c.stdout(Stdio::piped()).stderr(Stdio::piped());
 let mut child = c.spawn().map_err(|e| format!("Proses tidak dapat dijalankan: {e}"))?;
 let out = child.stdout.take().unwrap(); let err = child.stderr.take().unwrap();
 let j1 = job.clone(); let j2 = job.clone();
 let push = |j: &JobRef, line: String| { let l = line.trim().to_string(); if l.is_empty() { return; } set(j, |x| { x.log.push(l.chars().take(240).collect()); if x.log.len() > 60 { x.log.remove(0); } }); };
 let a = tokio::spawn(async move { let mut r = BufReader::new(out).lines(); while let Ok(Some(l)) = r.next_line().await { push(&j1, l); } });
 let b = tokio::spawn(async move { let mut r = BufReader::new(err).lines(); while let Ok(Some(l)) = r.next_line().await { push(&j2, l); } });
 let status = tokio::time::timeout(Duration::from_secs(3600), child.wait()).await.map_err(|_| "Proses terlalu lama.".to_string())?.map_err(|e| e.to_string())?;
 let _ = a.await; let _ = b.await;
 if status.success() { Ok(()) } else { Err("Langkah ini gagal. Lihat catatan di bawah.".into()) }
}
pub async fn install(job: JobRef, model: String) {
 let result: Result<(), String> = async {
  set(&job, |j| { *j = Job { state: "running".into(), step: "Mencari Python di komputer ini".into(), step_index: 1, ..Default::default() }; });
  std::fs::create_dir_all(base_dir()).map_err(|e| e.to_string())?;
  if !env_python().is_file() {
   let (py, ver) = find_python().await.ok_or("Python 3.10 atau lebih baru belum terpasang. Pasang Python dari python.org (centang \"Add python.exe to PATH\"), lalu coba lagi.")?;
   set(&job, |j| { j.step = format!("Membuat lingkungan terpisah dengan Python {ver}"); j.step_index = 2; });
   let mut c = cmd(&py); c.args(["-m", "venv"]).arg(base_dir().join("timesfm-env"));
   stream(&job, c).await?;
  }
  set(&job, |j| { j.step = "Memasang TimesFM dan PyTorch (sekitar 1 GB, bisa 5 sampai 20 menit)".into(); j.step_index = 3; });
  let mut c = cmd(&env_python()); c.args(["-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off", "timesfm[torch]"]);
  stream(&job, c).await?;
  set(&job, |j| { j.step = format!("Mengunduh model TimesFM {model} (sekali saja)"); j.step_index = 4; });
  std::fs::write(runner_path(), RUNNER).map_err(|e| e.to_string())?;
  let v = run_runner(&json!({"mode": "warmup", "model": model, "horizon": 12})).await?;
  if v["ok"].as_bool() != Some(true) { return Err(v["error"].as_str().unwrap_or("Model gagal dimuat.").to_string()); }
  std::fs::write(marker(&model), "ok").map_err(|e| e.to_string())?;
  Ok(())
 }.await;
 set(&job, |j| match result {
  Ok(()) => { j.state = "done".into(); j.step = "TimesFM siap dipakai".into(); j.step_index = 5; }
  Err(e) => { j.state = "failed".into(); j.error = Some(e); }
 });
}
async fn run_runner(req: &Value) -> Result<Value, String> {
 std::fs::write(runner_path(), RUNNER).map_err(|e| e.to_string())?;
 let out_file = base_dir().join(format!("out-{}.json", uuid::Uuid::new_v4()));
 let mut req = req.clone();
 req["out"] = json!(out_file.display().to_string());
 let req = &req;
 let mut c = cmd(&env_python());
 c.arg(runner_path()).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
 let mut child = c.spawn().map_err(|_| "Lingkungan TimesFM tidak dapat dijalankan. Pasang ulang dari Pengaturan.".to_string())?;
 if let Some(mut stdin) = child.stdin.take() { stdin.write_all(req.to_string().as_bytes()).await.map_err(|e| e.to_string())?; }
 let out = tokio::time::timeout(Duration::from_secs(1800), child.wait_with_output()).await.map_err(|_| "TimesFM terlalu lama menjawab.".to_string())?.map_err(|e| e.to_string())?;
 let from_file = std::fs::read_to_string(&out_file).ok();
 let _ = std::fs::remove_file(&out_file);
 let text = from_file.unwrap_or_else(|| String::from_utf8_lossy(&out.stdout).into_owned());
 let start = text.rfind("{\"ok\"").unwrap_or(0);
 serde_json::from_str::<Value>(&text[start..]).map_err(|_| {
  let err = String::from_utf8_lossy(&out.stderr); let tail: String = err.lines().rev().take(3).collect::<Vec<_>>().join(" | ");
  format!("Jawaban TimesFM tidak dapat dibaca. {tail}")
 })
}
fn arrays(v: &Value, key: &str) -> Vec<Vec<f64>> {
 v[key].as_array().map(|rows| rows.iter().map(|r| r.as_array().map(|c| c.iter().map(|x| x.as_f64().unwrap_or(f64::NAN)).collect()).unwrap_or_default()).collect()).unwrap_or_default()
}

/// Computes a forecast. Returns the filled record (without id/created_at).
pub async fn compute(input: ForecastIn) -> Result<Forecast, String> {
 let h = input.horizon.clamp(1, 512);
 if input.series.is_empty() || input.series.len() > 8 { return Err("Pilih 1 sampai 8 kolom angka.".into()); }
 for s in &input.series { if s.values.len() < 6 { return Err(format!("Kolom \"{}\" baru punya {} angka. Minimal 6 titik data.", s.name, s.values.len())); } if s.values.iter().any(|v| !v.is_finite()) { return Err(format!("Kolom \"{}\" berisi nilai yang bukan angka.", s.name)); } }
 let want = match input.engine.as_str() { "timesfm" => "2.5", "timesfm3" => "3.0", "baseline" => "", _ => if ready("2.5") { "2.5" } else { "" } };
 if !want.is_empty() && !ready(want) { return Err(format!("TimesFM {want} belum terpasang. Pasang dari halaman Pengaturan, atau pilih metode statistik.")); }
 let holdouts: Vec<usize> = input.series.iter().map(|s| if input.backtest && s.values.len() >= 12 { h.min(s.values.len() / 4).max(1) } else { 0 }).collect();
 let mut out: Vec<SeriesOut> = Vec::new();
 let mut note;
 if want.is_empty() {
  for (s, &k) in input.series.iter().zip(&holdouts) {
   let fit = holt_winters(&s.values, h, input.period);
   let backtest = (k > 0).then(|| {
    let train = &s.values[..s.values.len() - k]; let actual = s.values[s.values.len() - k..].to_vec();
    let p = holt_winters(train, k, input.period).forecast; let (mae, mape) = errors(&actual, &p);
    Backtest { holdout: k, mae, mape, baseline_mae: mae, baseline_mape: mape, actual, predicted: p }
   });
   out.push(SeriesOut { name: s.name.clone(), dates: s.dates.clone(), values: s.values.clone(), forecast: fit.forecast, lower: fit.lower, upper: fit.upper, backtest });
  }
  note = "Metode statistik Holt-Winters (tren teredam dan pola musiman bila datanya cukup). Rentang menunjukkan perkiraan 80%.".into();
 } else {
  let mut batch: Vec<Vec<f64>> = input.series.iter().map(|s| s.values.clone()).collect();
  let mut h_all = h;
  for (s, &k) in input.series.iter().zip(&holdouts) { if k > 0 { batch.push(s.values[..s.values.len() - k].to_vec()); h_all = h_all.max(k); } }
  let positive = input.series.iter().all(|s| s.values.iter().all(|v| *v >= 0.0));
  let v = run_runner(&json!({"mode": "forecast", "model": want, "series": batch, "horizon": h_all, "positive": positive})).await?;
  if v["ok"].as_bool() != Some(true) { return Err(format!("TimesFM gagal: {}", v["error"].as_str().unwrap_or("tanpa keterangan"))); }
  let (p, lo, hi) = (arrays(&v, "point"), arrays(&v, "lower"), arrays(&v, "upper"));
  if p.len() != batch.len() { return Err("Jumlah hasil TimesFM tidak sesuai.".into()); }
  let mut extra = input.series.len();
  for (i, (s, &k)) in input.series.iter().zip(&holdouts).enumerate() {
   let backtest = (k > 0).then(|| {
    let actual = s.values[s.values.len() - k..].to_vec(); let pred: Vec<f64> = p[extra][..k].to_vec(); extra += 1;
    let (mae, mape) = errors(&actual, &pred);
    let base = holt_winters(&s.values[..s.values.len() - k], k, input.period).forecast; let (bm, bp) = errors(&actual, &base);
    Backtest { holdout: k, mae, mape, baseline_mae: bm, baseline_mape: bp, actual, predicted: pred }
   });
   out.push(SeriesOut { name: s.name.clone(), dates: s.dates.clone(), values: s.values.clone(), forecast: p[i][..h].to_vec(), lower: lo[i][..h].to_vec(), upper: hi[i][..h].to_vec(), backtest });
  }
  note = format!("Model fondasi TimesFM {want} dari Google Research, tanpa pelatihan ulang. Rentang menunjukkan persentil 10 sampai 90.");
  if want == "3.0" { note.push_str(" Bobot TimesFM 3.0 berlisensi non-komersial, khusus riset."); }
 }
 let label = if want.is_empty() { "Metode statistik".to_string() } else { format!("TimesFM {want}") };
 Ok(Forecast { title: input.title.trim().to_string(), unit: input.unit.trim().to_string(), source: input.source, engine: if want.is_empty() { "baseline".into() } else { format!("timesfm-{want}") }, engine_label: label, note, horizon: h, period: input.period, freq: input.freq, future_dates: input.future_dates.into_iter().take(h).collect(), series: out, ..Default::default() })
}

/* ------------------------------------------------------------------ */
/* Tables (CSV, TSV, Excel)                                            */
/* ------------------------------------------------------------------ */
fn split_line(line: &str, d: char) -> Vec<String> {
 let mut out = Vec::new(); let mut cur = String::new(); let mut q = false; let mut chars = line.chars().peekable();
 while let Some(c) = chars.next() {
  if c == '"' { if q && chars.peek() == Some(&'"') { cur.push('"'); chars.next(); } else { q = !q; } }
  else if c == d && !q { out.push(cur.trim().to_string()); cur.clear(); }
  else { cur.push(c); }
 }
 out.push(cur.trim().to_string()); out
}
pub fn parse_delimited(text: &str) -> Vec<Vec<String>> {
 let text = text.trim_start_matches('\u{feff}');
 let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
 let head = lines.first().copied().unwrap_or("");
 let d = ['\t', ';', ',', '|'].into_iter().max_by_key(|d| head.matches(*d).count()).unwrap_or(',');
 lines.iter().take(20001).map(|l| split_line(l, d)).collect()
}
fn excel_date(serial: f64) -> String {
 let base = chrono::NaiveDate::from_ymd_opt(1899, 12, 30).unwrap();
 let d = base + chrono::Duration::days(serial.floor() as i64);
 d.format("%Y-%m-%d").to_string()
}
pub fn parse_excel(bytes: &[u8], sheet: Option<&str>) -> Result<(Vec<String>, String, Vec<Vec<String>>), String> {
 use calamine::{Data, Reader};
 let mut wb = calamine::open_workbook_auto_from_rs(std::io::Cursor::new(bytes.to_vec())).map_err(|_| "Berkas Excel tidak dapat dibuka.".to_string())?;
 let names = wb.sheet_names().to_vec();
 let name = sheet.filter(|s| names.iter().any(|n| n == s)).map(str::to_string).or_else(|| names.first().cloned()).ok_or("Berkas Excel tidak berisi lembar kerja.")?;
 let range = wb.worksheet_range(&name).map_err(|_| "Lembar kerja tidak dapat dibaca.".to_string())?;
 let rows = range.rows().take(20001).map(|r| r.iter().map(|c| match c {
  Data::Empty => String::new(),
  Data::String(s) => s.trim().to_string(),
  Data::Float(f) => if f.fract() == 0.0 && f.abs() < 1e15 { format!("{}", *f as i64) } else { format!("{f}") },
  Data::Int(i) => i.to_string(),
  Data::Bool(b) => b.to_string(),
  Data::DateTime(d) => excel_date(d.as_f64()),
  Data::DateTimeIso(s) => s.chars().take(10).collect(),
  other => other.to_string(),
 }).collect::<Vec<String>>()).filter(|r| r.iter().any(|c| !c.is_empty())).collect();
 Ok((names, name, rows))
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn holt_winters_follows_trend_and_season() {
  let y: Vec<f64> = (0..48).map(|t| 100.0 + t as f64 * 2.0 + if t % 12 < 6 { 10.0 } else { -10.0 }).collect();
  let f = holt_winters(&y, 12, 12);
  assert_eq!(f.forecast.len(), 12);
  assert!(f.forecast[0] > 180.0 && f.forecast[0] < 220.0, "{}", f.forecast[0]);
  assert!(f.lower.iter().zip(&f.upper).all(|(l, u)| l <= u));
 }
 #[test]
 fn delimiters_are_detected() {
  let rows = parse_delimited("Bulan;Harga\n2024-01;\"12.500\"\n2024-02;13.000");
  assert_eq!(rows[0], vec!["Bulan", "Harga"]); assert_eq!(rows[1][1], "12.500");
 }
 #[test]
 fn excel_serial_dates() { assert_eq!(excel_date(45292.0), "2024-01-01"); }
}
