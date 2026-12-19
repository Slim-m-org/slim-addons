//! An in-memory host for tests that enforces the same `kv.store` limits as slim,
//! so a test can hold a command to the entry, byte and per-run call budgets.

use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;

use crate::host::{Host, KvError, PostError};

const MAX_KEY: usize = 256;
const MAX_VALUE: usize = 4 * 1024;
const MAX_ENTRIES: usize = 256;
const MAX_TOTAL: usize = 64 * 1024;
const MAX_CALLS: u32 = 64;

#[derive(Default)]
pub struct FakeHost {
    pub map: RefCell<BTreeMap<String, String>>,
    pub calls: Cell<u32>,
    pub kv_off: Cell<bool>,
    pub post_mode: RefCell<Option<PostError>>,
    pub posted: RefCell<Vec<String>>,
    /// Posts whose text holds one of these are refused for good, as a text the host will not take is.
    pub refuse_text: RefCell<Vec<String>>,
    /// Fail every `cas`, as a store that went away between a post and its bookkeeping does.
    pub refuse_cas: Cell<bool>,
    posts_this_run: Cell<u32>,
}

/// Posts one run may make.
const MAX_POSTS: u32 = 3;

impl FakeHost {
    fn enter(&self) -> Result<(), KvError> {
        self.calls.set(self.calls.get() + 1);
        if self.kv_off.get() {
            return Err(KvError::NotApproved);
        }
        if self.calls.get() > MAX_CALLS {
            return Err(KvError::Other("kv.store call budget for this run is exhausted".to_string()));
        }
        Ok(())
    }

    /// Starts a new run: the call budget resets, the stored data stays.
    pub fn next_run(&self) {
        self.calls.set(0);
        self.posts_this_run.set(0);
    }

    pub fn total_bytes(&self) -> usize {
        self.map.borrow().iter().map(|(k, v)| k.len() + v.len()).sum()
    }
}

impl Host for FakeHost {
    fn get(&self, key: &str) -> Result<Option<String>, KvError> {
        self.enter()?;
        Ok(self.map.borrow().get(key).cloned())
    }

    fn set(&self, key: &str, value: &str) -> Result<(), KvError> {
        self.enter()?;
        assert!(key.len() <= MAX_KEY, "key of {} bytes", key.len());
        assert!(value.len() <= MAX_VALUE, "value of {} bytes", value.len());
        let mut map = self.map.borrow_mut();
        let before: usize = map.get(key).map_or(0, |v| key.len() + v.len());
        let entries = map.len() + usize::from(!map.contains_key(key));
        let total = map.iter().map(|(k, v)| k.len() + v.len()).sum::<usize>() - before + key.len() + value.len();
        if entries > MAX_ENTRIES || total > MAX_TOTAL {
            return Err(KvError::Full);
        }
        map.insert(key.to_string(), value.to_string());
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), KvError> {
        self.enter()?;
        self.map.borrow_mut().remove(key);
        Ok(())
    }

    fn cas(&self, key: &str, expect: &str, value: &str) -> Result<bool, KvError> {
        self.enter()?;
        if self.refuse_cas.get() {
            return Err(KvError::Other("kv.store is unavailable".to_string()));
        }
        if self.map.borrow().get(key).map(String::as_str) != Some(expect) {
            return Ok(false);
        }
        self.set(key, value).map(|()| true)
    }

    fn keys(&self) -> Result<Vec<String>, KvError> {
        self.enter()?;
        Ok(self.map.borrow().keys().cloned().collect())
    }

    fn post(&self, content: &str) -> Result<(), PostError> {
        self.posts_this_run.set(self.posts_this_run.get() + 1);
        if self.posts_this_run.get() > MAX_POSTS {
            return Err(PostError::Refused("message.post limit for this run".to_string()));
        }
        if self.refuse_text.borrow().iter().any(|bad| content.contains(bad.as_str())) {
            return Err(PostError::Refused("that text is not allowed".to_string()));
        }
        match self.post_mode.borrow_mut().take() {
            Some(error) => Err(error),
            None => {
                self.posted.borrow_mut().push(content.to_string());
                Ok(())
            }
        }
    }
}
