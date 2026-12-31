//! Crane Day core: the building sites (how tall, how hard the hook swings, wind, the style of
//! the tower), Sky High (build until you run out of hard hats), scoring, stars, residents and
//! coins, upgrades, the skyline of finished towers, and the player's progress.
//! The swinging and dropping happen on screen; the screens report how a tower went.

mod rng;

use rng::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const STYLES: [&str; 6] = ["brick", "pastel", "glass", "deco", "hotel", "tower"];
const NAMES: [&str; 6] = ["Mill Lane", "Rosemary Court", "Glass Quay", "Harbour Deco", "Grand Hotel", "Sky Spire"];
const TIMES: [&str; 4] = ["morning", "noon", "golden", "dusk"];

/// Upgrades: name, prices for each next level.
const UPGRADES: [(&str, &[u32]); 3] = [
    ("steady", &[120, 260, 450, 700]),
    ("hats", &[300, 750]),
    ("magnet", &[150, 340, 600]),
];

pub fn price(what: &str, have: u32) -> Option<u32> {
    let (_, p) = UPGRADES.iter().find(|(w, _)| *w == what)?;
    p.get(have as usize).copied()
}

#[derive(Serialize, Deserialize, Default, Clone, Copy)]
pub struct Upgrades {
    pub steady: u32,
    pub hats: u32,
    pub magnet: u32,
}

impl Upgrades {
    fn get(&self, w: &str) -> Option<u32> {
        match w {
            "steady" => Some(self.steady),
            "hats" => Some(self.hats),
            "magnet" => Some(self.magnet),
            _ => None,
        }
    }
}

#[derive(Serialize, Clone, Debug)]
pub struct Site {
    /// Site number, or 0 for Sky High.
    pub n: u32,
    pub name: String,
    pub style: String,
    pub time: String,
    /// Floors to build (0 = no limit).
    pub target: u32,
    /// How far the hook swings (radians) and how fast (radians a second).
    pub swing: f64,
    pub speed: f64,
    /// How far the trolley slides along the jib (0 = it stays put).
    pub slide: f64,
    /// How much the tower sways in the wind.
    pub wind: f64,
    /// Hard hats (lives).
    pub hats: u32,
    /// Width of the window for a perfect drop, as a fraction of a floor's width.
    pub perfect: f64,
}

impl Site {
    pub fn make(n: u32, up: &Upgrades) -> Site {
        let mut r = Rng::new(0xC2A4E + n as u64 * 6151);
        let i = ((n - 1) % 6) as usize;
        let round = (n - 1) / 6 + 1;
        let base_speed = (1.5 + 0.06 * n as f64).min(2.6);
        Site {
            n,
            name: if round > 1 { format!("{} {}", NAMES[i], round) } else { NAMES[i].into() },
            style: STYLES[i].into(),
            time: (*r.pick(&TIMES)).into(),
            target: (8 + 2 * n).min(40),
            swing: (0.32 + 0.02 * n as f64).min(0.62),
            speed: base_speed * (1.0 - 0.06 * up.steady as f64),
            slide: if n >= 6 { (0.6 + 0.12 * (n - 6) as f64).min(2.2) } else { 0.0 },
            wind: (0.4 + 0.08 * n as f64).min(1.6),
            hats: 3 + up.hats,
            perfect: 0.08 * (1.0 + 0.2 * up.magnet as f64),
        }
    }

    pub fn sky_high(up: &Upgrades) -> Site {
        Site {
            n: 0,
            name: "Sky High".into(),
            style: "tower".into(),
            time: "golden".into(),
            target: 0,
            swing: 0.36,
            speed: 1.6 * (1.0 - 0.06 * up.steady as f64),
            slide: 0.0,
            wind: 0.6,
            hats: 3 + up.hats,
            perfect: 0.08 * (1.0 + 0.2 * up.magnet as f64),
        }
    }
}

/// Stars: reaching the target is one; no hard hat lost is two; half the drops perfect is three.
pub fn stars_for(floors: u32, target: u32, lost: u32, perfects: u32) -> u8 {
    if floors < target || target == 0 {
        return 0;
    }
    let mut s = 1;
    if lost == 0 {
        s += 1;
    }
    if perfects * 2 >= floors {
        s += 1;
    }
    s
}

/// Residents moving in: ten a floor, more for perfect drops and streaks of them.
pub fn residents(floors: u32, perfects: u32, best_combo: u32) -> u32 {
    floors * 10 + perfects * 5 + best_combo.saturating_sub(2) * 8
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Built {
    pub style: String,
    pub floors: u32,
}

#[derive(Serialize, Deserialize, Default, Clone)]
pub struct Save {
    pub version: u32,
    pub level: u32,
    pub stars: Vec<u8>,
    pub coins: u32,
    pub up: Upgrades,
    pub residents: u64,
    pub floors: u64,
    pub skyline: Vec<Built>,
    pub sky_best: u32,
    pub last_coins: u32,
    pub doubled: bool,
}

pub struct Game {
    pub save: Save,
    dirty: bool,
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        save.version = 1;
        if save.level == 0 {
            save.level = 1;
        }
        Game { save, dirty: false }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    fn site(&self, args: &Value) -> Result<Site, String> {
        if args["sky"].as_bool() == Some(true) {
            return Ok(Site::sky_high(&self.save.up));
        }
        let n = args["n"].as_u64().ok_or("Which site?")? as u32;
        if n == 0 || n > self.save.level {
            return Err("That site isn't open yet".into());
        }
        Ok(Site::make(n, &self.save.up))
    }

    fn state(&self) -> Value {
        let s = &self.save;
        let ups: Vec<Value> = UPGRADES
            .iter()
            .map(|(w, p)| {
                let have = s.up.get(w).unwrap_or(0);
                json!({"what": w, "have": have, "max": p.len(), "price": price(w, have)})
            })
            .collect();
        json!({
            "level": s.level,
            "stars": s.stars.iter().map(|&x| x as u32).sum::<u32>(),
            "starsByLevel": s.stars,
            "coins": s.coins,
            "upgrades": ups,
            "residents": s.residents,
            "floors": s.floors,
            "skyline": s.skyline,
            "skyBest": s.sky_best,
            "canDouble": s.last_coins > 0 && !s.doubled,
        })
    }

    pub fn dispatch(&mut self, cmd: &str, args: &Value) -> Result<Value, String> {
        match cmd {
            "state" => Ok(self.state()),
            "site" => Ok(serde_json::to_value(self.site(args)?).unwrap()),
            "finish" => {
                let site = self.site(args)?;
                let floors = args["floors"].as_u64().ok_or("How many floors?")? as u32;
                let perfects = (args["perfects"].as_u64().unwrap_or(0) as u32).min(floors);
                let lost = args["lost"].as_u64().unwrap_or(0) as u32;
                let combo = (args["combo"].as_u64().unwrap_or(0) as u32).min(perfects);
                if site.target > 0 && floors > site.target {
                    return Err("Taller than the plans".into());
                }
                if lost > site.hats + 1 {
                    return Err("More hard hats lost than there were".into());
                }
                let stars = stars_for(floors, site.target, lost, perfects);
                let people = residents(floors, perfects, combo);
                let mut coins = people / 3 + 20 * stars as u32;
                let s = &mut self.save;
                let mut best = false;
                let mut record = false;
                if site.n == 0 {
                    record = floors > s.sky_best;
                    s.sky_best = s.sky_best.max(floors);
                    coins = people / 3;
                } else {
                    let i = (site.n - 1) as usize;
                    if s.stars.len() <= i {
                        s.stars.resize(i + 1, 0);
                    }
                    best = stars > s.stars[i];
                    s.stars[i] = s.stars[i].max(stars);
                    if stars >= 1 {
                        // the finished tower joins the skyline (one per site)
                        if s.skyline.len() < site.n as usize {
                            s.skyline.push(Built { style: site.style.clone(), floors });
                        }
                        if site.n == s.level {
                            s.level += 1;
                        }
                    }
                }
                s.coins += coins;
                s.last_coins = coins;
                s.doubled = false;
                s.residents += people as u64;
                s.floors += floors as u64;
                self.dirty = true;
                Ok(json!({
                    "floors": floors, "target": site.target, "stars": stars, "best": best, "record": record,
                    "passed": stars >= 1, "residents": people, "coins": coins, "next": site.n + 1,
                    "skyBest": self.save.sky_best, "state": self.state(),
                }))
            }
            "double" => {
                let s = &mut self.save;
                if s.last_coins == 0 || s.doubled {
                    return Err("Nothing to double".into());
                }
                s.coins += s.last_coins;
                s.doubled = true;
                self.dirty = true;
                Ok(self.state())
            }
            "upgrade" => {
                let what = args["what"].as_str().unwrap_or("");
                let have = self.save.up.get(what).ok_or("No such upgrade")?;
                let p = price(what, have).ok_or("Already at the top")?;
                if self.save.coins < p {
                    return Err("Not enough coins yet".into());
                }
                self.save.coins -= p;
                match what {
                    "steady" => self.save.up.steady += 1,
                    "hats" => self.save.up.hats += 1,
                    _ => self.save.up.magnet += 1,
                }
                self.dirty = true;
                Ok(self.state())
            }
            "reset" => {
                *self = Game::load(None);
                self.dirty = true;
                Ok(self.state())
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(g: &mut Game, cmd: &str, a: Value) -> Value {
        g.dispatch(cmd, &a).unwrap()
    }

    #[test]
    fn sites_grow_and_get_harder() {
        let up = Upgrades::default();
        let a = Site::make(1, &up);
        let b = Site::make(14, &up);
        assert_eq!(a.target, 10);
        assert_eq!(b.target, 36);
        assert!(b.swing > a.swing && b.speed > a.speed && b.wind > a.wind);
        assert_eq!(a.slide, 0.0);
        assert!(b.slide > 0.0);
        assert_eq!(Site::make(7, &up).name, "Mill Lane 2");
        assert_eq!(Site::make(40, &up).target, 40);
        // upgrades soften the swing, add hats and widen the perfect window
        let up2 = Upgrades { steady: 2, hats: 1, magnet: 3 };
        let c = Site::make(5, &up2);
        assert!(c.speed < Site::make(5, &up).speed);
        assert_eq!(c.hats, 4);
        assert!((c.perfect - 0.128).abs() < 1e-9);
    }

    #[test]
    fn stars_and_residents() {
        assert_eq!(stars_for(9, 10, 0, 9), 0);
        assert_eq!(stars_for(10, 10, 2, 0), 1);
        assert_eq!(stars_for(10, 10, 0, 4), 2);
        assert_eq!(stars_for(10, 10, 0, 5), 3);
        assert_eq!(stars_for(10, 10, 1, 7), 2);
        assert_eq!(residents(10, 4, 4), 100 + 20 + 16);
    }

    #[test]
    fn finishing_sites_builds_the_skyline() {
        let mut g = Game::load(None);
        assert!(g.dispatch("site", &json!({"n": 2})).is_err());
        let r = run(&mut g, "finish", json!({"n": 1, "floors": 10, "perfects": 6, "lost": 0, "combo": 4}));
        assert_eq!(r["stars"], 3);
        assert_eq!(g.save.level, 2);
        assert_eq!(g.save.skyline.len(), 1);
        assert_eq!(g.save.skyline[0].style, "brick");
        // replaying a finished site doesn't add a second tower
        run(&mut g, "finish", json!({"n": 1, "floors": 10, "perfects": 0, "lost": 1}));
        assert_eq!(g.save.skyline.len(), 1);
        // a collapsed attempt pays a little and opens nothing
        let r = run(&mut g, "finish", json!({"n": 2, "floors": 5, "perfects": 1, "lost": 3}));
        assert_eq!(r["passed"], false);
        assert_eq!(g.save.level, 2);
        assert!(r["coins"].as_u64().unwrap() > 0);
        assert!(g.dispatch("finish", &json!({"n": 2, "floors": 99})).is_err());
        assert!(g.dispatch("finish", &json!({"n": 2, "floors": 3, "lost": 9})).is_err());
    }

    #[test]
    fn sky_high_keeps_a_record() {
        let mut g = Game::load(None);
        let r = run(&mut g, "finish", json!({"sky": true, "floors": 23, "perfects": 10, "lost": 3}));
        assert_eq!(r["record"], true);
        assert_eq!(r["stars"], 0);
        let r = run(&mut g, "finish", json!({"sky": true, "floors": 12, "lost": 3}));
        assert_eq!(r["record"], false);
        assert_eq!(g.save.sky_best, 23);
        assert_eq!(g.save.level, 1);
    }

    #[test]
    fn coins_upgrades_double_and_save() {
        let mut g = Game::load(None);
        run(&mut g, "finish", json!({"n": 1, "floors": 10, "perfects": 5, "lost": 0, "combo": 3}));
        let c = g.save.coins;
        run(&mut g, "double", json!({}));
        assert_eq!(g.save.coins, 2 * c);
        assert!(g.dispatch("double", &json!({})).is_err());
        g.save.coins = 2000;
        run(&mut g, "upgrade", json!({"what": "hats"}));
        run(&mut g, "upgrade", json!({"what": "hats"}));
        assert!(g.dispatch("upgrade", &json!({"what": "hats"})).is_err());
        assert_eq!(g.save.coins, 950);
        let g2 = Game::load(Some(&g.to_json()));
        assert_eq!(g2.save.up.hats, 2);
        assert_eq!(g2.save.skyline.len(), 1);
        run(&mut g, "reset", json!({}));
        assert_eq!(g.save.level, 1);
        assert!(g.save.skyline.is_empty());
    }
}
