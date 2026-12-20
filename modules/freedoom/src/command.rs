//! The cover picture for the Freedoom app: a static scene/1 of a dark corridor, so the chat message hints at the game.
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

fn poly(points: &[(f64, f64)], fill: &str) -> Value {
    let mut d = String::new();
    for (i, (x, y)) in points.iter().enumerate() {
        d.push_str(if i == 0 { "M " } else { "L " });
        d.push_str(&format!("{x:.1} {y:.1} "));
    }
    d.push('Z');
    json!({ "op": "path", "d": d, "fill": fill })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": "center" })
}

fn corridor(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": H, "fill": "#1b1512" }));
    ops.push(poly(&[(0.0, 0.0), (112.0, 56.0), (208.0, 56.0), (320.0, 0.0)], "#2b211c"));
    ops.push(poly(&[(0.0, H), (112.0, 124.0), (208.0, 124.0), (320.0, H)], "#3a2d24"));
    ops.push(poly(&[(0.0, 0.0), (112.0, 56.0), (112.0, 124.0), (0.0, H)], "#4a3a2f"));
    ops.push(poly(&[(320.0, 0.0), (208.0, 56.0), (208.0, 124.0), (320.0, H)], "#40322a"));
    ops.push(json!({ "op": "rect", "x": 112, "y": 56, "w": 96, "h": 68, "fill": "#0d0a09" }));
    ops.push(json!({ "op": "rect", "x": 140, "y": 78, "w": 40, "h": 46, "fill": "#7a1f12" }));
    ops.push(json!({ "op": "rect", "x": 146, "y": 84, "w": 28, "h": 40, "fill": "#a82a17" }));
    ops.push(json!({ "op": "circle", "cx": 160, "cy": 68, "r": 4, "fill": "#ffb347" }));
    ops.push(poly(&[(20.0, 60.0), (44.0, 70.0), (44.0, 112.0), (20.0, 120.0)], "#6b5242"));
    ops.push(poly(&[(300.0, 60.0), (276.0, 70.0), (276.0, 112.0), (300.0, 120.0)], "#5e473a"));
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(161.0, 31.0, "FREEDOOM", 22.0, "#2a0d06"));
    ops.push(text(160.0, 29.0, "FREEDOOM", 22.0, "#ff6a3d"));
    ops.push(text(160.0, 43.0, "Runs the Doom engine in this page", 8.0, "#e8d9cf"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    corridor(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#1b1512",
        "ops": ops,
        "status": "Press Play to start",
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
        assert_eq!(s["status"], "Press Play to start");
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
        assert!(titles.contains(&"FREEDOOM"));
    }

    #[test]
    fn an_unknown_command_is_an_error() {
        assert!(apply("nope", "").is_err());
    }
}
