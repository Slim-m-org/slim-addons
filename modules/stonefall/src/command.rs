//! The cover picture for the Stonefall app: a static scene/1 of a quarry with falling stones,
//! so the chat message looks like the game. The game itself is the web page;
//! this wasm only answers the launch message.

use serde_json::{json, Value};

const W: f64 = 320.0;
const H: f64 = 180.0;
const CELL: f64 = 14.0;

pub fn apply(command: &str, _input: &str) -> Result<String, String> {
    match command {
        "cover" => Ok(cover()),
        other => Err(format!("unknown command: {other}")),
    }
}

fn rect(x: f64, y: f64, w: f64, h: f64, fill: &str) -> Value {
    json!({ "op": "rect", "x": x, "y": y, "w": w, "h": h, "fill": fill })
}

fn text(x: f64, y: f64, s: &str, size: f64, fill: &str) -> Value {
    json!({ "op": "text", "x": x, "y": y, "s": s, "size": size, "fill": fill, "align": "left" })
}

/// One stone: a dark base, a lit face and a small highlight.
fn stone(ops: &mut Vec<Value>, col: f64, row: f64, face: &str, base: &str) {
    let x = 178.0 + col * CELL;
    let y = 160.0 - (row + 1.0) * CELL;
    ops.push(rect(x, y, CELL - 1.0, CELL - 1.0, base));
    ops.push(rect(x, y, CELL - 1.0, CELL - 3.0, face));
    ops.push(rect(x + 2.0, y + 2.0, 4.0, 3.0, "#ffffff"));
}

fn quarry(ops: &mut Vec<Value>) {
    ops.push(json!({ "op": "rect", "x": 0, "y": 0, "w": W, "h": H, "grad": { "from": "#2a2f3a", "to": "#12151c", "dir": "v" } }));
    ops.push(rect(172.0, 10.0, 9.0 * CELL + 12.0, 152.0, "#0d1016"));
    ops.push(rect(176.0, 10.0, 9.0 * CELL + 4.0, 150.0, "#171b24"));
}

fn stones(ops: &mut Vec<Value>) {
    let rows: [(&str, &str, &[f64]); 3] = [
        ("#e8725f", "#963b2e", &[0.0, 1.0, 2.0, 4.0, 5.0, 6.0, 7.0]),
        ("#5fb0e8", "#2a6694", &[0.0, 1.0, 3.0, 4.0, 5.0, 8.0]),
        ("#e8c25f", "#94762a", &[1.0, 2.0, 3.0]),
    ];
    for (r, (face, base, cols)) in rows.iter().enumerate() {
        for c in cols.iter() {
            stone(ops, *c, r as f64, face, base);
        }
    }
    for (c, r) in [(3.0, 0.0), (6.0, 1.0), (7.0, 1.0)] {
        stone(ops, c, r, "#8a909c", "#555b66");
    }
    for (c, r) in [(3.0, 9.0), (4.0, 9.0), (5.0, 9.0), (4.0, 10.0)] {
        stone(ops, c, r, "#8bd36b", "#468a2c");
    }
}

fn title(ops: &mut Vec<Value>) {
    ops.push(text(21.0, 74.0, "STONE", 32.0, "#07090d"));
    ops.push(text(20.0, 72.0, "STONE", 32.0, "#ffffff"));
    ops.push(text(21.0, 106.0, "FALL", 32.0, "#5a2a22"));
    ops.push(text(20.0, 104.0, "FALL", 32.0, "#e8725f"));
    ops.push(text(20.0, 128.0, "Clear rows, bury the others.", 8.0, "#c9d0dc"));
    ops.push(text(20.0, 140.0, "Up to eight at one quarry.", 8.0, "#9aa3b2"));
}

fn cover() -> String {
    let mut ops = Vec::new();
    quarry(&mut ops);
    stones(&mut ops);
    title(&mut ops);
    json!({
        "$slim": "scene/1",
        "width": W,
        "height": H,
        "background": "#12151c",
        "ops": ops,
        "status": "Press Play to join the quarry",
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
        assert_eq!(s["status"], "Press Play to join the quarry");
        assert!(s["controls"].is_null());
        assert_eq!(s["live"], false);
    }

    #[test]
    fn every_op_is_known_and_inside_the_frame() {
        for op in scene()["ops"].as_array().unwrap() {
            let kind = op["op"].as_str().unwrap();
            assert!(["rect", "circle", "line", "text", "path"].contains(&kind), "{kind}");
            if kind == "rect" {
                let (x, y) = (op["x"].as_f64().unwrap(), op["y"].as_f64().unwrap());
                assert!(x >= 0.0 && x + op["w"].as_f64().unwrap() <= W, "{op}");
                assert!(y >= 0.0 && y + op["h"].as_f64().unwrap() <= H, "{op}");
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
        assert!(words.contains(&"STONE") && words.contains(&"FALL"));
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
