use base64::Engine;
use std::{env, fs, path::PathBuf};
fn main() {
    let constants = fs::read_to_string("../core/constants.json").unwrap();
    let prior = fs::read_to_string("../core/prior.json").unwrap();
    let c: serde_json::Value = serde_json::from_str(&constants).unwrap();
    let mut p: serde_json::Value = serde_json::from_str(&prior).unwrap();
    let bits = base64::engine::general_purpose::STANDARD
        .decode(p["trigram"].as_str().unwrap())
        .unwrap();
    p.as_object_mut().unwrap().remove("source");
    p.as_object_mut().unwrap().remove("trigram");
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    fs::write(
        out.join("tables.bin"),
        rmp_serde::to_vec(&serde_json::json!([c, p])).unwrap(),
    )
    .unwrap();
    fs::write(out.join("bits.bin"), bits).unwrap();
    println!("cargo:rerun-if-changed=../core/constants.json");
    println!("cargo:rerun-if-changed=../core/prior.json");
}
