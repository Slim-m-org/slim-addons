//! The cover picture for the Inkwell app: a static scene/1 of a paper sheet, an ink drop and a pencil line.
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

fn path(d: &str, fill: &str) -> Value {
    json!({ "op": "path", "d": d, "fill": fill })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": "center" })
}

fn line(x1: f64, y1: f64, x2: f64, y2: f64, stroke: &str, sw: f64) -> Value {
    json!({ "op": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "stroke": stroke, "sw": sw })
}

fn backdrop(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": H, "grad": { "from": "#1a1f3d", "to": "#0f1226", "dir": "v" } }));
    ops.push(path("M 28 150 L 62 40 L 152 28 L 150 150 Z", "#f6efdc"));
    ops.push(path("M 28 150 L 62 40 L 66 44 L 34 152 Z", "#d9cfb4"));
}

fn sketch(ops: &mut Vec<Value>) {
    let ink = "#26305c";
    ops.push(line(78.0, 112.0, 98.0, 74.0, ink, 3.0));
    ops.push(line(98.0, 74.0, 118.0, 112.0, ink, 3.0));
    ops.push(line(84.0, 100.0, 112.0, 100.0, ink, 3.0));
    ops.push(json!({ "op": "circle", "cx": 126.0, "cy": 58.0, "r": 9.0, "fill": "#f5b942" }));
    ops.push(line(76.0, 128.0, 134.0, 126.0, "#ff6b6b", 3.0));
}

fn drop_and_pencil(ops: &mut Vec<Value>) {
    ops.push(path("M 222 52 C 244 82 258 98 258 116 C 258 136 242 148 222 148 C 202 148 186 136 186 116 C 186 98 200 82 222 52 Z", "#2c3a7a"));
    ops.push(path("M 222 64 C 238 88 248 100 248 114 C 248 124 242 132 234 136 C 244 118 240 100 222 64 Z", "#5b6fd6"));
    ops.push(path("M 262 40 L 300 78 L 292 86 L 254 48 Z", "#f5b942"));
    ops.push(path("M 254 48 L 262 40 L 258 36 L 250 44 Z", "#ff6b6b"));
    ops.push(path("M 300 78 L 292 86 L 286 100 L 304 90 Z", "#f6efdc"));
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(161.0, 171.0, "INKWELL", 16.0, "#0a0c1c"));
    ops.push(text(160.0, 169.0, "INKWELL", 16.0, "#f6efdc"));
    ops.push(text(160.0, 20.0, "Draw it. Guess it. Mind your ink.", 8.0, "#aeb6e6"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    backdrop(&mut ops);
    sketch(&mut ops);
    drop_and_pencil(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#0f1226",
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
            for key in ["x", "x1", "x2", "cx"] {
                if let Some(v) = op[key].as_f64() {
                    assert!((0.0..=W).contains(&v), "{key} {v}");
                }
            }
            for key in ["y", "y1", "y2", "cy"] {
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
