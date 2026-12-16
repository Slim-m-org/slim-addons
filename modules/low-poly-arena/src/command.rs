//! The cover picture for the Low Poly Arena app: a static scene/1 drawn in the
//! game's own flat-shaded style, so the chat message looks like the game.
//! The game itself is the web page; this wasm only answers the launch message.

use serde_json::{json, Value};

const W: f64 = 320.0;
const H: f64 = 180.0;

pub fn apply(command: &str, _input: &str) -> Result<String, String> {
    match command {
        "cover" => Ok(cover()),
        other => Err(format!("unknown command: {other}")),
    }
}

fn poly<T: Copy + Into<f64>>(points: &[(T, T)], fill: &str) -> Value {
    let mut d = String::new();
    for (i, (x, y)) in points.iter().enumerate() {
        d.push_str(if i == 0 { "M " } else { "L " });
        let (x, y): (f64, f64) = ((*x).into(), (*y).into());
        d.push_str(&format!("{x:.1} {y:.1} "));
    }
    d.push('Z');
    json!({ "op": "path", "d": d, "fill": fill })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str, align: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": align })
}

/// A box seen from the front-left: front face, side face and top face.
fn crate_box(ops: &mut Vec<Value>, x: f64, y: f64, w: f64, d: f64, h: f64, shades: [&str; 3]) {
    let (dx, dy) = (d * 0.7, d * 0.45);
    let [top, front, side] = shades;
    ops.push(poly(&[(x, y), (x + w, y), (x + w, y - h), (x, y - h)], front));
    ops.push(poly(&[(x + w, y), (x + w + dx, y - dy), (x + w + dx, y - h - dy), (x + w, y - h)], side));
    ops.push(poly(&[(x, y - h), (x + w, y - h), (x + w + dx, y - h - dy), (x + dx, y - h - dy)], top));
}

fn sky_and_land(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": 120, "grad": { "from": "#1f2f5c", "to": "#f0956b", "dir": "v" } }));
    ops.push(json!({ "op": "circle", "cx": 236, "cy": 74, "r": 20, "fill": "#ffd98a" }));
    ops.push(poly(&[(0, 104), (46, 62), (84, 90), (130, 50), (182, 98), (232, 70), (284, 100), (320, 80), (320, 124), (0, 124)], "#3b3f73"));
    ops.push(poly(&[(0, 112), (62, 84), (118, 108), (176, 82), (240, 110), (320, 92), (320, 130), (0, 130)], "#2a2d57"));
    ops.push(poly(&[(0, 180), (0, 118), (320, 118), (320, 180)], "#46634f"));
    ops.push(poly(&[(0, 180), (70, 118), (130, 118), (60, 180)], "#527058"));
    ops.push(poly(&[(200, 180), (250, 118), (320, 118), (320, 180)], "#527058"));
    ops.push(poly(&[(24, 118), (296, 118), (296, 96), (24, 96)], "#59608f"));
    ops.push(poly(&[(24, 96), (296, 96), (296, 90), (24, 90)], "#7a82b3"));
}

fn arena_props(ops: &mut Vec<Value>) {
    crate_box(ops, 120.0, 134.0, 80.0, 30.0, 26.0, ["#d8dff5", "#8d97c2", "#6c7599"]);
    ops.push(poly(&[(120, 134), (92, 160), (92, 164), (120, 134)], "#6c7599"));
    ops.push(poly(&[(120, 108), (120, 134), (86, 168), (86, 150)], "#a9b2d6"));
    crate_box(ops, 36.0, 166.0, 30.0, 18.0, 22.0, ["#ffa062", "#e8743b", "#b9552a"]);
    crate_box(ops, 252.0, 160.0, 26.0, 16.0, 18.0, ["#ffa062", "#e8743b", "#b9552a"]);
    crate_box(ops, 268.0, 172.0, 22.0, 14.0, 14.0, ["#7fd4c4", "#3fae9d", "#2d8577"]);
}

fn soldier(ops: &mut Vec<Value>) {
    ops.push(poly(&[(166, 110), (172, 110), (172, 86), (166, 86)], "#2a2f4f"));
    ops.push(poly(&[(174, 110), (180, 110), (180, 86), (174, 86)], "#1f233d"));
    ops.push(poly(&[(164, 86), (182, 86), (180, 64), (166, 64)], "#e8473f"));
    ops.push(poly(&[(168, 64), (178, 64), (180, 54), (166, 54)], "#f2c9a0"));
    ops.push(poly(&[(166, 54), (180, 54), (178, 48), (168, 48)], "#2a2f4f"));
    ops.push(poly(&[(176, 68), (212, 64), (212, 68), (178, 74)], "#16182b"));
    ops.push(json!({ "op": "line", "x1": 214, "y1": 66, "x2": 296, "y2": 56, "stroke": "#ffe27a", "sw": 1.6 }));
    ops.push(poly(&[(210, 60), (222, 66), (210, 72), (214, 66)], "#ffe27a"));
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(161.0, 28.0, "LOW POLY ARENA", 19.0, "#14172b", "center"));
    ops.push(text(160.0, 26.0, "LOW POLY ARENA", 19.0, "#ffffff", "center"));
    ops.push(text(160.0, 40.0, "Up to 12 players. Bots fill the empty spots.", 8.0, "#e6ebff", "center"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    sky_and_land(&mut ops);
    arena_props(&mut ops);
    soldier(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#1f2f5c",
        "ops": ops,
        "status": "Press Play to join the arena",
        "live": false,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scene() -> Value {
        serde_json::from_str(&apply("cover", "").unwrap()).unwrap()
    }

    #[test]
    fn the_cover_is_a_scene_with_a_caption() {
        let s = scene();
        assert_eq!(s["$slim"], "scene/1");
        assert_eq!(s["status"], "Press Play to join the arena");
        assert!(s["controls"].is_null());
    }

    #[test]
    fn every_op_is_known_and_every_path_is_short() {
        for op in scene()["ops"].as_array().unwrap() {
            let kind = op["op"].as_str().unwrap();
            assert!(["rect", "circle", "line", "text", "path"].contains(&kind));
            if kind == "path" {
                let d = op["d"].as_str().unwrap();
                assert!(d.split_whitespace().count() < 512);
                assert!(d.ends_with('Z'));
            }
        }
    }

    #[test]
    fn colours_are_literal_hex() {
        for op in scene()["ops"].as_array().unwrap() {
            for key in ["fill", "stroke"] {
                if let Some(c) = op[key].as_str() {
                    assert!(c.starts_with('#') && c.len() == 7, "{c}");
                }
            }
        }
    }

    #[test]
    fn text_has_no_emoji_and_stays_ascii() {
        for op in scene()["ops"].as_array().unwrap() {
            if let Some(s) = op["s"].as_str() {
                assert!(s.is_ascii());
            }
        }
    }

    #[test]
    fn an_unknown_command_is_an_error() {
        assert!(apply("nope", "").is_err());
    }
}
