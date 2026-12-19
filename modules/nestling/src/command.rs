//! The cover picture for the Nestling app: a static scene/1 of four habitat panels with a bird on each.
//! The game itself is the web page; this wasm only answers the launch message.

use serde_json::{json, Value};

const W: f64 = 320.0;
const H: f64 = 180.0;
const PANEL: f64 = 80.0;

pub fn apply(command: &str, _input: &str) -> Result<String, String> {
    match command {
        "cover" => Ok(cover()),
        other => Err(format!("unknown command: {other}")),
    }
}

fn path(d: &str, fill: &str) -> Value {
    json!({ "op": "path", "d": d, "fill": fill })
}

fn rect(x: f64, y: f64, w: f64, h: f64, fill: &str) -> Value {
    json!({ "op": "rect", "x": x, "y": y, "w": w, "h": h, "fill": fill })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": "center" })
}

fn panel(ops: &mut Vec<Value>, i: usize, sky: &str, ground: &str, body: &str) {
    let x = PANEL * i as f64;
    ops.push(rect(x, 0.0, PANEL, 126.0, sky));
    ops.push(rect(x, 100.0, PANEL, 26.0, ground));
    let cx = x + PANEL / 2.0;
    ops.push(json!({ "op": "circle", "cx": cx, "cy": 84.0, "r": 15.0, "fill": body }));
    ops.push(json!({ "op": "circle", "cx": cx + 13.0, "cy": 74.0, "r": 8.0, "fill": body }));
    ops.push(path(&format!("M {} 72 L {} 76 L {} 79 Z", cx + 20.0, cx + 29.0, cx + 20.0), "#e8a33d"));
    ops.push(json!({ "op": "circle", "cx": cx + 15.0, "cy": 72.0, "r": 1.6, "fill": "#1b1f2a" }));
    ops.push(path(&format!("M {} 84 L {} 92 L {} 96 L {} 88 Z", cx - 12.0, cx - 30.0, cx - 28.0, cx - 8.0), body));
}

fn backdrop(ops: &mut Vec<Value>) {
    ops.push(rect(0.0, 0.0, W, H, "#1c2a2a"));
    panel(ops, 0, "#a9cf9a", "#3f7a49", "#d4683a");
    panel(ops, 1, "#9ec9d3", "#3b7f95", "#2e9fb0");
    panel(ops, 2, "#d3d5a0", "#8f9a3f", "#a58a5c");
    panel(ops, 3, "#b3bccf", "#5e6a86", "#2b2f3a");
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(161.0, 159.0, "NESTLING", 18.0, "#10201f"));
    ops.push(text(160.0, 157.0, "NESTLING", 18.0, "#f3efe0"));
    ops.push(text(160.0, 174.0, "Welcome the birds. Chain their talents.", 8.0, "#bcd0c8"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    backdrop(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#1c2a2a",
        "ops": ops,
        "status": "Press Play to join the table",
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
        assert_eq!(s["status"], "Press Play to join the table");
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
    fn everything_stays_on_the_card() {
        for op in scene()["ops"].as_array().unwrap() {
            for key in ["x", "cx"] {
                if let Some(v) = op[key].as_f64() {
                    assert!((0.0..=W).contains(&v), "{key} {v}");
                }
            }
            for key in ["y", "cy"] {
                if let Some(v) = op[key].as_f64() {
                    assert!((0.0..=H).contains(&v), "{key} {v}");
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
