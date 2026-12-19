//! The host refuses to post text that hides characters; these modules refuse it when it is saved instead.

/// Whether `text` holds a character the host refuses to post: one that changes what a reader sees without drawing anything.
/// A joiner between two emoji and a grapheme joiner after a drawn character are fine, as the host allows them.
pub fn hides_text(text: &str) -> bool {
    let chars: Vec<char> = text.chars().collect();
    chars.iter().enumerate().any(|(i, &c)| match c {
        '\n' | '\r' | '\t' => false,
        '\u{200D}' => !(i > 0 && is_pictographic(chars[i - 1]) && chars.get(i + 1).is_some_and(|n| is_pictographic(*n))),
        '\u{034F}' => !(i > 0 && !chars[i - 1].is_whitespace() && !is_hidden(chars[i - 1])),
        c => is_hidden(c),
    })
}

fn is_pictographic(c: char) -> bool {
    matches!(c, '\u{2190}'..='\u{21FF}' | '\u{2300}'..='\u{23FF}' | '\u{25A0}'..='\u{27BF}' | '\u{2900}'..='\u{297F}' | '\u{2B00}'..='\u{2BFF}' | '\u{1F000}'..='\u{1FAFF}' | '\u{FE0F}')
}

fn is_hidden(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{00AD}' | '\u{034F}' | '\u{061C}' | '\u{115F}'..='\u{1160}' | '\u{17B4}'..='\u{17B5}' | '\u{180E}'
            | '\u{200B}'..='\u{200F}' | '\u{2028}'..='\u{2029}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{206F}'
            | '\u{2800}' | '\u{3164}' | '\u{FEFF}' | '\u{FFA0}' | '\u{FFF0}'..='\u{FFFC}' | '\u{E0000}'..='\u{E00FF}')
}
