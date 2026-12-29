mod grammar;
mod model;
mod random;
mod value;
use model::{Data, Space};
use std::{cell::RefCell, collections::HashMap, rc::Rc};
use value::{Value, value as json};
thread_local! {
    static DATA:Rc<Data>=Rc::new(Data::new());
    static SESSIONS:RefCell<HashMap<u32,Space>>=RefCell::new(HashMap::new());
    static SERIAL:RefCell<u32>=const{RefCell::new(0)};
    static OUTPUT:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
}
// The wrapper owns these buffers; exports are deliberately a small opaque ABI.
#[unsafe(no_mangle)]
pub extern "C" fn a(size: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; size].into_boxed_slice()) as *mut u8
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn f(ptr: *mut u8, size: usize) {
    unsafe {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, size)));
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn z() -> usize {
    OUTPUT.with(|o| o.borrow().len())
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn b(ptr: *const u8, size: usize) -> *const u8 {
    let result = value::decode(unsafe { std::slice::from_raw_parts(ptr, size) }).and_then(dispatch);
    let value = match result {
        Ok(v) => json!({"value":v}),
        Err(e) => json!({"error":e}),
    };
    OUTPUT.with(|o| {
        let mut o = o.borrow_mut();
        o.clear();
        value::encode(&value, &mut o);
        o.as_ptr()
    })
}
fn dispatch(v: Value) -> Result<Value, String> {
    match v["op"].as_str().unwrap_or("") {
        "create" => {
            let space = DATA.with(|data| Space::new(data.clone(), &v["settings"]))?;
            let id = SERIAL.with(|n| {
                let mut n = n.borrow_mut();
                *n = n.checked_add(1).expect("session IDs exhausted");
                *n
            });
            let value = json!({"id":id,"capacity":space.capacity,"profile":space.profile,"length":space.length});
            SESSIONS.with(|s| s.borrow_mut().insert(id, space));
            Ok(value)
        }
        "drop" => {
            SESSIONS.with(|s| {
                s.borrow_mut()
                    .remove(&(v["id"].as_u64().unwrap_or(0) as u32))
            });
            Ok(Value::Null)
        }
        "fit-model" => DATA.with(|data| Ok(data.fit_model())),
        "bits" => {
            let text = v["word"].as_str().ok_or("Expected a spelling")?;
            if !text.bytes().all(|c| c.is_ascii_lowercase()) {
                return Err("Expected lowercase ASCII letters".into());
            }
            let indexes = grammar::trigram(text);
            let bits = include_bytes!(concat!(env!("OUT_DIR"), "/bits.bin"));
            Ok(json!(
                indexes.map(|i| bits[i] as f64).sum::<f64>() / 16.0 / (text.len() + 1) as f64
            ))
        }
        "stats" => Ok(SESSIONS.with(|s| json!({"sessions":s.borrow().len()}))),
        _ => SESSIONS.with(|sessions| {
            let mut sessions = sessions.borrow_mut();
            let space = sessions
                .get_mut(&(v["id"].as_u64().unwrap_or(0) as u32))
                .ok_or("Search has been released")?;
            match v["op"].as_str() {
                Some("next") => {
                    let count = v["count"]
                        .as_u64()
                        .filter(|n| *n > 0 && *n <= 256)
                        .ok_or("Choose 1–256 names per batch")?;
                    let (names, done) = space.next(count as usize);
                    Ok(json!({"names":names,"done":done}))
                }
                Some("judge") => Ok(space
                    .judge(v["word"].as_str().unwrap_or(""))
                    .map_or(Value::Null, |s| json!({"name":s.name,"score":s.score,"mood":s.mood,"prior":s.prior,"quality":s.quality,"taken":s.taken}))),
                Some("probability") => {
                    let parts: Vec<String> =
                        v["parts"].as_array().ok_or("Expected reading parts")?.iter().map(|x| x.as_str().map(str::to_owned).ok_or("Expected reading text")).collect::<Result<_,_>>()?;
                    Ok(json!(space.probability(&parts)?))
                }
                Some("shapes") => Ok(space.shapes()),
                _ => Err("Unknown engine operation".into()),
            }
        }),
    }
}
