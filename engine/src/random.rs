// MT19937's integer-seeded reference sequence, including arbitrary-size seeds.
pub struct Random {
    mt: [u32; 624],
    index: usize,
}
impl Random {
    pub fn new(seed: &str) -> Result<Self, String> {
        let seed = seed.trim().trim_start_matches(['-', '+']);
        let (digits, radix) =
            if let Some(v) = seed.strip_prefix("0x").or_else(|| seed.strip_prefix("0X")) {
                (v, 16)
            } else if let Some(v) = seed.strip_prefix("0o").or_else(|| seed.strip_prefix("0O")) {
                (v, 8)
            } else if let Some(v) = seed.strip_prefix("0b").or_else(|| seed.strip_prefix("0B")) {
                (v, 2)
            } else {
                (seed, 10)
            };
        let mut key = vec![0u32];
        for ch in digits.chars() {
            let mut carry = ch.to_digit(radix).ok_or("Seed must be an integer")? as u64;
            for n in &mut key {
                let v = *n as u64 * radix as u64 + carry;
                *n = v as u32;
                carry = v >> 32;
            }
            if carry != 0 {
                key.push(carry as u32);
            }
        }
        let mut r = Self {
            mt: [0; 624],
            index: 624,
        };
        r.mt[0] = 19650218;
        for i in 1..624 {
            r.mt[i] = 1812433253u32
                .wrapping_mul(r.mt[i - 1] ^ (r.mt[i - 1] >> 30))
                .wrapping_add(i as u32);
        }
        let (mut i, mut j) = (1usize, 0usize);
        for _ in 0..624.max(key.len()) {
            r.mt[i] = (r.mt[i] ^ (r.mt[i - 1] ^ (r.mt[i - 1] >> 30)).wrapping_mul(1664525))
                .wrapping_add(key[j])
                .wrapping_add(j as u32);
            i += 1;
            if i >= 624 {
                r.mt[0] = r.mt[623];
                i = 1;
            }
            j += 1;
            if j >= key.len() {
                j = 0;
            }
        }
        for _ in 0..623 {
            r.mt[i] = (r.mt[i] ^ (r.mt[i - 1] ^ (r.mt[i - 1] >> 30)).wrapping_mul(1566083941))
                .wrapping_sub(i as u32);
            i += 1;
            if i >= 624 {
                r.mt[0] = r.mt[623];
                i = 1;
            }
        }
        r.mt[0] = 0x80000000;
        Ok(r)
    }
    fn uint32(&mut self) -> u32 {
        if self.index >= 624 {
            for i in 0..624 {
                let y = (self.mt[i] & 0x80000000) | (self.mt[(i + 1) % 624] & 0x7fffffff);
                self.mt[i] =
                    self.mt[(i + 397) % 624] ^ (y >> 1) ^ if y & 1 != 0 { 0x9908b0df } else { 0 };
            }
            self.index = 0;
        }
        let mut y = self.mt[self.index];
        self.index += 1;
        y ^= y >> 11;
        y ^= (y << 7) & 0x9d2c5680;
        y ^= (y << 15) & 0xefc60000;
        y ^= y >> 18;
        y
    }
    pub fn next(&mut self) -> f64 {
        ((self.uint32() >> 5) as f64 * 67108864.0 + (self.uint32() >> 6) as f64)
            / 9007199254740992.0
    }
}
