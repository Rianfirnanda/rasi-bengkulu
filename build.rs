fn main() {
    println!("cargo:rerun-if-changed=assets/rasi.ico");
    #[cfg(windows)]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("assets/rasi.ico");
        res.set("ProductName", "Civis Lab");
        res.set("FileDescription", "Civis Lab");
        let _ = res.compile();
    }
}
