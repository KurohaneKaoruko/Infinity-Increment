//! Only fixed game slots can be read or replaced by the embedded app.
use std::{
    fs::{self, File},
    io::{self, ErrorKind, Read, Write},
    path::PathBuf,
    sync::Mutex,
};

const MAIN: &str = "save.json";
const BACKUP: &str = "save.backup.json";
const MAX_BYTES: usize = 2 * 1024 * 1024;

pub struct SaveStore {
    dir: PathBuf,
    _lock: File,
    writer: Mutex<()>,
}

pub struct Storage(pub Option<SaveStore>);

impl SaveStore {
    pub fn open(dir: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(&dir)?;
        let lock = File::options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(dir.join("game.lock"))?;
        lock.try_lock().map_err(io::Error::from)?;
        Ok(Self {
            dir,
            _lock: lock,
            writer: Mutex::new(()),
        })
    }

    fn read(&self, name: &str) -> io::Result<Option<String>> {
        let file = match File::open(self.dir.join(name)) {
            Ok(f) => f,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(e),
        };
        let mut bytes = Vec::new();
        file.take(MAX_BYTES as u64 + 1).read_to_end(&mut bytes)?;
        // An unreadable payload should not prevent the UI trying the other slot.
        // Empty means damaged, None means the file has never been created.
        Ok(Some(if bytes.len() > MAX_BYTES {
            String::new()
        } else {
            String::from_utf8(bytes).unwrap_or_default()
        }))
    }

    fn replace(&self, name: &str, payload: &str) -> io::Result<()> {
        let tmp = self.dir.join(format!("{name}.tmp"));
        let mut f = File::create(&tmp)?;
        f.write_all(payload.as_bytes())?;
        f.sync_all()?;
        drop(f);
        fs::rename(tmp, self.dir.join(name))
    }

    fn write(&self, payload: &str, backup: Option<&str>) -> io::Result<()> {
        for raw in [Some(payload), backup].into_iter().flatten() {
            if raw.len() > MAX_BYTES || !raw.starts_with('{') || !raw.ends_with('}') {
                return Err(io::Error::new(
                    ErrorKind::InvalidData,
                    "invalid save payload",
                ));
            }
        }
        let _guard = self
            .writer
            .lock()
            .map_err(|_| io::Error::other("save unavailable"))?;
        // The frontend supplies its last *validated* snapshot. Never rotate an
        // arbitrary, possibly damaged file over the known-good backup.
        if let Some(previous) = backup {
            self.replace(BACKUP, previous)?;
        }
        self.replace(MAIN, payload)
    }
}

#[tauri::command]
pub fn read_saves(store: tauri::State<'_, Storage>) -> Result<[Option<String>; 2], String> {
    let disk = store.0.as_ref().ok_or("save directory unavailable")?;
    Ok([
        disk.read(MAIN).map_err(|e| e.to_string())?,
        disk.read(BACKUP).map_err(|e| e.to_string())?,
    ])
}

#[tauri::command]
pub async fn write_save(
    app: tauri::AppHandle,
    payload: String,
    backup: Option<String>,
) -> Result<(), String> {
    use tauri::Manager;
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Storage>();
        let disk = state.0.as_ref().ok_or("save directory unavailable")?;
        disk.write(&payload, backup.as_deref())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn exercise(name: &str, run: impl FnOnce(&SaveStore)) {
        let dir = std::env::temp_dir().join(format!("infinity-{}-{}", std::process::id(), name));
        fs::create_dir(&dir).unwrap();
        let store = SaveStore::open(dir.clone()).unwrap();
        run(&store);
        drop(store);
        drop(SaveStore::open(dir.clone()).unwrap());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn single_instance_releases_on_drop() {
        exercise("lock", |s| {
            assert!(
                matches!(SaveStore::open(s.dir.clone()), Err(e) if e.kind() == ErrorKind::WouldBlock)
            );
        });
    }

    #[test]
    fn saves_and_recovers_without_rotating_corruption() {
        exercise("restore", |s| {
            let a = r#"{"level":1}"#;
            let b = r#"{"level":2}"#;
            assert_eq!(s.read(MAIN).unwrap(), None);
            s.write(a, None).unwrap();
            s.write(b, Some(a)).unwrap();
            assert_eq!(s.read(MAIN).unwrap().as_deref(), Some(b));
            assert_eq!(s.read(BACKUP).unwrap().as_deref(), Some(a));
            fs::write(s.dir.join(MAIN), [0xff]).unwrap();
            assert_eq!(s.read(MAIN).unwrap().as_deref(), Some(""));
            s.write(b, Some(a)).unwrap();
            assert_eq!(s.read(BACKUP).unwrap().as_deref(), Some(a));
            assert!(!s.dir.join("save.json.tmp").exists());
        });
    }

    #[test]
    fn failed_write_keeps_previous_main() {
        exercise("fail", |s| {
            s.write("{}", None).unwrap();
            assert!(s.write(&"x".repeat(MAX_BYTES + 1), None).is_err());
            fs::create_dir(s.dir.join("save.json.tmp")).unwrap();
            assert!(s.write(r#"{"new":1}"#, Some("{}")).is_err());
            assert_eq!(s.read(MAIN).unwrap().as_deref(), Some("{}"));
        });
    }
}
