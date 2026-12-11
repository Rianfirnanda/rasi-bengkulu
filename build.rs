fn main() {
    println!("cargo:rerun-if-changed=assets/rasi.ico");
    #[cfg(windows)]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("assets/rasi.ico");
        res.set("ProductName", "RASI Bengkulu");
        res.set("FileDescription", "RASI Bengkulu");
        let _ = res.compile();
    }
}
