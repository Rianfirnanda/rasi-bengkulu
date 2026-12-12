//! Web research: recent Indonesian news (Google News RSS) and Indonesian
//! Wikipedia summaries, used as extra context for a simulation.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
pub struct Source { pub title: String, pub url: String, #[serde(default)] pub publisher: String, #[serde(default)] pub date: String, #[serde(default)] pub snippet: String }

fn between<'a>(s: &'a str, a: &str, b: &str) -> Option<&'a str> { let i = s.find(a)? + a.len(); let j = s[i..].find(b)? + i; Some(&s[i..j]) }
fn unescape(s: &str) -> String {
 let s = s.trim().trim_start_matches("<![CDATA[").trim_end_matches("]]>");
 s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'").replace("&nbsp;", " ").replace("&amp;", "&")
}
fn strip_tags(s: &str) -> String {
 let mut out = String::new(); let mut tag = false;
 for c in s.chars() { match c { '<' => tag = true, '>' => { tag = false; out.push(' '); } _ if !tag => out.push(c), _ => {} } }
 out.split_whitespace().collect::<Vec<_>>().join(" ")
}
pub fn parse_rss(xml: &str, limit: usize) -> Vec<Source> {
 let mut out = Vec::new();
 for chunk in xml.split("<item>").skip(1) {
  let item = chunk.split("</item>").next().unwrap_or("");
  let title = between(item, "<title>", "</title>").map(unescape).unwrap_or_default();
  let url = between(item, "<link>", "</link>").map(unescape).unwrap_or_default();
  if title.is_empty() || !url.starts_with("http") { continue; }
  let publisher = item.find("<source").and_then(|i| between(&item[i..], ">", "</source>")).map(unescape).unwrap_or_default();
  let date = between(item, "<pubDate>", "</pubDate>").map(|d| unescape(d)).unwrap_or_default();
  let snippet = between(item, "<description>", "</description>").map(|d| strip_tags(&unescape(d))).unwrap_or_default();
  let title = if !publisher.is_empty() { title.trim_end_matches(&format!(" - {publisher}")).to_string() } else { title };
  out.push(Source { title, url, publisher, date: short_date(&date), snippet: snippet.chars().take(300).collect() });
  if out.len() >= limit { break; }
 }
 out
}
fn short_date(rfc: &str) -> String { chrono::DateTime::parse_from_rfc2822(rfc).map(|d| d.format("%Y-%m-%d").to_string()).unwrap_or_else(|_| rfc.to_string()) }
fn enc(q: &str) -> String {
 q.bytes().map(|b| match b { b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(), b' ' => "+".into(), _ => format!("%{b:02X}") }).collect()
}
pub fn query_from(title: &str, question: &str) -> String {
 let stop = ["apa", "yang", "bagaimana", "jika", "dan", "di", "ke", "dari", "untuk", "terhadap", "akan", "ini", "itu", "dengan", "pada", "adalah", "apakah", "seperti", "serta", "atau", "para", "oleh", "dampak", "dampaknya", "reaksi", "tanggapan", "mengenai", "tentang", "terkait"];
 let base = if title.split_whitespace().count() >= 3 { title.to_string() } else { format!("{title} {question}") };
 let words: Vec<String> = base.split(|c: char| !c.is_alphanumeric()).filter(|w| w.len() > 1 && !stop.contains(&w.to_lowercase().as_str())).map(str::to_string).take(8).collect();
 if words.is_empty() { title.to_string() } else { words.join(" ") }
}
pub async fn news(client: &reqwest::Client, query: &str, limit: usize) -> Vec<Source> {
 let url = format!("https://news.google.com/rss/search?q={}&hl=id&gl=ID&ceid=ID:id", enc(query));
 let Ok(r) = client.get(url).header("User-Agent", "Mozilla/5.0 Civis-Lab").send().await else { return vec![] };
 let Ok(text) = r.text().await else { return vec![] };
 parse_rss(&text, limit)
}
pub async fn wikipedia(client: &reqwest::Client, query: &str, limit: usize) -> Vec<Source> {
 let url = format!("https://id.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch={}&gsrlimit={limit}&prop=extracts&exintro=1&explaintext=1&exchars=700&format=json&utf8=1", enc(query));
 let Ok(r) = client.get(url).header("User-Agent", concat!("Civis-Lab/", env!("CARGO_PKG_VERSION"), " (aplikasi desktop)")).send().await else { return vec![] };
 let Ok(v) = r.json::<Value>().await else { return vec![] };
 let mut out: Vec<(i64, Source)> = v["query"]["pages"].as_object().map(|pages| pages.values().filter_map(|p| {
  let title = p["title"].as_str()?.to_string();
  let snippet = p["extract"].as_str().unwrap_or("").to_string();
  if snippet.trim().is_empty() { return None; }
  Some((p["index"].as_i64().unwrap_or(99), Source { url: format!("https://id.wikipedia.org/wiki/{}", title.replace(' ', "_")), title, publisher: "Wikipedia".into(), date: String::new(), snippet: snippet.chars().take(700).collect() }))
 }).collect()).unwrap_or_default();
 out.sort_by_key(|x| x.0);
 out.into_iter().map(|x| x.1).collect()
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn rss_items_are_parsed() {
  let xml = "<rss><channel><item><title>Wapres baru dilantik - Kompas</title><link>https://news.google.com/a</link><pubDate>Thu, 10 Dec 2026 07:00:00 GMT</pubDate><description>&lt;a href=\"x\"&gt;Wapres baru&lt;/a&gt;</description><source url=\"https://kompas.com\">Kompas</source></item></channel></rss>";
  let v = parse_rss(xml, 5);
  assert_eq!(v.len(), 1); assert_eq!(v[0].title, "Wapres baru dilantik"); assert_eq!(v[0].publisher, "Kompas"); assert_eq!(v[0].date, "2026-12-10");
 }
 #[test]
 fn query_drops_filler_words() { assert_eq!(query_from("dampak pergantian wakil presiden gibran", ""), "pergantian wakil presiden gibran"); }
}
