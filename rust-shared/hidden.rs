//! The host refuses to post text that hides characters; this is its rule (`hidden_chars.rs` in slim-m), so text is refused when saved.
//! Shared by reminder, tabletop and tags through `#[path]`, so a change here needs a new version of all three.

const ZWJ: char = '\u{200D}';
const CGJ: char = '\u{034F}';
const TAG_FLAG_BASE: char = '\u{1F3F4}';
const TAG_END: char = '\u{E007F}';

/// Whether `text` holds a hidden character outside an emoji sequence or a mark run; line breaks and tabs are ordinary text.
pub fn hides_text(text: &str) -> bool {
    text.split(['\n', '\r', '\t']).any(hides_text_outside_emoji)
}

fn is_hidden_char(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{00AD}'
            | '\u{034F}'
            | '\u{061C}'
            | '\u{115F}'..='\u{1160}'
            | '\u{17B4}'..='\u{17B5}'
            | '\u{180E}'
            | '\u{200B}'..='\u{200F}'
            | '\u{2028}'..='\u{2029}'
            | '\u{202A}'..='\u{202E}'
            | '\u{2060}'..='\u{206F}'
            | '\u{2800}'
            | '\u{3164}'
            | '\u{FEFF}'
            | '\u{FFA0}'
            | '\u{FFF0}'..='\u{FFFC}'
            | '\u{1BCA0}'..='\u{1BCA3}'
            | '\u{1D173}'..='\u{1D17A}'
            | '\u{E0000}'..='\u{E00FF}'
            | '\u{E01F0}'..='\u{E0FFF}'
        )
}

fn is_tag_letter(c: char) -> bool {
    matches!(c, '\u{E0020}'..='\u{E007E}')
}

fn is_pictographic(c: char) -> bool {
    matches!(c,
        '\u{00A9}' | '\u{00AE}' | '\u{203C}' | '\u{2049}' | '\u{2122}' | '\u{2139}'
        | '\u{2190}'..='\u{21FF}'
        | '\u{2300}'..='\u{23FF}'
        | '\u{24C2}'
        | '\u{25A0}'..='\u{27BF}'
        | '\u{2900}'..='\u{297F}'
        | '\u{2B00}'..='\u{2BFF}'
        | '\u{3030}' | '\u{303D}' | '\u{3297}' | '\u{3299}'
        | '\u{1F000}'..='\u{1FAFF}')
}

fn hides_text_outside_emoji(text: &str) -> bool {
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    let mut after_drawn = false;
    while i < chars.len() {
        let c = chars[i];
        let continues_a_cluster = c == CGJ && after_drawn;
        after_drawn = continues_a_cluster || !(c.is_whitespace() || is_hidden_char(c));
        if c == ZWJ {
            let after_emoji = i > 0 && (is_pictographic(chars[i - 1]) || chars[i - 1] == '\u{FE0F}');
            let before_emoji = chars.get(i + 1).is_some_and(|n| is_pictographic(*n));
            if !(after_emoji && before_emoji) {
                return true;
            }
        } else if c == TAG_FLAG_BASE {
            let tags = chars[i + 1..].iter().take_while(|t| is_tag_letter(**t)).count();
            let closed = chars.get(i + 1 + tags) == Some(&TAG_END);
            if tags > 0 && closed {
                i += tags + 2;
                continue;
            }
        } else if is_hidden_char(c) && !continues_a_cluster {
            return true;
        }
        i += 1;
    }
    false
}

#[cfg(test)]
mod tests {
    use super::hides_text;

    #[test]
    fn what_the_host_posts_is_accepted() {
        for ok in [
            "plain text",
            "line\none\ttabbed\r\n",
            "\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}",
            "\u{2764}\u{FE0F}\u{200D}\u{1F525}",
            "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}",
            "e\u{034F}\u{034F}\u{0301}",
            "\u{1F468}\u{200D}\u{2122}",
        ] {
            assert!(!hides_text(ok), "{ok:?}");
        }
    }

    #[test]
    fn what_the_host_refuses_is_refused() {
        for bad in [
            "a\u{200B}b",
            "a\u{202E}b",
            "\u{034F}alone",
            "a\u{200D}b",
            "\u{1F468}\u{200D}",
            "\u{1D173}",
            "\u{1BCA0}",
            "\u{E01F0}",
            "\u{1F3F4}\u{E0067}",
            "\u{2060}",
            "x\u{0}y",
        ] {
            assert!(hides_text(bad), "{bad:?}");
        }
    }
}
