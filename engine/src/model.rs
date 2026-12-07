use crate::value::{Value, value as json};
use crate::{
    grammar::{Unit, rare, runs, sound_id, sound_traits, traits, trigram},
    random::Random,
};
use std::{
    collections::{BinaryHeap, HashMap, HashSet, VecDeque},
    rc::Rc,
};
#[link(wasm_import_module = "m")]
unsafe extern "C" {
    #[link_name = "e"]
    fn exp_js(x: f64) -> f64;
    #[link_name = "l"]
    fn log_js(x: f64) -> f64;
    #[link_name = "r"]
    fn round_js(x: f64) -> f64;
}
fn exp(x: f64) -> f64 {
    unsafe { exp_js(x) }
}
fn log(x: f64) -> f64 {
    unsafe { log_js(x) }
}
fn number(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}
fn get(v: &Value, k: &str) -> f64 {
    number(&v[k])
}
fn strings(v: &Value) -> Vec<String> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|x| x.as_str().unwrap().to_owned())
        .collect()
}
const GLOBAL: [&str; 14] = [
    "vowelStart",
    "open",
    "complexity",
    "echoC",
    "echoV",
    "redup",
    "manners1",
    "manners2",
    "manners3",
    "inward",
    "rare",
    "uh",
    "bits",
    "worstBits",
];
const FEATURES: [&str; 16] = [
    "vowelStart",
    "open",
    "complexity",
    "echoC",
    "echoV",
    "redup",
    "manners1",
    "manners2",
    "manners3",
    "rare",
    "uh",
    "syllables",
    "digraphs",
    "bits",
    "length",
    "bias",
];
const POS: [&str; 6] = ["o", "m", "c", "i", "n", "f"];
#[derive(Default)]
struct Block {
    edges: [u32; 26],
    flags: u8,
}
pub struct Data {
    c: Value,
    p: Value,
    units: Vec<Vec<Unit>>,
    lessons: HashMap<String, Vec<f64>>,
    teacher: Vec<String>,
    blocked: Vec<Block>,
    global: [f64; 14],
    features: Vec<Vec<f64>>,
}
impl Data {
    pub fn new() -> Self {
        let bytes = include_bytes!(concat!(env!("OUT_DIR"), "/tables.bin"));
        let Value::Array(values) = crate::value::decode_table(bytes).unwrap() else {
            unreachable!()
        };
        let mut values = values.into_iter();
        let c = values.next().unwrap();
        let p = values.next().unwrap();
        let mut units = vec![vec![]; 6];
        let mut vowel_ids = HashMap::new();
        for (field, vowel) in [("consonants", false), ("vowels", true)] {
            for row in c[field].as_array().unwrap() {
                let positions = row[0].as_str().unwrap();
                let tags = row
                    .as_array()
                    .unwrap()
                    .get(2)
                    .and_then(Value::as_str)
                    .unwrap_or("");
                for item in row[1].as_str().unwrap().split(' ') {
                    let (text, spec) = item.split_once(':').unwrap_or((item, item));
                    let sounds: Vec<String> = spec.split('+').map(str::to_owned).collect();
                    let vowel_id = if vowel {
                        let next = vowel_ids.len();
                        *vowel_ids.entry(text.to_owned()).or_insert(next)
                    } else {
                        0
                    };
                    assert!(vowel_id < 32);
                    let (manners, sibilants, place) = if vowel {
                        (0, 0, 0)
                    } else {
                        sound_traits(&sounds)
                    };
                    let sound_ids = if vowel {
                        vec![]
                    } else {
                        sounds.iter().map(|s| sound_id(s)).collect::<Vec<_>>()
                    };
                    for pos in positions.chars() {
                        let i = POS.iter().position(|p| p.starts_with(pos)).unwrap();
                        units[i].push(Unit {
                            sound_ids: sound_ids.clone(),
                            vowel_id,
                            manners,
                            sibilants,
                            place,
                            text: text.to_owned(),
                            syllables: if vowel { sounds.len() as i32 } else { 0 },
                            sounds: sounds.clone(),
                            vowel,
                            tags: if tags.is_empty() {
                                vec![]
                            } else {
                                tags.split(' ').map(str::to_owned).collect()
                            },
                        });
                    }
                }
            }
        }
        let teacher: Vec<String> = p["teacher"]["moods"]
            .as_object()
            .unwrap()
            .iter()
            .map(|(k, _)| k)
            .cloned()
            .collect();
        let sources: Vec<&Value> = teacher
            .iter()
            .map(|m| &p["teacher"]["moods"][m])
            .chain(std::iter::once(&p["teacher"]["quality"]))
            .collect();
        let mut lessons = HashMap::new();
        for (k, source) in sources.iter().enumerate() {
            for (feature, value) in source.as_object().unwrap() {
                lessons
                    .entry(feature.clone())
                    .or_insert_with(|| vec![0.0; sources.len()])[k] = number(value);
            }
        }
        let mut blocked = vec![Block::default()];
        for pattern in strings(&c["blocklist"]) {
            let start = pattern.starts_with('^');
            let end = pattern.ends_with('$');
            let mut node = 0;
            for byte in pattern
                .trim_start_matches('^')
                .trim_end_matches('$')
                .bytes()
            {
                let edge = (byte - b'a') as usize;
                node = if blocked[node].edges[edge] != 0 {
                    blocked[node].edges[edge] as usize
                } else {
                    let i = blocked.len();
                    blocked.push(Block::default());
                    blocked[node].edges[edge] = i as u32;
                    i
                };
            }
            blocked[node].flags |= 1 << ((start as u8) * 2 + end as u8);
        }
        let global = GLOBAL.map(|k| get(&p["global"], k));
        let features = FEATURES
            .iter()
            .map(|k| {
                lessons
                    .get(*k)
                    .cloned()
                    .unwrap_or_else(|| vec![0.0; sources.len()])
            })
            .collect();
        Self {
            global,
            features,
            c,
            p,
            units,
            lessons,
            teacher,
            blocked,
        }
    }
    fn taught(&self, feature: &str, amount: f64, into: &mut [f64]) {
        if let Some(values) = self.lessons.get(feature) {
            for (dest, v) in into.iter_mut().zip(values) {
                *dest += v * amount;
            }
        }
    }
    fn feature(&self, index: usize, amount: f64, into: &mut [f64]) {
        for (dest, value) in into.iter_mut().zip(&self.features[index]) {
            *dest += value * amount;
        }
    }
    fn blocked(&self, text: &str) -> bool {
        for start in 0..text.len() {
            let mut node = 0;
            for (offset, byte) in text.as_bytes()[start..].iter().enumerate() {
                let next = self.blocked[node].edges[(byte - b'a') as usize];
                if next == 0 {
                    break;
                }
                node = next as usize;
                let flags = self.blocked[node].flags;
                let end = start + offset + 1 == text.len();
                if flags & 1 != 0
                    || end && flags & 2 != 0
                    || start == 0 && flags & 4 != 0
                    || start == 0 && end && flags & 8 != 0
                {
                    return true;
                }
            }
        }
        false
    }
}
#[derive(Clone)]
pub struct Token {
    pub unit: Unit,
    pub weight: f64,
    base: f64,
    mood: f64,
    taught: Vec<f64>,
    signature: Vec<i32>,
}
#[derive(Clone)]
struct OptionStep {
    token: usize,
    index: usize,
    count: f64,
    mass: f64,
}
struct Options {
    list: Vec<OptionStep>,
    cumulative: Vec<f64>,
}
pub struct Shape {
    pub slots: Vec<Vec<usize>>,
    pub syllables: i32,
    pub count: f64,
    pub mass: f64,
    pub prior: f64,
    memo: Vec<Option<(f64, f64)>>,
    transitions: Vec<Option<Box<Options>>>,
    lengths: usize,
    syllable_width: usize,
}
impl Shape {
    fn new(
        slots: Vec<Vec<usize>>,
        length: i32,
        syllables: i32,
        prior: f64,
        tokens: &[Token],
    ) -> Self {
        let states = slots.len() * (length as usize + 1) * (syllables as usize + 1);
        let mut s = Self {
            slots,
            syllables,
            prior,
            count: 0.0,
            mass: 0.0,
            memo: vec![None; states],
            transitions: (0..states).map(|_| None).collect(),
            lengths: length as usize + 1,
            syllable_width: syllables as usize + 1,
        };
        (s.count, s.mass) = s.partition(0, length, syllables, tokens);
        s
    }
    fn partition(
        &mut self,
        depth: usize,
        left: i32,
        syllables: i32,
        tokens: &[Token],
    ) -> (f64, f64) {
        if depth == self.slots.len() {
            return if left == 0 && syllables == 0 {
                (1.0, 1.0)
            } else {
                (0.0, 0.0)
            };
        }
        if left <= 0 || syllables < 0 {
            return (0.0, 0.0);
        }
        let key = (depth * self.lengths + left as usize) * self.syllable_width + syllables as usize;
        if let Some(v) = self.memo[key] {
            return v;
        }
        let (mut count, mut mass) = (0.0, 0.0);
        for i in 0..self.slots[depth].len() {
            let token = &tokens[self.slots[depth][i]];
            let (n, w) = self.partition(
                depth + 1,
                left - token.unit.text.len() as i32,
                syllables - token.unit.syllables,
                tokens,
            );
            count += n;
            mass += token.weight * w;
        }
        self.memo[key] = Some((count, mass));
        (count, mass)
    }
    fn options(&mut self, depth: usize, left: i32, syllables: i32, tokens: &[Token]) -> &Options {
        let key = (depth * self.lengths + left as usize) * self.syllable_width + syllables as usize;
        if self.transitions[key].is_none() {
            let mut list = vec![];
            let mut cumulative = vec![];
            let mut running = 0.0;
            for index in 0..self.slots[depth].len() {
                let token = self.slots[depth][index];
                let t = &tokens[token];
                let (count, mass) = self.partition(
                    depth + 1,
                    left - t.unit.text.len() as i32,
                    syllables - t.unit.syllables,
                    tokens,
                );
                if count != 0.0 {
                    running += t.weight * mass;
                    cumulative.push(running);
                    list.push(OptionStep {
                        token,
                        index,
                        count,
                        mass,
                    });
                }
            }
            self.transitions[key] = Some(Box::new(Options { list, cumulative }));
        }
        self.transitions[key].as_ref().unwrap()
    }
}
#[derive(Default)]
enum Children {
    #[default]
    None,
    Dense(Box<[u32]>),
    Sparse(Vec<(u16, u32)>),
}
#[derive(Default)]
struct Removed {
    cache: u32,
    mass: f64,
    count: f64,
    children: Children,
}
impl Removed {
    fn child(&self, index: usize) -> Option<u32> {
        match &self.children {
            Children::None => None,
            Children::Dense(links) => {
                if links[index] == 0 {
                    None
                } else {
                    Some(links[index])
                }
            }
            Children::Sparse(links) => links
                .iter()
                .find(|(key, _)| *key as usize == index)
                .map(|(_, child)| *child),
        }
    }
    fn link(&mut self, index: usize, child: u32, width: usize, depth: usize) {
        if matches!(self.children, Children::None) {
            self.children = if depth < 3 {
                Children::Dense(vec![0; width].into_boxed_slice())
            } else {
                Children::Sparse(Vec::new())
            };
        }
        match &mut self.children {
            Children::Dense(links) => links[index] = child,
            Children::Sparse(links) => links.push((index as u16, child)),
            Children::None => unreachable!(),
        }
    }
}
#[derive(Clone)]
pub struct Scored {
    pub name: String,
    pub score: f64,
    pub mood: f64,
    pub prior: f64,
    pub quality: f64,
    pub taken: f64,
}
struct Candidate {
    rating: Scored,
    base_mood: f64,
    prior_effect: f64,
    features: Vec<(usize, f64)>,
    exact: bool,
    parts: Vec<usize>,
    index: usize,
}
impl PartialEq for Candidate {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == std::cmp::Ordering::Equal
    }
}
impl Eq for Candidate {}
impl PartialOrd for Candidate {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
impl Ord for Candidate {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.rating
            .score
            .total_cmp(&other.rating.score)
            .then(other.index.cmp(&self.index))
    }
}
pub struct Space {
    data: Rc<Data>,
    pub length: i32,
    pub profile: Value,
    pub capacity: f64,
    tokens: Vec<Token>,
    positions: Vec<Vec<usize>>,
    shapes: Vec<Shape>,
    character: Value,
    target: Vec<f64>,
    above: f64,
    length_offset: f64,
    reading: Vec<(usize, f64)>,
    signatures: Vec<f64>,
    scoring: [f64; 9],
    reading_ceiling: f64,
    rng: Random,
    nodes: Vec<Removed>,
    roots: Vec<usize>,
    proposed: f64,
    proposal_weights: Vec<f64>,
    weight_caches: Vec<Box<[f64]>>,
    recent: HashSet<String>,
    older: HashSet<String>,
    last_use: HashMap<String, usize>,
    kept: usize,
    pending: VecDeque<String>,
}
fn sum(values: impl IntoIterator<Item = f64>) -> f64 {
    let (mut total, mut correction) = (0.0f64, 0.0f64);
    for value in values {
        let next = total + value;
        correction += if total.abs() >= value.abs() {
            total - next + value
        } else {
            value - next + total
        };
        total = next;
    }
    total + correction
}
fn choose(weights: &[f64], rng: &mut Random) -> usize {
    let (mut total, mut last) = (0.0, 0);
    for (i, w) in weights.iter().enumerate() {
        if *w != 0.0 {
            total += w;
            last = i;
        }
    }
    let mut threshold = rng.next() * total;
    for (i, w) in weights.iter().enumerate() {
        if *w == 0.0 {
            continue;
        }
        threshold -= w;
        if threshold < 0.0 {
            return i;
        }
    }
    last
}
fn available(used: Option<&Removed>, mass: f64, count: f64) -> f64 {
    if used.is_some_and(|u| u.count == count) {
        0.0
    } else {
        (mass - used.map_or(0.0, |u| u.mass)).max(mass * 1e-14)
    }
}
impl Space {
    pub fn new(data: Rc<Data>, settings: &Value) -> Result<Self, String> {
        let c = &data.c;
        let p = &data.p;
        let length = settings["length"].as_i64().unwrap_or(7) as i32;
        let syllables = settings["syllables"].as_i64().map(|s| s as i32);
        if !(3..=14).contains(&length) {
            return Err("mood length must be from 3 to 14 characters".into());
        }
        if syllables.is_some_and(|s| !(1..=5).contains(&s)) {
            return Err("syllables must be from 1 to 5".into());
        }
        let opening = settings["opening"].as_str().unwrap_or("any");
        if !["any", "vowel", "consonant", "cluster"].contains(&opening) {
            return Err("opening must be vowel, consonant, cluster, or any".into());
        }
        let mix = if settings["moodMix"].is_object() {
            settings["moodMix"].clone()
        } else {
            Value::Object(vec![(
                settings["mood"].as_str().unwrap_or("calm").into(),
                Value::Number(1.0),
            )])
        };
        let mut weights: Vec<(String, f64)> = c["moods"]
            .as_object()
            .unwrap()
            .iter()
            .map(|(k, _)| k)
            .filter_map(|m| {
                let weight = get(&mix, m);
                if weight > 0.0 {
                    Some((m.clone(), weight))
                } else {
                    None
                }
            })
            .collect();
        let total: f64 = weights.iter().map(|(_, w)| w).sum();
        if total == 0.0 {
            return Err("Choose at least one mood with a positive weight.".into());
        }
        for (_, w) in &mut weights {
            *w /= total;
        }
        let mut character = c["character"][&weights[0].0].clone();
        for key in [
            "sharp",
            "flow",
            "bright",
            "bounce",
            "rhythm",
            "vowelStart",
            "closed",
            "repeat",
            "budget",
        ] {
            character[key] = json!(
                weights
                    .iter()
                    .fold(0.0, |s, (m, w)| s + get(&c["character"][m], key) * w)
            );
        }
        character["focus"] = json!(weights.iter().fold(0.0, |s, (m, w)| s
            + c["character"][m]["focus"].as_f64().unwrap_or(1.0) * w));
        for key in ["tags", "endings", "accent"] {
            character[key] = json!({});
            for (m, w) in &weights {
                for (k, v) in c["character"][m][key].as_object().unwrap() {
                    character[key][k] = json!(get(&character[key], k) + number(v) * w);
                }
            }
        }
        let mut profile = json!({});
        let mut recipe = vec![];
        for dial in ["energy", "weight", "novelty"] {
            let value = weights
                .iter()
                .fold(0.0, |s, (m, w)| s + get(&c["moods"][m], dial) * w);
            let value = unsafe { round_js(value) };
            recipe.push(value);
            let actual = settings.get(dial).map(number).unwrap_or(value);
            profile[dial] = json!(unsafe { round_js(actual) });
        }
        let first_ending = c["moods"][&weights[0].0]["ending"].as_str().unwrap();
        let ending = settings["ending"].as_str().unwrap_or(
            if weights
                .iter()
                .all(|(m, _)| c["moods"][m]["ending"] == first_ending)
            {
                first_ending
            } else {
                "either"
            },
        );
        profile["ending"] = json!(ending);
        let target: Vec<f64> = vec![
            get(&profile, "energy"),
            get(&profile, "weight"),
            get(&profile, "novelty"),
            get(&character, "sharp"),
            get(&character, "flow"),
            get(&character, "bright"),
            get(&character, "bounce"),
        ]
        .into_iter()
        .map(|v| (v - 5.0) / 5.0)
        .collect();
        let offset: Vec<f64> = ["energy", "weight", "novelty"]
            .iter()
            .enumerate()
            .map(|(i, k)| (get(&profile, k) - recipe[i]) / 5.0)
            .collect();
        let shift = [
            offset[0],
            offset[1],
            offset[2],
            0.8 * offset[0],
            -0.6 * offset[0],
            -0.6 * offset[1],
            0.0,
        ];
        let familiarity = 1.0 - 0.5 * target[2].max(0.0);
        let mut tokens = vec![];
        let mut positions = vec![vec![]; 6];
        for (pos, units) in data.units.iter().enumerate() {
            for u in units {
                let (mut fit, mut style) = (0.0, 0.0);
                for d in 0..target.len() {
                    let mut mean = 0.0;
                    for s in &u.sounds {
                        mean += number(&c["sound"][s][d]);
                    }
                    mean /= u.sounds.len() as f64;
                    fit += target[d] * mean;
                    style += get(c, "dialGain") * shift[d] * mean;
                }
                if rare(&u.text) > 0.0 {
                    style += get(c, "dialGain") * 0.5 * offset[2];
                }
                for tag in &u.tags {
                    style += get(&character["tags"], tag);
                }
                if !u.vowel && u.sounds.len() > 1 {
                    style += get(&character["tags"], "cluster");
                }
                if rare(&u.text) > 0.0 {
                    style += get(&character["tags"], "rareLetter");
                }
                if ["th", "ph", "w"].contains(&u.text.as_str()) {
                    style += character["tags"]["soft"].as_f64().unwrap_or(-0.8);
                }
                let mut seen = HashSet::new();
                for s in &u.sounds {
                    if seen.insert(s) {
                        style += get(&character["accent"], s);
                    }
                }
                style += get(&character["accent"], &format!("={}", u.text));
                if pos == 2 || pos == 5 {
                    style += get(&character["endings"], &u.text);
                }
                let base = p["tokens"][POS[pos]][&u.text].as_f64().unwrap_or(-1.0);
                let mood = get(&character, "focus") * (get(c, "beta") * fit + style);
                let mut taught = vec![0.0; data.teacher.len() + 1];
                let mut seen = HashSet::new();
                for s in &u.sounds {
                    if seen.insert(s) {
                        data.taught(&format!("s:{s}"), 1.0, &mut taught);
                    }
                }
                if pos == 0 || pos == 3 {
                    for s in &u.sounds {
                        data.taught(&format!("first:{s}"), 1.0, &mut taught);
                    }
                }
                if pos == 2 || pos == 5 {
                    data.taught(&format!("end:{}", u.text), 1.0, &mut taught);
                }
                for tag in &u.tags {
                    data.taught(&format!("tag:{tag}"), 1.0, &mut taught);
                }
                if !u.vowel && u.sounds.len() > 1 {
                    data.taught("cluster", 1.0, &mut taught);
                }
                positions[pos].push(tokens.len());
                tokens.push(Token {
                    unit: u.clone(),
                    weight: exp(familiarity * base + mood),
                    base,
                    mood,
                    taught,
                    signature: vec![],
                });
            }
        }
        let onset: Vec<usize> = positions[0]
            .iter()
            .copied()
            .filter(|i| match opening {
                "consonant" => tokens[*i].unit.sounds.len() == 1,
                "cluster" => tokens[*i].unit.sounds.len() > 1,
                _ => true,
            })
            .collect();
        let rhythm = 1.1 + 0.27 * length as f64 + get(&character, "rhythm");
        let mut shapes = vec![];
        for groups in 1..=5 {
            for starts in [false, true] {
                if opening == "vowel" && starts
                    || ["consonant", "cluster"].contains(&opening) && !starts
                {
                    continue;
                }
                for ends in [false, true] {
                    if ending != "either" && ends != (ending == "closed") {
                        continue;
                    }
                    if groups == 1 && !starts && !ends {
                        continue;
                    }
                    let mut slots = if starts { vec![onset.clone()] } else { vec![] };
                    for g in 0..groups {
                        let last = g == groups - 1 && !ends;
                        let first = g == 0 && !starts;
                        slots.push(
                            positions[if last {
                                5
                            } else if first {
                                3
                            } else {
                                4
                            }]
                            .clone(),
                        );
                        if g < groups - 1 {
                            slots.push(positions[1].clone());
                        }
                    }
                    if ends {
                        slots.push(positions[2].clone());
                    }
                    for total in groups..=5.min(groups * 2) {
                        if syllables.is_some_and(|s| s != total) {
                            continue;
                        }
                        let distance = total as f64 - rhythm;
                        let prior = exp(-(distance * distance) / 0.605)
                            * exp((get(&character["tags"], "hi") - 1.0) * (total - groups) as f64)
                            * (if starts {
                                1.0 - get(&character, "vowelStart")
                            } else {
                                get(&character, "vowelStart")
                            })
                            * (if ending == "either" {
                                if ends {
                                    get(&character, "closed")
                                } else {
                                    1.0 - get(&character, "closed")
                                }
                            } else {
                                1.0
                            });
                        let shape = Shape::new(slots.clone(), length, total, prior, &tokens);
                        if shape.count != 0.0 {
                            shapes.push(shape);
                        }
                    }
                }
            }
        }
        let capacity = sum(shapes.iter().map(|s| s.count));
        if capacity == 0.0 {
            return Err(format!(
                "no words fit opening={opening}, syllables={}, ending={ending}, length={length}; relax a structural or length constraint",
                syllables.map_or("auto".into(), |s| s.to_string())
            ));
        }
        let lengths: Vec<i32> = p["lengths"]
            .as_object()
            .unwrap()
            .iter()
            .map(|(k, _)| k)
            .map(|k| k.parse().unwrap())
            .collect();
        let low = *lengths.iter().min().unwrap();
        let high = *lengths.iter().max().unwrap();
        let length_offset = if length < low {
            get(&p["lengths"], &low.to_string()) + 2.5 * (low - length) as f64
        } else if length > high {
            get(&p["lengths"], &high.to_string()) - 1.5 * (length - high) as f64
        } else {
            get(&p["lengths"], &length.to_string())
        };
        let reading: Vec<(usize, f64)> = weights
            .iter()
            .filter_map(|(m, w)| data.teacher.iter().position(|t| t == m).map(|i| (i, *w)))
            .collect();
        let signatures: Vec<(Vec<String>, f64)> = weights
            .iter()
            .map(|(m, w)| (strings(&c["character"][m]["signature"]), *w))
            .collect();
        for token in &mut tokens {
            token.signature = signatures
                .iter()
                .map(|(sounds, _)| {
                    let literal = sounds.contains(&format!("={}", token.unit.text)) as i32;
                    literal
                        + if token.unit.vowel {
                            0
                        } else {
                            token
                                .unit
                                .sounds
                                .iter()
                                .filter(|s| sounds.contains(s))
                                .count() as i32
                        }
                })
                .collect();
        }
        let scoring = [
            get(&character, "focus"),
            get(c, "kappa"),
            get(&character, "repeat"),
            get(&character, "budget"),
            get(c, "gamma"),
            get(c, "tau"),
            get(c, "delta"),
            get(p, "bias"),
            get(p, "enough"),
        ];
        let known = reading.iter().fold(0.0, |total, (_, share)| total + share);
        assert!(scoring[4] >= 0.0);
        let reading_ceiling = if known != 0.0 {
            scoring[4] * known * log(0.85)
        } else {
            0.0
        };
        let signatures = signatures.into_iter().map(|(_, share)| share).collect();
        let seed = match &settings["seed"] {
            Value::String(s) => s.clone(),
            Value::Number(_) => return Err("Seed must be a decimal string".into()),
            _ => "42".into(),
        };
        let rng = Random::new(&seed)?;
        let nodes = shapes.iter().map(|_| Removed::default()).collect();
        let roots = (0..shapes.len()).collect();
        Ok(Self {
            data,
            length,
            profile,
            capacity,
            tokens,
            positions,
            shapes,
            character,
            target,
            above: (0.35 + 0.325 * (length - 6) as f64).clamp(0.35, 1.0),
            length_offset,
            reading,
            signatures,
            scoring,
            reading_ceiling,
            rng,
            nodes,
            roots,
            proposed: 0.0,
            proposal_weights: Vec::new(),
            weight_caches: Vec::new(),
            recent: HashSet::new(),
            older: HashSet::new(),
            last_use: HashMap::new(),
            kept: 0,
            pending: VecDeque::new(),
        })
    }
    fn proposal(&mut self) -> Option<Vec<usize>> {
        if self.proposed >= self.capacity {
            return None;
        }
        self.proposal_weights.clear();
        self.proposal_weights.extend(
            self.shapes
                .iter()
                .enumerate()
                .map(|(i, s)| available(Some(&self.nodes[self.roots[i]]), s.prior, s.count)),
        );
        let route = choose(&self.proposal_weights, &mut self.rng);
        let shape = &mut self.shapes[route];
        let mut current = self.roots[route];
        let (mut left, mut syllables, mut prefix) =
            (self.length, shape.syllables, shape.prior / shape.mass);
        let mut path = vec![current];
        let mut cache_updates = vec![];
        let mut parts = vec![];
        for depth in 0..shape.slots.len() {
            let width = shape.slots[depth].len();
            let terminal = depth + 1 == shape.slots.len();
            let options = shape.options(depth, left, syllables, &self.tokens);
            if depth < 2
                && self.nodes[current].cache == 0
                && !matches!(self.nodes[current].children, Children::None)
            {
                let weights = options
                    .list
                    .iter()
                    .map(|o| match self.nodes[current].child(o.index) {
                        Some(u32::MAX) => 0.0,
                        child => available(
                            child.map(|i| &self.nodes[(i - 1) as usize]),
                            prefix * self.tokens[o.token].weight * o.mass,
                            o.count,
                        ),
                    })
                    .collect::<Vec<_>>()
                    .into_boxed_slice();
                self.weight_caches.push(weights);
                self.nodes[current].cache = self.weight_caches.len() as u32;
            }
            let node = &self.nodes[current];
            let pick = if node.cache != 0 {
                choose(&self.weight_caches[node.cache as usize - 1], &mut self.rng)
            } else if matches!(node.children, Children::None) {
                let threshold = self.rng.next() * options.cumulative.last().unwrap();
                let (mut low, mut high) = (0, options.cumulative.len() - 1);
                while low < high {
                    let middle = (low + high) >> 1;
                    if options.cumulative[middle] > threshold {
                        high = middle;
                    } else {
                        low = middle + 1;
                    }
                }
                low
            } else {
                self.proposal_weights.clear();
                self.proposal_weights.extend(options.list.iter().map(
                    |o| match node.child(o.index) {
                        Some(u32::MAX) => 0.0,
                        child => available(
                            child.map(|i| &self.nodes[(i - 1) as usize]),
                            prefix * self.tokens[o.token].weight * o.mass,
                            o.count,
                        ),
                    },
                ));
                choose(&self.proposal_weights, &mut self.rng)
            };
            let o = &options.list[pick];
            let token = o.token;
            let index = o.index;
            let child = if let Some(i) = self.nodes[current].child(index) {
                i
            } else {
                let i = if terminal {
                    u32::MAX
                } else {
                    let i = self.nodes.len() as u32 + 1;
                    self.nodes.push(Removed::default());
                    i
                };
                self.nodes[current].link(index, i, width, depth);
                i
            };
            if self.nodes[current].cache != 0 {
                cache_updates.push((
                    self.nodes[current].cache as usize - 1,
                    pick,
                    child,
                    prefix * self.tokens[token].weight * o.mass,
                    o.count,
                ));
            }
            if !terminal {
                current = (child - 1) as usize;
                path.push(current);
            }
            parts.push(token);
            let t = &self.tokens[token];
            left -= t.unit.text.len() as i32;
            syllables -= t.unit.syllables;
            prefix *= t.weight;
        }
        for i in path {
            self.nodes[i].mass += prefix;
            self.nodes[i].count += 1.0;
        }
        for (cache, index, child, mass, count) in cache_updates {
            self.weight_caches[cache][index] = if child == u32::MAX {
                0.0
            } else {
                available(Some(&self.nodes[(child - 1) as usize]), mass, count)
            };
        }
        self.proposed += 1.0;
        Some(parts)
    }
    pub fn judge(&self, word: &str) -> Option<Scored> {
        let mut ids = vec![];
        for (pos, text) in runs(&word.to_lowercase()) {
            ids.push(
                *self.positions[pos]
                    .iter()
                    .find(|i| self.tokens[**i].unit.text == text)?,
            );
        }
        if ids.is_empty() {
            None
        } else {
            Some(self.score(&ids))
        }
    }
    fn score(&self, ids: &[usize]) -> Scored {
        let mut candidate = self.candidate(ids);
        self.finish(&mut candidate);
        candidate.rating
    }
    fn candidate(&self, ids: &[usize]) -> Candidate {
        let parts: Vec<&Token> = ids.iter().map(|i| &self.tokens[*i]).collect();
        let text: String = parts.iter().map(|p| p.unit.text.as_str()).collect();
        let bytes = text.as_bytes();
        if bytes
            .windows(2)
            .any(|p| b"cg".contains(&p[0]) && b"eiy".contains(&p[1]))
            || text.contains("quu")
            || text.contains("quy")
            || bytes.iter().filter(|c| **c == b'y').count() > 1
            || self.data.blocked(&text)
        {
            return Candidate {
                rating: rejected(text),
                base_mood: 0.0,
                prior_effect: 0.0,
                features: vec![],
                exact: true,
                parts: vec![],
                index: 0,
            };
        }
        let t = traits(&parts.iter().map(|p| &p.unit).collect::<Vec<_>>());
        if t.double_after_long || t.max_v >= 3 || t.max_c >= 3 {
            return Candidate {
                rating: rejected(text),
                base_mood: 0.0,
                prior_effect: 0.0,
                features: vec![],
                exact: true,
                parts: vec![],
                index: 0,
            };
        }
        let (mut total, mut weight, mut worst, mut desirability) = (0.0, 0.0, 0.0f64, 0.0);
        let (mut seen_vowel, mut seen_consonant) = (false, false);
        for (i, p) in parts.iter().enumerate() {
            let mut w: f64 = 1.0;
            if p.unit.vowel && !seen_vowel {
                w = 1.4;
                seen_vowel = true;
            } else if !p.unit.vowel && !seen_consonant {
                w = 1.6;
                seen_consonant = true;
            }
            if i == parts.len() - 1 {
                w = w.max(1.3);
            }
            total += w * p.mood;
            weight += w;
            worst = worst.min(p.mood);
            desirability += p.base;
        }
        let rare = rare(&text);
        let mut signature = 0.0;
        for (index, share) in self.signatures.iter().enumerate() {
            let (mut carried, mut opens, mut first) = (0, false, true);
            for p in &parts {
                let n = p.signature[index];
                carried += n;
                if !p.unit.vowel {
                    if first && n != 0 {
                        opens = true;
                    }
                    first = false;
                }
            }
            signature += share
                * if carried != 0 {
                    if opens { 0.0 } else { -0.7 }
                } else {
                    -2.0
                };
        }
        let mut unclear = 0.0;
        for i in 1..parts.len() - 1 {
            if parts[i].unit.text == "y" && (i != 1 || parts[0].unit.vowel) && i != parts.len() - 2
            {
                unclear += 1.5;
            }
        }
        if parts[0].unit.vowel && parts[0].unit.text.len() > 1 {
            unclear += 1.0;
        } else if b"ieu".contains(&bytes[0]) {
            unclear += 0.5;
        }
        if parts.len() > 4
            && text.ends_with("er")
            && bytes.len() > 2
            && !b"aeiou".contains(&bytes[bytes.len() - 3])
        {
            unclear += 0.7;
        }
        let c = &self.character;
        let echo = 0.7 * t.echo_c + 1.0 * t.echo_v + 1.5 * t.redup;
        let manner = if t.manners == 1 {
            -0.9
        } else if t.manners == 3 {
            0.3
        } else {
            0.0
        };
        let last = parts.len() - 1;
        let rime = if last > 0 {
            get(
                &c["endings"],
                &format!("${}{}", parts[last - 1].unit.text, parts[last].unit.text),
            )
        } else {
            0.0
        };
        let mood = total / weight
            + self.scoring[0] * rime
            + self.scoring[1] * worst
            + (self.scoring[2] - 1.0) * echo
            + manner
            + signature
            - unclear
            - 1.6
                * (t.complexity - self.scoring[3] - 0.5 * ((self.length - 6) as f64).max(0.0))
                    .max(0.0)
            - 1.5 * (t.digraphs - 1.0).max(0.0)
            - 0.9 * (rare - 2.0).max(0.0)
            - if t.sibilants >= 3 { 1.2 } else { 0.0 };
        let bits = include_bytes!(concat!(env!("OUT_DIR"), "/bits.bin"));
        let indexes = trigram(&text);
        let (mut sum_bits, mut worst_bits) = (0.0, 0.0f64);
        for i in indexes {
            let bit = bits[i] as f64;
            sum_bits += bit;
            worst_bits = worst_bits.max(bit);
        }
        let g = &self.data.global;
        desirability += (if parts[0].unit.vowel { g[0] } else { 0.0 })
            + (if parts[last].unit.vowel { g[1] } else { 0.0 })
            + g[2] * t.complexity
            + g[3] * t.echo_c
            + g[4] * t.echo_v
            + g[5] * t.redup
            + (if t.manners != 0 {
                g[5 + t.manners]
            } else {
                0.0
            })
            + g[9] * t.inward
            + g[10] * rare
            + g[11] * t.uh
            + g[12] * (sum_bits / 16.0 / (text.len() + 1) as f64 - 4.0)
            + (g[13] * (worst_bits / 16.0 - 7.0)) / 3.0;
        let familiarity = 1.0 - 0.25 * self.target[2].max(0.0);
        let mut features = Vec::with_capacity(16);
        if parts[0].unit.vowel {
            features.push((0, 1.0));
        }
        if parts[last].unit.vowel {
            features.push((1, 1.0));
        }
        features.extend([
            (2, t.complexity),
            (3, t.echo_c),
            (4, t.echo_v),
            (5, t.redup),
        ]);
        if t.manners != 0 {
            features.push((5 + t.manners, 1.0));
        }
        features.extend([
            (9, rare),
            (10, t.uh),
            (11, t.syllables - 2.5),
            (12, t.digraphs),
            (13, sum_bits / 16.0 / (text.len() + 1) as f64 - 4.0),
            (14, text.len() as f64 - 6.0),
            (15, 1.0),
        ]);
        let teacher_count = self.data.teacher.len();
        let mut quality = 0.0;
        for p in &parts {
            quality += p.taught[teacher_count];
        }
        for (key, amount) in &features {
            quality += self.data.features[*key][teacher_count] * amount;
        }
        let quality = self.scoring[5] * quality;
        let prior_effect = self.scoring[6]
            * familiarity
            * ((desirability - self.scoring[8]).min(0.0)
                + self.above * (desirability - self.scoring[8]).max(0.0));
        Candidate {
            rating: Scored {
                name: capitalized(text),
                mood: mood + self.reading_ceiling,
                quality,
                taken: 0.0,
                prior: desirability,
                score: mood + self.reading_ceiling + quality + prior_effect,
            },
            base_mood: mood,
            prior_effect,
            features,
            exact: false,
            parts: ids.to_vec(),
            index: 0,
        }
    }
    fn finish(&self, candidate: &mut Candidate) {
        if candidate.exact {
            return;
        }
        let teacher_count = self.data.teacher.len();
        let mut lesson = vec![0.0; teacher_count];
        for id in &candidate.parts {
            for (k, v) in lesson.iter_mut().enumerate() {
                *v += self.tokens[*id].taught[k];
            }
        }
        for (key, amount) in &candidate.features {
            self.data.feature(*key, *amount, &mut lesson);
        }
        let top = lesson[..teacher_count]
            .iter()
            .copied()
            .fold(f64::NEG_INFINITY, f64::max);
        let mut total = 0.0;
        for value in &lesson[..teacher_count] {
            total += exp(value - top);
        }
        let norm = top + log(total);
        let (mut read, mut known) = (0.0, 0.0);
        for (k, share) in &self.reading {
            read += share * (lesson[*k] - norm);
            known += share;
        }
        let reading = if known != 0.0 {
            self.scoring[4] * known * (read / known).min(log(0.85))
        } else {
            0.0
        };
        candidate.rating.mood = candidate.base_mood + reading;
        candidate.rating.score =
            candidate.base_mood + reading + candidate.rating.quality + candidate.prior_effect;
        candidate.rating.taken =
            1.0 / (1.0 + exp(-(candidate.rating.prior + self.scoring[7] + self.length_offset)));
        candidate.exact = true;
    }
    fn round(&mut self) {
        let mut batch = vec![];
        for index in 0..256 {
            let Some(parts) = self.proposal() else { break };
            let mut candidate = self.candidate(&parts);
            candidate.parts = parts;
            candidate.index = index;
            batch.push(candidate);
        }
        // A score ceiling preserves exact ranking while postponing softmax work.
        let mut batch = BinaryHeap::from(batch);
        let mut kept = vec![];
        let mut free = 0.0;
        while let Some(mut item) = batch.pop() {
            if item.rating.score == f64::NEG_INFINITY
                || kept.len() == 16
                || (free >= 1.5 && kept.len() >= 2)
            {
                break;
            }
            if !item.exact {
                self.finish(&mut item);
                batch.push(item);
                continue;
            }
            let parts: Vec<&Unit> = item.parts.iter().map(|i| &self.tokens[*i].unit).collect();
            let keys: Vec<String> = (0..parts.len())
                .map(|hole| {
                    parts
                        .iter()
                        .enumerate()
                        .map(|(i, p)| if i == hole { "*" } else { p.text.as_str() })
                        .collect::<Vec<_>>()
                        .join(" ")
                })
                .collect();
            let groups: Vec<&str> = parts
                .iter()
                .filter(|p| !p.vowel && p.text.len() > 1)
                .map(|p| p.text.as_str())
                .collect();
            if keys
                .iter()
                .any(|k| self.recent.contains(k) || self.older.contains(k))
                || groups
                    .iter()
                    .any(|g| self.last_use.get(*g).is_some_and(|n| self.kept - *n < 12))
            {
                continue;
            }
            for key in keys {
                self.recent.insert(key);
            }
            for g in groups {
                self.last_use.insert(g.to_owned(), self.kept);
            }
            self.kept += 1;
            free += 1.0 - item.rating.taken;
            kept.push(item);
        }
        if self.recent.len() > 8192 {
            self.older = std::mem::take(&mut self.recent);
        }
        kept.sort_by_key(|i| i.index);
        self.pending.extend(kept.into_iter().map(|i| i.rating.name));
    }
    pub fn next(&mut self, count: usize) -> (Vec<String>, bool) {
        let mut names = vec![];
        let mut rounds = 0;
        while names.len() < count {
            if let Some(name) = self.pending.pop_front() {
                names.push(name);
            } else if self.proposed >= self.capacity || rounds >= 16 {
                break;
            } else {
                self.round();
                rounds += 1;
            }
        }
        let done = self.pending.is_empty() && self.proposed >= self.capacity;
        (names, done)
    }
    pub fn probability(&self, parts: &[String]) -> Result<f64, String> {
        if parts.iter().map(String::len).sum::<usize>() != self.length as usize {
            return Err("reading does not match the supplied structure".into());
        }
        for shape in &self.shapes {
            if shape.slots.len() != parts.len() {
                continue;
            }
            let mut result = -log(shape.mass);
            let (mut syllables, mut fits) = (0, true);
            for (i, part) in parts.iter().enumerate() {
                if let Some(token) = shape.slots[i]
                    .iter()
                    .map(|i| &self.tokens[*i])
                    .find(|t| t.unit.text == *part)
                {
                    result += log(token.weight);
                    syllables += token.unit.syllables;
                } else {
                    fits = false;
                    break;
                }
            }
            if fits && syllables == shape.syllables {
                return Ok(result);
            }
        }
        Err("reading does not fit the supplied structure".into())
    }
    pub fn shapes(&self) -> Value {
        let tokens: Vec<Value> = self.tokens.iter().map(|t| json!({"text":t.unit.text,"sounds":t.unit.sounds,"syllables":t.unit.syllables,"vowel":t.unit.vowel,"tags":t.unit.tags,"weight":t.weight,"base":t.base,"mood":t.mood})).collect();
        json!({"tokens":tokens,"shapes":self.shapes.iter().map(|s|json!({"slots":s.slots,"syllables":s.syllables,"count":s.count,"mass":s.mass,"prior":s.prior})).collect::<Vec<_>>()})
    }
}

fn capitalized(mut text: String) -> String {
    text[..1].make_ascii_uppercase();
    text
}
fn rejected(text: String) -> Scored {
    Scored {
        name: capitalized(text),
        score: f64::NEG_INFINITY,
        mood: 0.0,
        prior: 0.0,
        quality: 0.0,
        taken: 1.0,
    }
}
