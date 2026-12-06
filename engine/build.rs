use base64::Engine;
use std::{env, fs, path::PathBuf};
fn main() {
    let constants = fs::read_to_string("../core/constants.json").unwrap();
    let prior = fs::read_to_string("../core/prior.json").unwrap();
    let mut c: serde_json::Value = serde_json::from_str(&constants).unwrap();
    let mut p: serde_json::Value = serde_json::from_str(&prior).unwrap();
    let bits = base64::engine::general_purpose::STANDARD
        .decode(p["trigram"].as_str().unwrap())
        .unwrap();
    p.as_object_mut().unwrap().remove("source");
    p.as_object_mut().unwrap().remove("trigram");
    for key in ["feel", "front", "dims", "consonant_phones", "vowel_phones"] {
        c.as_object_mut().unwrap().remove(key);
    }
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    fs::write(out.join("tables.bin"), pack(&serde_json::json!([c, p]))).unwrap();
    fs::write(out.join("bits.bin"), bits).unwrap();
    println!("cargo:rerun-if-changed=../core/constants.json");
    println!("cargo:rerun-if-changed=../core/prior.json");
}

// Build-only tagged values avoid shipping a general MessagePack decoder.
fn pack(value: &serde_json::Value) -> Vec<u8> {
    use serde_json::Value;
    let mut bytes = Vec::new();
    fn encode(value: &Value, out: &mut Vec<u8>) {
        fn len(n: usize, out: &mut Vec<u8>) {
            out.extend(u16::try_from(n).expect("table length").to_le_bytes());
        }
        match value {
            Value::Null => out.push(0),
            Value::Bool(b) => out.push(if *b { 2 } else { 1 }),
            Value::Number(n) => {
                out.push(3);
                out.extend(n.as_f64().unwrap().to_le_bytes());
            }
            Value::String(s) => {
                out.push(4);
                len(s.len(), out);
                out.extend(s.bytes());
            }
            Value::Array(a) => {
                out.push(5);
                len(a.len(), out);
                for v in a {
                    encode(v, out);
                }
            }
            Value::Object(m) => {
                out.push(6);
                len(m.len(), out);
                for (k, v) in m {
                    encode(&Value::String(k.clone()), out);
                    encode(v, out);
                }
            }
        }
    }
    encode(value, &mut bytes);
    bytes
}
