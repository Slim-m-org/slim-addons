//! The cover picture for the Server Siege app: a static scene/1 of a road and its towers,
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

/// One tower: a round base, a body and a head, so a row of them reads as a defence.
fn tower(ops: &mut Vec<Value>, x: f64, y: f64, body: &str, head: &str) {
    ops.push(circle(x, y + 9.0, 11.0, "#2f4a2a"));
    ops.push(circle(x, y + 7.0, 10.0, "#8ea36c"));
    ops.push(circle(x, y + 1.0, 8.0, body));
    ops.push(circle(x, y - 8.0, 6.0, head));
    ops.push(circle(x - 2.0, y - 9.0, 1.3, "#1b2236"));
    ops.push(circle(x + 2.0, y - 9.0, 1.3, "#1b2236"));
}

fn road(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": H, "grad": { "from": "#5f8a4c", "to": "#3d5f35", "dir": "v" } }));
    ops.push(json!({ "op": "line", "x1": 0.0, "y1": 150.0, "x2": 250.0, "y2": 150.0, "stroke": "#8a6f47", "sw": 22.0 }));
    ops.push(json!({ "op": "line", "x1": 250.0, "y1": 150.0, "x2": 250.0, "y2": 60.0, "stroke": "#8a6f47", "sw": 22.0 }));
    ops.push(json!({ "op": "line", "x1": 0.0, "y1": 150.0, "x2": 250.0, "y2": 150.0, "stroke": "#d9bd8a", "sw": 16.0 }));
    ops.push(json!({ "op": "line", "x1": 250.0, "y1": 150.0, "x2": 250.0, "y2": 60.0, "stroke": "#d9bd8a", "sw": 16.0 }));
    ops.push(json!({ "op": "rect", "x": 238.0, "y": 36.0, "w": 24.0, "h": 24.0, "fill": "#2b3342" }));
    ops.push(json!({ "op": "rect", "x": 242.0, "y": 40.0, "w": 16.0, "h": 5.0, "fill": "#58b4d8" }));
    ops.push(json!({ "op": "rect", "x": 242.0, "y": 49.0, "w": 16.0, "h": 5.0, "fill": "#8fbf6a" }));
}

fn crowd(ops: &mut Vec<Value>) {
    tower(ops, 200.0, 112.0, "#7a4fb0", "#f1c9a0");
    tower(ops, 292.0, 92.0, "#d9a441", "#f1c9a0");
    tower(ops, 150.0, 120.0, "#58b4d8", "#d8b48a");
    for x in [30.0_f64, 62.0, 96.0] {
        ops.push(circle(x, 150.0, 8.0, "#e8e8ee"));
        ops.push(circle(x - 2.5, 148.0, 1.4, "#1b2236"));
        ops.push(circle(x + 2.5, 148.0, 1.4, "#1b2236"));
    }
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(21.0, 54.0, "SERVER", 30.0, "#1d2a18", "left"));
    ops.push(text(20.0, 52.0, "SERVER", 30.0, "#ffffff", "left"));
    ops.push(text(21.0, 84.0, "SIEGE", 30.0, "#12333f", "left"));
    ops.push(text(20.0, 82.0, "SIEGE", 30.0, "#7fd0ee", "left"));
    ops.push(text(20.0, 102.0, "Build towers, hold the line.", 8.0, "#e6f0dc", "left"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    road(&mut ops);
    crowd(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#3d5f35",
        "ops": ops,
        "status": "Press Play to defend the server",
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
        assert_eq!(s["status"], "Press Play to defend the server");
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
        assert!(words.contains(&"SERVER") && words.contains(&"SIEGE"));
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
