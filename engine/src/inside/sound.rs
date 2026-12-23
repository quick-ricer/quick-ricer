//! A PipeWire of its own, with speakers and a microphone that lead nowhere.

use std::{
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

use serde_json::{Deserializer, Value};

use super::{Hardware, World, newest};

/// What the speakers are set to, as far as we know: whether they are there, percent, muted. And until when
/// news is only the echo of what was just set, which would pull a moving slider back.
type Known = Arc<Mutex<((bool, i32, bool), Instant)>>;
const ECHO: Duration = Duration::from_millis(300);

pub fn start(world: &Arc<World>) {
    let quiet = |c: &mut Command| c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
    if quiet(Command::new("pipewire").args(["-c", "/app/pipewire.conf"])).is_err() {
        eprintln!("There is no pretend sound, because PipeWire is not installed.");
        return;
    }
    let end = Instant::now() + Duration::from_secs(3);
    let first = world.now();
    // Until the first answer there is nobody to talk to yet.
    while !tell(&first) {
        if Instant::now() > end {
            eprintln!("There is no pretend sound, because PipeWire did not start.");
            return;
        }
        thread::sleep(Duration::from_millis(20));
    }
    let known: Known = Arc::new(Mutex::new((state(&first), Instant::now() + ECHO)));
    let changes = world.listen();
    {
        let known = known.clone();
        thread::spawn(move || {
            while let Some(hardware) = newest(&changes) {
                let wanted = state(&hardware);
                {
                    let mut known = known.lock().unwrap();
                    if known.0 == wanted {
                        continue;
                    }
                    *known = (wanted, Instant::now() + Duration::from_secs(2));
                }
                tell(&hardware);
                known.lock().unwrap().1 = Instant::now() + ECHO;
            }
        });
    }
    let watcher = Command::new("pw-dump")
        .arg("--monitor")
        .arg("--no-colors")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn();
    if let Ok(watcher) = watcher {
        let world = world.clone();
        thread::spawn(move || watch(watcher, &world, &known));
    }
}

fn state(h: &Hardware) -> (bool, i32, bool) {
    (h.has_speakers, h.volume.round() as i32, h.muted)
}

fn tell(h: &Hardware) -> bool {
    let run = |program: &str, args: &[&str]| {
        Command::new(program)
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    };
    // People and rices count volume in cube roots, because that is how loudness feels.
    let level = (h.volume.round() / 100.0).powi(3);
    let there = if h.has_speakers {
        run("pw-metadata", &["0", "default.audio.sink", r#"{"name":"speakers"}"#, "Spa:String:JSON"])
    } else {
        run("pw-metadata", &["-d", "0", "default.audio.sink"])
    };
    there
        && run("pw-metadata", &["0", "default.audio.source", r#"{"name":"microphone"}"#, "Spa:String:JSON"])
        && run("pw-cli", &["set-param", "speakers", "Props", &format!("{{ mute: {}, channelVolumes: [ {level}, {level} ] }}", h.muted)])
}

/// Hears when a rice, or a command it runs, changes the volume.
fn watch(mut from: Child, world: &World, known: &Known) {
    let Some(out) = from.stdout.take() else { return };
    let mut speakers = None;
    for list in Deserializer::from_reader(std::io::BufReader::new(out)).into_iter::<Vec<Value>>().map_while(Result::ok) {
        for object in list {
            if object["info"]["props"]["node.name"] == "speakers" {
                speakers = object["id"].as_u64();
            }
            if speakers.is_none() || object["id"].as_u64() != speakers {
                continue;
            }
            let Some(all) = object["info"]["params"]["Props"].as_array() else { continue };
            let Some(props) = all.iter().find(|p| p["channelVolumes"].is_array()) else { continue };
            let (Some(level), Some(muted)) = (props["channelVolumes"][0].as_f64(), props["mute"].as_bool()) else {
                continue;
            };
            let volume = (level.cbrt() * 100.0).round();
            let mut known = known.lock().unwrap();
            if Instant::now() > known.1 && (known.0.1, known.0.2) != (volume as i32, muted) {
                (known.0.1, known.0.2) = (volume as i32, muted);
                drop(known);
                world.change(|h| (h.volume, h.muted) = (volume.clamp(0.0, 100.0), muted));
            }
        }
    }
}
