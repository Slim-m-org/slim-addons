//! Dispatches a hashkit command (`sha256`, `base64`, `hex`) to its transform.
//! Each transform encodes the input string; none of them can fail on their
//! own input, so the only error case is an unrecognized command name.

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use sha2::{Digest, Sha256};

/// The most characters slim lets one message hold; a longer reply is refused whole.
const MAX_MESSAGE_CHARS: usize = 4000;

pub fn apply(command: &str, input: &str) -> Result<String, String> {
    let out = match command {
        "sha256" => sha256_hex(input),
        "base64" => STANDARD.encode(input.as_bytes()),
        "hex" => to_hex(input.as_bytes()),
        other => return Err(format!("unknown command: {other}")),
    };
    if out.len() > MAX_MESSAGE_CHARS {
        return Err(format!("the {command} of that is {} characters, and a message holds {MAX_MESSAGE_CHARS}; use shorter input", out.len()));
    }
    Ok(out)
}

fn sha256_hex(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    to_hex(&digest)
}

fn to_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::apply;

    #[test]
    fn sha256_of_abc_is_the_published_digest() {
        assert_eq!(
            apply("sha256", "abc").unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn an_encoding_too_long_for_one_message_is_refused_with_the_reason() {
        let long = "a".repeat(2100);
        let hex = apply("hex", &long).unwrap_err();
        assert!(hex.contains("4200 characters") && hex.contains("4000"), "{hex}");
        assert!(apply("base64", &"a".repeat(3100)).is_err());
        assert_eq!(apply("hex", &"a".repeat(2000)).unwrap().len(), 4000);
        assert_eq!(apply("sha256", &long).unwrap().len(), 64);
    }

    #[test]
    fn sha256_of_nothing_is_the_empty_digest() {
        assert_eq!(
            apply("sha256", "").unwrap(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }

    #[test]
    fn base64_pads_and_encodes_utf8_bytes() {
        assert_eq!(apply("base64", "hi").unwrap(), "aGk=");
        assert_eq!(apply("base64", "\u{e9}").unwrap(), "w6k=");
    }

    #[test]
    fn hex_is_lowercase_two_digits_per_byte() {
        assert_eq!(apply("hex", "hi").unwrap(), "6869");
        assert_eq!(apply("hex", "\n\u{7f}").unwrap(), "0a7f");
    }

    #[test]
    fn an_unknown_command_is_an_error() {
        assert_eq!(apply("md5", "x").unwrap_err(), "unknown command: md5");
    }
}
