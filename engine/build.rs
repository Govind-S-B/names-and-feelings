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
    fn encode(
        value: &Value,
        out: &mut Vec<u8>,
        strings: &mut std::collections::HashMap<String, u16>,
    ) {
        fn len(n: usize, out: &mut Vec<u8>) {
            out.extend(u16::try_from(n).expect("table length").to_le_bytes());
        }
        match value {
            Value::Null => out.push(0),
            Value::Bool(b) => out.push(if *b { 2 } else { 1 }),
            Value::Number(n) => {
                let n = n.as_f64().unwrap();
                let fixed = (n * 10000.0).round();
                if fixed / 10000.0 == n && fixed >= i16::MIN as f64 && fixed <= i16::MAX as f64 {
                    out.push(7);
                    out.extend((fixed as i16).to_le_bytes());
                } else if fixed / 10000.0 == n
                    && fixed >= i32::MIN as f64
                    && fixed <= i32::MAX as f64
                {
                    out.push(8);
                    out.extend((fixed as i32).to_le_bytes());
                } else {
                    out.push(3);
                    out.extend(n.to_le_bytes());
                }
            }
            Value::String(s) => {
                if let Some(index) = strings.get(s) {
                    out.push(9);
                    out.extend(index.to_le_bytes());
                } else {
                    let index = u16::try_from(strings.len()).unwrap();
                    strings.insert(s.clone(), index);
                    out.push(10);
                    len(s.len(), out);
                    out.extend(s.bytes());
                }
            }
            Value::Array(a) => {
                out.push(5);
                len(a.len(), out);
                for v in a {
                    encode(v, out, strings);
                }
            }
            Value::Object(m) => {
                out.push(6);
                len(m.len(), out);
                for (k, v) in m {
                    encode(&Value::String(k.clone()), out, strings);
                    encode(v, out, strings);
                }
            }
        }
    }
    encode(value, &mut bytes, &mut std::collections::HashMap::new());
    bytes
}
