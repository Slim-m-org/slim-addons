//! The cover picture for the Ridgeline Rally app: a static scene/1 drawn in the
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

fn sky_and_mountains(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": 112, "grad": { "from": "#3f7fd0", "to": "#f6dcc2", "dir": "v" } }));
    ops.push(json!({ "op": "circle", "cx": 250, "cy": 70, "r": 17, "fill": "#fff1c9" }));
    ops.push(poly(&[(0, 110), (40, 66), (78, 96), (126, 40), (176, 96), (226, 62), (280, 98), (320, 74), (320, 118), (0, 118)], "#7d8aa3"));
    ops.push(poly(&[(126, 40), (140, 56), (131, 52), (126, 60), (121, 51), (112, 56)], "#f4f7fb"));
    ops.push(poly(&[(0, 120), (60, 92), (120, 112), (190, 90), (250, 112), (320, 96), (320, 128), (0, 128)], "#5d7a5a"));
    ops.push(json!({ "op": "rect", "x": 0, "y": 124, "w": W, "h": 56, "fill": "#8fa760" }));
}

fn road(ops: &mut Vec<Value>) {
    ops.push(poly(&[(120, 118), (200, 118), (330, 180), (-10, 180)], "#3d3f47"));
    ops.push(poly(&[(120, 118), (125, 118), (20, 180), (-10, 180)], "#d8392f"));
    ops.push(poly(&[(195, 118), (200, 118), (330, 180), (300, 180)], "#d8392f"));
    ops.push(poly(&[(158, 118), (162, 118), (168, 180), (152, 180)], "#f2d34a"));
    ops.push(poly(&[(154, 140), (166, 140), (170, 150), (150, 150)], "#e6ebf2"));
    for i in 0..6 {
        let (x, y) = (i as f64, 118.0 + i as f64 * 4.0);
        ops.push(poly(&[(110.0 - x * 6.0, y), (120.0 - x * 6.0, y), (120.0 - x * 7.0, y + 3.0), (108.0 - x * 7.0, y + 3.0)], if i % 2 == 0 { "#f2f2f2" } else { "#d8392f" }));
    }
}

fn kart(ops: &mut Vec<Value>, x: f64, y: f64, s: f64, body: &str, dark: &str) {
    ops.push(poly(&[(x - 14.0 * s, y), (x + 14.0 * s, y), (x + 12.0 * s, y - 8.0 * s), (x - 12.0 * s, y - 8.0 * s)], body));
    ops.push(poly(&[(x - 7.0 * s, y - 8.0 * s), (x + 7.0 * s, y - 8.0 * s), (x + 5.0 * s, y - 15.0 * s), (x - 5.0 * s, y - 15.0 * s)], dark));
    ops.push(json!({ "op": "circle", "cx": x, "cy": y - 19.0 * s, "r": 4.0 * s, "fill": "#f4f4f6" }));
    ops.push(poly(&[(x - 16.0 * s, y + 4.0 * s), (x - 9.0 * s, y + 4.0 * s), (x - 9.0 * s, y - 3.0 * s), (x - 16.0 * s, y - 3.0 * s)], "#1b1d22"));
    ops.push(poly(&[(x + 9.0 * s, y + 4.0 * s), (x + 16.0 * s, y + 4.0 * s), (x + 16.0 * s, y - 3.0 * s), (x + 9.0 * s, y - 3.0 * s)], "#1b1d22"));
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(161.0, 31.0, "RIDGELINE RALLY", 20.0, "#14172b", "center"));
    ops.push(text(160.0, 29.0, "RIDGELINE RALLY", 20.0, "#ffffff", "center"));
    ops.push(text(160.0, 43.0, "Low poly kart racing for two to eight", 8.0, "#fff3e0", "center"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    sky_and_mountains(&mut ops);
    road(&mut ops);
    kart(&mut ops, 138.0, 138.0, 0.7, "#3c8de8", "#2a2e36");
    kart(&mut ops, 190.0, 152.0, 1.0, "#e0443e", "#2a2e36");
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#3f7fd0",
        "ops": ops,
        "status": "Press Play to join the race",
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
        assert_eq!(s["status"], "Press Play to join the race");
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
    fn the_title_names_the_game() {
        let s = scene();
        let titles: Vec<&str> = s["ops"].as_array().unwrap().iter().filter_map(|o| o["s"].as_str()).collect();
        assert!(titles.contains(&"RIDGELINE RALLY"));
    }

    #[test]
    fn an_unknown_command_is_an_error() {
        assert!(apply("nope", "").is_err());
    }
}
