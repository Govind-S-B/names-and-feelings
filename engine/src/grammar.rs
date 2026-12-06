use serde::{Deserialize, Serialize};
#[derive(Clone, Serialize, Deserialize)]
pub struct Unit {
    pub text: String,
    pub sounds: Vec<String>,
    pub syllables: i32,
    pub vowel: bool,
    pub tags: Vec<String>,
}
impl Unit {
    pub fn tag(&self, s: &str) -> bool {
        self.tags.iter().any(|t| t == s)
    }
}
pub fn rare(text: &str) -> f64 {
    text.bytes().filter(|c| b"zxvkjqy".contains(c)).count() as f64
}
pub fn runs(word: &str) -> Vec<(usize, String)> {
    let word = word.replace("qu", "Q");
    let mut parts: Vec<String> = Vec::new();
    let mut last = None;
    for c in word.chars() {
        let vowel = "aeiouy".contains(c);
        if last != Some(vowel) {
            parts.push(String::new());
        }
        parts.last_mut().unwrap().push(c);
        last = Some(vowel);
    }
    let len = parts.len();
    parts
        .into_iter()
        .enumerate()
        .map(|(i, p)| {
            let vowel = b"aeiouy".contains(&p.as_bytes()[0]);
            let pos = if vowel {
                if i == len - 1 && i != 0 {
                    5
                } else if i == 0 {
                    3
                } else {
                    4
                }
            } else if i == 0 {
                0
            } else if i == len - 1 {
                2
            } else {
                1
            };
            (pos, p.replace('Q', "qu"))
        })
        .collect()
}
fn manner(s: &str) -> usize {
    match s {
        "m" | "n" => 0,
        "l" | "r" => 1,
        "w" => 2,
        "f" | "s" | "sh" | "h" | "th" | "v" | "z" => 3,
        "p" | "t" | "k" | "b" | "d" | "g" => 4,
        _ => 5,
    }
}
fn place(s: &str) -> i32 {
    match s {
        "p" | "b" | "m" | "f" | "v" | "w" => 0,
        "k" | "g" | "h" => 2,
        _ => 1,
    }
}
#[derive(Default)]
pub struct Traits {
    pub complexity: f64,
    pub echo_c: f64,
    pub echo_v: f64,
    pub max_c: usize,
    pub max_v: usize,
    pub redup: f64,
    pub manners: usize,
    pub inward: f64,
    pub uh: f64,
    pub sibilants: usize,
    pub double_after_long: bool,
    pub digraphs: f64,
    pub syllables: f64,
}
fn count<'a>(counts: &mut Vec<(&'a str, usize)>, key: &'a str) {
    if let Some((_, n)) = counts.iter_mut().find(|(s, _)| *s == key) {
        *n += 1;
    } else {
        counts.push((key, 1));
    }
}
pub fn traits(parts: &[&Unit]) -> Traits {
    let mut t = Traits::default();
    let (mut cons, mut vows): (Vec<(&str, usize)>, Vec<(&str, usize)>) = (
        Vec::with_capacity(parts.len() * 3),
        Vec::with_capacity(parts.len()),
    );
    let mut manners = 0u8;
    let (mut sounds, mut inward, mut last_place) = (0, 0i32, -1);
    for (i, p) in parts.iter().enumerate() {
        let next = parts.get(i + 1);
        let prev = i.checked_sub(1).and_then(|j| parts.get(j));
        if p.vowel {
            t.syllables += p.syllables as f64;
            count(&mut vows, &p.text);
            if p.text.len() > 1 {
                t.digraphs += 1.0;
                t.complexity += if p.tag("hi") && next.is_none() {
                    0.5
                } else if p.tag("him") {
                    1.5
                } else {
                    1.0
                };
            }
            if p.text == "u"
                && next.is_some_and(|n| {
                    n.sounds.len() > 1
                        || n.tag("dbl")
                        || (i == parts.len() - 2 && n.text != "m" && n.text != "s")
                })
            {
                t.uh += 1.0;
            }
        } else {
            let dbl = p.tag("dbl");
            t.complexity += if p.sounds.len() >= 3 {
                2.0
            } else if p.sounds.len() == 2 || dbl {
                1.0
            } else if p.text.len() > 1 {
                0.5
            } else {
                0.0
            };
            if dbl && prev.is_none_or(|p| p.text.len() != 1 || p.text == "y") {
                t.double_after_long = true;
            }
            for s in &p.sounds {
                count(&mut cons, s);
                manners |= 1 << manner(s);
                sounds += 1;
                if ["s", "z", "sh", "ch", "j"].contains(&s.as_str()) {
                    t.sibilants += 1;
                }
            }
            let here = place(&p.sounds[0]);
            if last_place >= 0 {
                inward += (here - last_place).signum();
            }
            last_place = here;
            if next.is_some()
                && parts.get(i + 2).is_some_and(|x| x.text == p.text)
                && parts
                    .get(i + 3)
                    .is_some_and(|x| x.text == next.unwrap().text)
            {
                t.redup += 1.0;
            }
        }
    }
    for (_, n) in &cons {
        t.echo_c += (*n - 1) as f64;
        t.max_c = t.max_c.max(*n);
    }
    for (_, n) in &vows {
        t.echo_v += (*n - 1) as f64;
        t.max_v = t.max_v.max(*n);
    }
    t.manners = if sounds >= 3 {
        (manners.count_ones() as usize).min(3)
    } else {
        0
    };
    t.inward = inward.signum() as f64;
    t
}
pub fn trigram(text: &str) -> impl Iterator<Item = usize> + '_ {
    let (mut a, mut b) = (0, 0);
    text.bytes()
        .map(|c| (c - b'a' + 1) as usize)
        .chain(std::iter::once(27))
        .map(move |c| {
            let index = (a * 28 + b) * 28 + c;
            a = b;
            b = c;
            index
        })
}
