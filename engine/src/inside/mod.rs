//! Runs inside the sandbox, before the rice. It starts a private D-Bus and sound server, and answers on
//! them as the battery, network and other services that a real desktop has.
//!
//! All of it follows from one description, [`Hardware`]. The page changes it from outside. A rice changes it
//! too, for example by turning Wi-Fi off, and then the page hears about it.

mod bus;
mod session;
mod sound;
mod system;

use std::{
    env, fs,
    io::{BufRead, BufReader, Write},
    os::unix::{net::UnixStream, process::ExitStatusExt},
    path::Path,
    process::{Command, Stdio, exit},
    sync::{
        Arc, Mutex,
        mpsc::{Receiver, Sender, channel},
    },
    thread,
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const SYSTEM_BUS: &str = "/run/dbus/system_bus_socket";
pub const SESSION_BUS: &str = "/run/user/1000/bus";

/// The names are the ones the web app's preview uses.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct Hardware {
    pub has_battery: bool,
    pub battery: f64,
    pub charging: bool,
    pub has_speakers: bool,
    pub volume: f64,
    pub muted: bool,
    pub has_player: bool,
    pub playing: bool,
    pub title: String,
    pub artist: String,
    pub has_wifi: bool,
    pub wifi: bool,
    pub connected: bool,
    pub wifi_name: String,
    pub signal: f64,
    pub has_bluetooth: bool,
    pub bluetooth: bool,
    pub headphones: bool,
    /// Saver, balanced or performance.
    pub profile: u8,
    pub tray_icons: bool,
    /// How many notifications there are at the start.
    pub notifications: u8,
    /// Raising this sends one more.
    pub sent: u32,
    pub notify_title: String,
    pub notify_body: String,
    pub notify_urgent: bool,
    /// Seconds into the track when `since` was set.
    #[serde(skip)]
    pub position: f64,
    #[serde(skip)]
    pub since: Option<Instant>,
}

impl Default for Hardware {
    fn default() -> Self {
        Self {
            has_battery: true,
            battery: 68.0,
            charging: false,
            has_speakers: true,
            volume: 45.0,
            muted: false,
            has_player: true,
            playing: true,
            title: "Test track".into(),
            artist: "Test artist".into(),
            has_wifi: true,
            wifi: true,
            connected: true,
            wifi_name: "Test network".into(),
            signal: 78.0,
            has_bluetooth: true,
            bluetooth: true,
            headphones: true,
            profile: 1,
            tray_icons: true,
            notifications: 2,
            sent: 0,
            notify_title: "Test message".into(),
            notify_body: "This is what a notification looks like.".into(),
            notify_urgent: false,
            position: 76.0,
            since: Some(Instant::now()),
        }
    }
}

impl Hardware {
    pub const LENGTH: f64 = 200.0;

    /// This with some values replaced. Unknown names and wrong types are refused.
    pub fn with(&self, change: &Value) -> Result<Self, String> {
        let mut all = serde_json::to_value(self).map_err(|e| e.to_string())?;
        for (key, value) in change.as_object().ok_or("not a list of values")? {
            all[key] = value.clone();
        }
        let mut new: Self = serde_json::from_value(all).map_err(|e| e.to_string())?;
        for n in [&mut new.battery, &mut new.volume, &mut new.signal] {
            *n = n.clamp(0.0, 100.0);
        }
        new.profile = new.profile.min(2);
        for text in [&mut new.title, &mut new.artist, &mut new.wifi_name, &mut new.notify_title, &mut new.notify_body] {
            text.truncate(text.floor_char_boundary(500));
        }
        // A network's name is at most 32 bytes, and has to be something.
        new.wifi_name.truncate(new.wifi_name.floor_char_boundary(32));
        if new.wifi_name.is_empty() {
            new.wifi_name = "Test network".into();
        }
        new.seek(self.now());
        Ok(new)
    }

    /// Seconds into the track right now.
    pub fn now(&self) -> f64 {
        self.position + self.since.map_or(0.0, |s| s.elapsed().as_secs_f64())
    }

    pub fn seek(&mut self, to: f64) {
        self.position = to.rem_euclid(Self::LENGTH);
        self.since = self.playing.then(Instant::now);
    }

    pub fn play(&mut self, on: bool) {
        let now = self.now();
        self.playing = on;
        self.seek(now);
    }
}

/// The hardware, and everyone who wants to know when it changes.
#[derive(Default)]
pub struct World {
    hardware: Mutex<Hardware>,
    listeners: Mutex<Vec<Sender<Hardware>>>,
}

impl World {
    pub fn now(&self) -> Hardware {
        self.hardware.lock().unwrap().clone()
    }

    pub fn change(&self, change: impl FnOnce(&mut Hardware)) {
        let mut hardware = self.hardware.lock().unwrap();
        let before = hardware.clone();
        change(&mut hardware);
        if *hardware != before {
            let now = hardware.clone();
            self.listeners.lock().unwrap().retain(|l| l.send(now.clone()).is_ok());
        }
    }

    pub fn listen(&self) -> Receiver<Hardware> {
        let (to, from) = channel();
        self.listeners.lock().unwrap().push(to);
        from
    }
}

/// Everything waiting in a channel but the last is out of date.
pub fn newest(from: &Receiver<Hardware>) -> Option<Hardware> {
    let first = from.recv().ok()?;
    Some(from.try_iter().last().unwrap_or(first))
}

/// Starts the services and then the rice, and ends with it.
pub fn run(entry: &str) -> ! {
    let world = Arc::new(World::default());
    if let Ok(control) = UnixStream::connect("/run/user/1000/control") {
        talk(control, &world);
    }
    for (config, socket) in [("/app/system.conf", SYSTEM_BUS), ("/app/session.conf", SESSION_BUS)] {
        let started = Command::new("dbus-daemon").arg(format!("--config-file={config}")).arg("--nofork").stdin(Stdio::null()).spawn();
        if started.is_err() || !appears(socket) {
            eprintln!("The pretend services could not start, because dbus-daemon did not.");
            exit(1);
        }
    }
    sound::start(&world);
    // The rice looks for these once, as it starts.
    if let Err(error) = system::start(&world).and_then(|()| session::start(&world)) {
        eprintln!("Some pretend services could not start: {error}");
    }
    let status = Command::new("/app/quickshell")
        .args(["--no-color", "-p", entry])
        .env("DBUS_SESSION_BUS_ADDRESS", format!("unix:path={SESSION_BUS}"))
        .stdin(Stdio::null())
        .status();
    match status {
        Ok(status) => exit(status.code().unwrap_or_else(|| 128 + status.signal().unwrap_or(0))),
        Err(error) => {
            eprintln!("Quickshell could not start: {error}");
            exit(1);
        }
    }
}

fn appears(socket: &str) -> bool {
    let end = Instant::now() + Duration::from_secs(5);
    while Instant::now() < end {
        if UnixStream::connect(socket).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(5));
    }
    false
}

/// Changes arrive as lines of JSON, and every new state goes back the same way.
fn talk(control: UnixStream, world: &Arc<World>) {
    let Ok(mut out) = control.try_clone() else { return };
    let mut lines = BufReader::new(control).lines();
    let take = |world: &World, line: &str| {
        if let Ok(change) = serde_json::from_str::<Value>(line) {
            world.change(|h| match h.with(&change) {
                Ok(new) => *h = new,
                Err(problem) => eprintln!("That hardware can't be set: {problem}"),
            });
        }
    };
    // What was asked for on the command line comes first, so the rice never sees anything else.
    if let Some(Ok(line)) = lines.next() {
        take(world, &line);
    }
    let changes = world.listen();
    let first = world.now();
    thread::spawn(move || {
        let mut now = Some(first);
        while let Some(hardware) = now {
            let Ok(text) = serde_json::to_string(&hardware) else { return };
            if writeln!(out, "{text}").is_err() {
                return;
            }
            now = newest(&changes);
        }
    });
    let world = world.clone();
    thread::spawn(move || lines.map_while(Result::ok).for_each(|line| take(&world, &line)));
}

/// Whether this process is the one inside the sandbox.
pub fn wanted() -> Option<String> {
    let mut args = env::args().skip(1);
    (args.next()? == "inside" && Path::new("/app/quickshell").exists() && fs::metadata("/run/dbus").is_ok())
        .then(|| args.next())
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn hardware_is_checked() {
        let h = Hardware::default();
        assert_eq!(h.with(&json!({ "battery": 140 })).unwrap().battery, 100.0);
        assert_eq!(h.with(&json!({ "wifiName": "" })).unwrap().wifi_name, "Test network");
        assert!(h.with(&json!({ "batery": 4 })).is_err());
        assert!(h.with(&json!({ "charging": "yes" })).is_err());
        assert!(h.with(&json!([1])).is_err());
    }

    #[test]
    fn a_track_stops_and_goes_on() {
        let mut h = Hardware::default();
        h.play(false);
        let at = h.now();
        thread::sleep(Duration::from_millis(20));
        assert_eq!(h.now(), at);
        h.seek(Hardware::LENGTH + 5.0);
        assert_eq!(h.now(), 5.0);
    }
}
