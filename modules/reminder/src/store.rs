//! Pending reminders in `kv.store`: one key per reminder, found by listing the keys.
//! An id is the due time then a few characters of the run's entropy, so the
//! ids sort by when each is due and two made in one millisecond differ.

use crate::host::{Host, KvError};

const PREFIX: &str = "r:";
/// Pending reminders a space may hold: 30 at 200 characters stays well inside `kv.store`
/// and under the 32 timers a module may have waiting.
pub const MAX_PENDING: usize = 30;
/// Pending reminders one member may hold, so one member cannot fill the space.
pub const MAX_PER_CALLER: usize = 5;

/// A stored value is this marker, the owner, the channel it was set in and the text, split by `SEP`.
/// A reminder set before owners were kept is the bare text, with no owner and no channel.
const MARK: &str = "v2";
/// The same, with the count of failed posts between the channel and the text; written only once a post has failed.
const MARK_COUNTED: &str = "v3";
const SEP: char = '\u{1f}';

pub struct Reminder {
    pub id: String,
    pub due_ms: i64,
    pub owner: String,
    pub channel: String,
    pub text: String,
    /// Posts of this reminder that failed so far.
    pub failures: u32,
    /// The value as stored, so a later write can swap only if nothing changed it.
    raw: String,
}

fn encode(owner: &str, channel: &str, text: &str, failures: u32) -> String {
    let clean = |s: &str| s.chars().filter(|c| !c.is_control()).collect::<String>();
    if failures == 0 {
        return format!("{MARK}{SEP}{}{SEP}{}{SEP}{text}", clean(owner), clean(channel));
    }
    format!("{MARK_COUNTED}{SEP}{}{SEP}{}{SEP}{failures}{SEP}{text}", clean(owner), clean(channel))
}

fn decode(id: &str, value: String) -> Reminder {
    let due_ms = due_of(id);
    let mut parts = value.splitn(5, SEP);
    let made = |owner: &str, channel: &str, failures: u32, text: &str| Reminder {
        id: id.to_string(),
        due_ms,
        owner: owner.to_string(),
        channel: channel.to_string(),
        text: text.to_string(),
        failures,
        raw: value.clone(),
    };
    match (parts.next(), parts.next(), parts.next(), parts.next(), parts.next()) {
        (Some(MARK_COUNTED), Some(owner), Some(channel), Some(failures), Some(text)) => {
            made(owner, channel, failures.parse().unwrap_or(0), text)
        }
        (Some(MARK), Some(owner), Some(channel), Some(_), _) => {
            let text = value.splitn(4, SEP).nth(3).unwrap_or_default();
            made(owner, channel, 0, text)
        }
        _ => made("", "", 0, &value),
    }
}

fn key(id: &str) -> String {
    format!("{PREFIX}{id}")
}

/// The due time an id carries.
fn due_of(id: &str) -> i64 {
    id.split('-').next().and_then(|d| d.parse().ok()).unwrap_or(0)
}

pub fn load<H: Host>(host: &H, id: &str) -> Result<Option<Reminder>, KvError> {
    Ok(host.get(&key(id))?.map(|value| decode(id, value)))
}

/// Every pending reminder, soonest first. A key deleted between the listing and the read is skipped.
pub fn all<H: Host>(host: &H) -> Result<Vec<Reminder>, KvError> {
    let mut ids: Vec<String> = host.keys()?.iter().filter_map(|k| k.strip_prefix(PREFIX)).map(str::to_string).collect();
    ids.sort();
    let mut found = Vec::new();
    for id in ids {
        if let Some(reminder) = load(host, &id)? {
            found.push(reminder);
        }
    }
    Ok(found)
}

/// Every pending reminder a member set, soonest first.
pub fn of<H: Host>(host: &H, owner: &str) -> Result<Vec<Reminder>, KvError> {
    Ok(all(host)?.into_iter().filter(|r| r.owner == owner).collect())
}

pub struct New<'a> {
    pub due_ms: i64,
    pub salt: &'a str,
    pub owner: &'a str,
    pub channel: &'a str,
    pub text: &'a str,
}

pub enum Added {
    Id(String),
    OwnerFull,
    SpaceFull,
}

/// Refuses when the member or the space already holds its limit of reminders.
/// Each reminder is its own key, so two runs adding at once cannot overwrite each other.
pub fn add<H: Host>(host: &H, new: &New) -> Result<Added, KvError> {
    let live = all(host)?;
    if live.iter().filter(|r| r.owner == new.owner).count() >= MAX_PER_CALLER {
        return Ok(Added::OwnerFull);
    }
    if live.len() >= MAX_PENDING {
        return Ok(Added::SpaceFull);
    }
    let (due_ms, text) = (new.due_ms, encode(new.owner, new.channel, new.text, 0));
    let salt = new.salt;
    let salt: String = salt.chars().filter(char::is_ascii_alphanumeric).take(6).collect();
    let id = format!("{due_ms:013}-{salt}");
    host.set(&key(&id), &text)?;
    Ok(Added::Id(id))
}

/// Deletes what each of `gone` stored.
pub fn remove<H: Host>(host: &H, gone: &[String]) -> Result<(), KvError> {
    gone.iter().try_for_each(|id| host.delete(&key(id)))
}

/// Records one more failed post of `reminder`, unless it was cancelled or changed since it was read.
pub fn note_failure<H: Host>(host: &H, reminder: &Reminder) -> Result<(), KvError> {
    let value = encode(&reminder.owner, &reminder.channel, &reminder.text, reminder.failures + 1);
    host.cas(&key(&reminder.id), &reminder.raw, &value).map(|_| ())
}
