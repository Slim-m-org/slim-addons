//! The cover picture for the Bumper Bay app: a static scene/1 of boats on a pond,
//! so the chat message looks like the game. The game itself is the web page;
//! this wasm only answers the launch message.

use serde_json::{json, Value};

const W: f64 = 320.0;
const H: f64 = 180.0;

pub fn apply(command: &str, _input: &str) -> Result<String, String> {
    match command {
        "cover" => Ok(cover()),
        other => Err(format!("unknown command: {other}")),
    }
}

fn circle(cx: f64, cy: f64, r: f64, fill: &str) -> Value {
    json!({ "op": "circle", "cx": cx, "cy": cy, "r": r, "fill": fill })
}

fn ring(cx: f64, cy: f64, r: f64, stroke: &str, sw: f64) -> Value {
    json!({ "op": "circle", "cx": cx, "cy": cy, "r": r, "stroke": stroke, "sw": sw })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str, align: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": align })
}

/// One round bumper boat: a shadow, a striped tube, a cream deck and a pilot with a cap.
fn boat(ops: &mut Vec<Value>, x: f64, y: f64, r: f64, tube: &str, dark: &str, pilot: &str) {
    ops.push(circle(x + r * 0.12, y + r * 0.22, r, "#0b2f4d"));
    ops.push(circle(x, y, r, dark));
    ops.push(ring(x, y, r * 0.86, tube, r * 0.26));
    ops.push(circle(x, y, r * 0.62, "#f6f0df"));
    ops.push(circle(x, y, r * 0.36, pilot));
    ops.push(circle(x - r * 0.12, y - r * 0.1, r * 0.1, "#ffffff"));
    ops.push(circle(x + r * 0.12, y - r * 0.1, r * 0.1, "#ffffff"));
    ops.push(circle(x - r * 0.1, y - r * 0.08, r * 0.05, "#1b2236"));
    ops.push(circle(x + r * 0.14, y - r * 0.08, r * 0.05, "#1b2236"));
}

fn pond(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": H, "grad": { "from": "#12365a", "to": "#050d1a", "dir": "v" } }));
    ops.push(circle(224.0, 98.0, 84.0, "#6f5f49"));
    ops.push(circle(224.0, 98.0, 78.0, "#b49d7a"));
    ops.push(circle(224.0, 98.0, 72.0, "#0a2238"));
    ops.push(circle(224.0, 98.0, 56.0, "#1c9cc4"));
    ops.push(circle(214.0, 88.0, 34.0, "#33c4d4"));
    ops.push(ring(224.0, 98.0, 56.0, "#eafaff", 2.4));
    ops.push(ring(224.0, 98.0, 42.0, "#ffffff", 0.8));
}

fn boats(ops: &mut Vec<Value>) {
    boat(ops, 196.0, 92.0, 15.0, "#ff7a6b", "#a63a30", "#ffd0c8");
    boat(ops, 244.0, 80.0, 15.0, "#52b8ff", "#1f6aa3", "#c9eaff");
    boat(ops, 232.0, 126.0, 15.0, "#ffd24a", "#a07a12", "#fff0b8");
    ops.push(json!({ "op": "line", "x1": 150.0, "y1": 96.0, "x2": 178.0, "y2": 93.0, "stroke": "#e8fbff", "sw": 3.0 }));
    ops.push(json!({ "op": "line", "x1": 160.0, "y1": 106.0, "x2": 182.0, "y2": 100.0, "stroke": "#bfeaff", "sw": 2.0 }));
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(21.0, 74.0, "BUMPER", 32.0, "#07223a", "left"));
    ops.push(text(20.0, 72.0, "BUMPER", 32.0, "#ffffff", "left"));
    ops.push(text(21.0, 106.0, "BAY", 32.0, "#5d1d12", "left"));
    ops.push(text(20.0, 104.0, "BAY", 32.0, "#ff7a59", "left"));
    ops.push(text(20.0, 128.0, "Push everyone off the pond.", 8.0, "#cfe3f8", "left"));
    ops.push(text(20.0, 140.0, "The pond keeps shrinking.", 8.0, "#9db6d1", "left"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    pond(&mut ops);
    boats(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#050d1a",
        "ops": ops,
        "status": "Press Play to join the pond",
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
        assert_eq!(s["status"], "Press Play to join the pond");
        assert!(s["controls"].is_null());
        assert_eq!(s["live"], false);
    }

    #[test]
    fn every_op_is_known_and_inside_the_frame() {
        for op in scene()["ops"].as_array().unwrap() {
            let kind = op["op"].as_str().unwrap();
            assert!(["rect", "circle", "line", "text", "path"].contains(&kind), "{kind}");
            if kind == "circle" {
                assert!(op["cx"].as_f64().unwrap() > 0.0 && op["cx"].as_f64().unwrap() < W);
                assert!(op["r"].as_f64().unwrap() > 0.0);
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
        let s = scene();
        let words: Vec<&str> = s["ops"].as_array().unwrap().iter().filter_map(|o| o["s"].as_str()).collect();
        assert!(words.contains(&"BUMPER") && words.contains(&"BAY"));
        assert!(words.iter().all(|w| w.is_ascii()));
        assert!(s["status"].as_str().unwrap().is_ascii());
    }

    #[test]
    fn the_scene_is_small() {
        assert!(apply("cover", "").unwrap().len() < 6000);
    }

    #[test]
    fn an_unknown_command_is_an_error() {
        assert!(apply("nope", "").is_err());
    }
}
