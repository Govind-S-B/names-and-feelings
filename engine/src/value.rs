use std::ops::{Index, IndexMut};
#[derive(Clone, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<Value>),
    Object(Vec<(String, Value)>),
}
impl Value {
    pub fn as_f64(&self) -> Option<f64> {
        if let Self::Number(n) = self {
            Some(*n)
        } else {
            None
        }
    }
    pub fn as_i64(&self) -> Option<i64> {
        self.as_f64()
            .filter(|n| {
                n.is_finite()
                    && n.fract() == 0.0
                    && *n >= i64::MIN as f64
                    && *n < -(i64::MIN as f64)
            })
            .map(|n| n as i64)
    }
    pub fn as_u64(&self) -> Option<u64> {
        self.as_f64()
            .filter(|n| n.is_finite() && n.fract() == 0.0 && *n >= 0.0 && *n < u64::MAX as f64)
            .map(|n| n as u64)
    }
    pub fn as_str(&self) -> Option<&str> {
        if let Self::String(s) = self {
            Some(s)
        } else {
            None
        }
    }
    pub fn as_array(&self) -> Option<&Vec<Value>> {
        if let Self::Array(v) = self {
            Some(v)
        } else {
            None
        }
    }
    pub fn as_object(&self) -> Option<&Vec<(String, Value)>> {
        if let Self::Object(v) = self {
            Some(v)
        } else {
            None
        }
    }
    pub fn is_object(&self) -> bool {
        matches!(self, Self::Object(_))
    }
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.as_object()?
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v)
    }
}
impl Index<&str> for Value {
    type Output = Value;
    fn index(&self, k: &str) -> &Value {
        self.get(k).unwrap_or(&Value::Null)
    }
}
impl Index<&String> for Value {
    type Output = Value;
    fn index(&self, k: &String) -> &Value {
        &self[k.as_str()]
    }
}
impl Index<usize> for Value {
    type Output = Value;
    fn index(&self, i: usize) -> &Value {
        self.as_array()
            .and_then(|a| a.get(i))
            .unwrap_or(&Value::Null)
    }
}
impl IndexMut<&str> for Value {
    fn index_mut(&mut self, k: &str) -> &mut Value {
        let Self::Object(m) = self else {
            panic!("expected object")
        };
        let i = match m.iter().position(|(key, _)| key == k) {
            Some(i) => i,
            None => {
                m.push((k.into(), Value::Null));
                m.len() - 1
            }
        };
        &mut m[i].1
    }
}
impl IndexMut<&String> for Value {
    fn index_mut(&mut self, k: &String) -> &mut Value {
        &mut self[k.as_str()]
    }
}
impl PartialEq<&str> for Value {
    fn eq(&self, s: &&str) -> bool {
        self.as_str() == Some(*s)
    }
}
pub trait ToValue {
    fn value(&self) -> Value;
}
impl ToValue for Value {
    fn value(&self) -> Value {
        self.clone()
    }
}
impl ToValue for str {
    fn value(&self) -> Value {
        Value::String(self.into())
    }
}
impl ToValue for String {
    fn value(&self) -> Value {
        Value::String(self.clone())
    }
}
impl<T: ToValue + ?Sized> ToValue for &T {
    fn value(&self) -> Value {
        (*self).value()
    }
}
impl<T: ToValue> ToValue for Vec<T> {
    fn value(&self) -> Value {
        Value::Array(self.iter().map(ToValue::value).collect())
    }
}
impl ToValue for bool {
    fn value(&self) -> Value {
        Value::Bool(*self)
    }
}
macro_rules! number{($($t:ty),*)=>{$(impl ToValue for $t{fn value(&self)->Value{Value::Number(*self as f64)}})*};}
number!(f64, i32, u32, usize);
macro_rules! value {
    ({$($k:literal:$v:expr),* $(,)?}) => { $crate::value::Value::Object(vec![$(($k.into(),$crate::value::ToValue::value(&$v))),*]) };
    ($v:expr) => {$crate::value::ToValue::value(&$v)};
}
pub(crate) use value;

pub fn decode(bytes: &[u8]) -> Result<Value, String> {
    decode_values(bytes, false)
}
pub fn decode_table(bytes: &[u8]) -> Result<Value, String> {
    decode_values(bytes, true)
}
fn decode_values(bytes: &[u8], compiled: bool) -> Result<Value, String> {
    fn take<'a>(bytes: &mut &'a [u8], n: usize) -> Result<&'a [u8], String> {
        if n > bytes.len() {
            return Err("Truncated engine command".into());
        }
        let (a, b) = bytes.split_at(n);
        *bytes = b;
        Ok(a)
    }
    fn read(
        bytes: &mut &[u8],
        depth: usize,
        compiled: bool,
        strings: &mut Vec<String>,
    ) -> Result<Value, String> {
        if depth > 32 {
            return Err("Engine command is nested too deeply".into());
        }
        let tag = take(bytes, 1)?[0];
        Ok(match tag {
            0 => Value::Null,
            1 => Value::Bool(false),
            2 => Value::Bool(true),
            3 => Value::Number(f64::from_le_bytes(take(bytes, 8)?.try_into().unwrap())),
            4 => {
                let n = u16::from_le_bytes(take(bytes, 2)?.try_into().unwrap()) as usize;
                Value::String(
                    std::str::from_utf8(take(bytes, n)?)
                        .map_err(|_| "Invalid engine text")?
                        .to_owned(),
                )
            }
            7 if compiled => Value::Number(
                i16::from_le_bytes(take(bytes, 2)?.try_into().unwrap()) as f64 / 10000.0,
            ),
            8 if compiled => Value::Number(
                i32::from_le_bytes(take(bytes, 4)?.try_into().unwrap()) as f64 / 10000.0,
            ),
            9 if compiled => {
                let i = u16::from_le_bytes(take(bytes, 2)?.try_into().unwrap()) as usize;
                Value::String(strings.get(i).ok_or("Invalid table string")?.clone())
            }
            10 if compiled => {
                let n = u16::from_le_bytes(take(bytes, 2)?.try_into().unwrap()) as usize;
                let s = std::str::from_utf8(take(bytes, n)?)
                    .map_err(|_| "Invalid table text")?
                    .to_owned();
                strings.push(s.clone());
                Value::String(s)
            }
            5 | 6 => {
                let n = u16::from_le_bytes(take(bytes, 2)?.try_into().unwrap()) as usize;
                if n > bytes.len() {
                    return Err("Invalid engine collection length".into());
                }
                if tag == 5 {
                    Value::Array(
                        (0..n)
                            .map(|_| read(bytes, depth + 1, compiled, strings))
                            .collect::<Result<_, _>>()?,
                    )
                } else {
                    let mut m = Vec::with_capacity(n);
                    for _ in 0..n {
                        let Value::String(k) = read(bytes, depth + 1, compiled, strings)? else {
                            return Err("Expected engine field name".into());
                        };
                        m.push((k, read(bytes, depth + 1, compiled, strings)?));
                    }
                    Value::Object(m)
                }
            }
            _ => return Err("Unknown engine value".into()),
        })
    }
    let mut rest = bytes;
    let v = read(&mut rest, 0, compiled, &mut vec![])?;
    if !rest.is_empty() {
        return Err("Trailing engine command bytes".into());
    }
    Ok(v)
}
pub fn encode(value: &Value, out: &mut Vec<u8>) {
    fn len(n: usize, out: &mut Vec<u8>) {
        out.extend(
            u16::try_from(n)
                .expect("engine value too long")
                .to_le_bytes(),
        )
    }
    match value {
        Value::Null => out.push(0),
        Value::Bool(b) => out.push(if *b { 2 } else { 1 }),
        Value::Number(n) => {
            if n.is_finite() {
                out.push(3);
                out.extend(n.to_le_bytes())
            } else {
                out.push(0)
            }
        }
        Value::String(s) => {
            out.push(4);
            len(s.len(), out);
            out.extend(s.bytes())
        }
        Value::Array(a) => {
            out.push(5);
            len(a.len(), out);
            for v in a {
                encode(v, out)
            }
        }
        Value::Object(m) => {
            out.push(6);
            len(m.len(), out);
            for (k, v) in m {
                encode(&Value::String(k.clone()), out);
                encode(v, out)
            }
        }
    }
}
