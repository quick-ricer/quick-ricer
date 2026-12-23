//! Runs a Quickshell rice in a sandbox and shows it in a browser tab.

mod inside;
mod sandbox;
mod screen;
mod web;

use std::{
    env, fs,
    io::{BufRead, BufReader, Read, Write},
    os::unix::{fs::DirBuilderExt, net::UnixListener},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio, exit},
    sync::{Arc, mpsc},
    thread,
    time::{Duration, Instant},
};

use screen::{Input, Shared};
use serde_json::{Value, json};
use smithay::reexports::calloop::channel;

const HELP: &str = "\
Runs a Quickshell rice in a sandbox and shows it in a browser tab.

  quick-ricer run <folder>             show it live
  quick-ricer picture <folder> <file>  save a PNG of it

<folder> has a shell.qml in it. One QML file works too.

  --size 1920x1080   the size of the screen, 1280x720 if left out
  --set battery=12   change the pretend hardware. Can be given more than once
  --graphics         let the sandbox use the graphics card
  --port 7070        the port on this computer, any free one if left out
  --no-open          print the address without opening it
  --wait 3           seconds before the picture is taken, 3 if left out
";

struct Options {
    size: (usize, usize),
    graphics: bool,
    port: u16,
    open: bool,
    wait: f64,
    hardware: serde_json::Map<String, Value>,
}

fn main() {
    if let Some(code) = sandbox::stand_in() {
        exit(code);
    }
    if let Some(entry) = inside::wanted() {
        inside::run(&entry);
    }
    if let Err(problem) = begin() {
        eprintln!("{problem}");
        exit(1);
    }
}

fn begin() -> Result<(), String> {
    let mut options = Options {
        size: (1280, 720),
        graphics: false,
        port: 0,
        open: true,
        wait: 3.0,
        hardware: Default::default(),
    };
    let mut words = vec![];
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = || args.next().ok_or(format!("{arg} needs a value."));
        match arg.as_str() {
            "--size" => {
                let text = value()?;
                let size = text.split_once('x').and_then(|(w, h)| Some((w.parse().ok()?, h.parse().ok()?)));
                options.size = size
                    .filter(|(w, h)| (320..=7680).contains(w) && (200..=4320).contains(h))
                    .ok_or(format!("{text} is not a size. Write it as 1920x1080."))?;
            }
            "--port" => options.port = value()?.parse().map_err(|_| "A port is a number up to 65535.")?,
            "--wait" => options.wait = value()?.parse().ok().filter(|s| (0.0..=600.0).contains(s)).ok_or("--wait takes a number of seconds.")?,
            "--set" => {
                let text = value()?;
                let (key, value) = text.split_once('=').ok_or("--set takes a name and a value, such as battery=12.")?;
                options.hardware.insert(key.into(), serde_json::from_str(value).unwrap_or_else(|_| value.into()));
            }
            "--graphics" => options.graphics = true,
            "--no-open" => options.open = false,
            "-h" | "--help" => {
                print!("{HELP}");
                return Ok(());
            }
            "-V" | "--version" => {
                println!("quick-ricer {}", env!("CARGO_PKG_VERSION"));
                return Ok(());
            }
            _ if arg.starts_with('-') => return Err(format!("There is no option {arg}. See quick-ricer --help.")),
            _ => words.push(arg),
        }
    }
    match words.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["run", path] => show(Path::new(path), None, options),
        ["picture", path, to] => show(Path::new(path), Some(PathBuf::from(to)), options),
        _ => Err(HELP.trim_end().into()),
    }
}

/// A private folder that is removed at the end.
struct Work(PathBuf);
impl Work {
    fn new() -> Result<Self, String> {
        let base = env::var_os("XDG_RUNTIME_DIR").map_or_else(env::temp_dir, PathBuf::from);
        let path = base.join(format!("quick-ricer-{}", std::process::id()));
        fs::DirBuilder::new().mode(0o700).create(&path).map_err(|e| format!("Could not make {}: {e}", path.display()))?;
        Ok(Self(path))
    }
}
impl Drop for Work {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn show(path: &Path, picture: Option<PathBuf>, options: Options) -> Result<(), String> {
    let rice = sandbox::Rice::find(path)?;
    let work = Work::new()?;
    let shared = Shared::new(options.size.0, options.size.1);
    let (input, incoming) = channel::channel::<Input>();

    // ---- the screen
    let socket = work.0.join("wayland");
    let (ready, started) = mpsc::channel();
    let screen = {
        let (shared, socket) = (shared.clone(), socket.clone());
        thread::spawn(move || {
            let failed = ready.clone();
            if let Err(error) = screen::run(shared.clone(), 0xff5b_6b73, socket, incoming, |signal| drop(ready.send(Ok(signal)))) {
                let _ = failed.send(Err(format!("The screen could not start: {error}")));
            }
            shared.close();
        })
    };
    let signal = started.recv().map_err(|_| "The screen could not start.")??;

    // ---- what the rice says and tries
    let control = control(&work.0, &shared, &options.hardware)?;
    let reports = sandbox::reports(&work.0).map_err(|e| format!("Could not prepare the sandbox: {e}"))?;
    {
        let (shared, quiet) = (shared.clone(), picture.is_some());
        thread::spawn(move || {
            let mut buffer = [0; 8192];
            while let Ok(n) = reports.recv(&mut buffer) {
                let text = String::from_utf8_lossy(&buffer[..n]);
                let Some((kind, call)) = text.split_once('\0') else { continue };
                let call = call.split('\0').map(quote).collect::<Vec<_>>().join(" ");
                if !quiet {
                    println!("{kind:8} {call}");
                }
                shared.tell(json!(["command", kind, call]));
            }
        });
    }
    let mut child = sandbox::start(&rice, &work.0, &socket, options.graphics)?;
    // The sandbox ends with this program, but the folder has to be removed by hand.
    let folder = work.0.clone();
    ctrlc::set_handler(move || {
        let _ = fs::remove_dir_all(&folder);
        exit(130);
    })
    .map_err(|e| e.to_string())?;
    let lines = [listen(child.stdout.take(), &shared), listen(child.stderr.take(), &shared)];

    if let Some(to) = picture {
        let result = wait_for(&mut child, options.wait).and_then(|()| save(&shared, &to));
        let _ = child.kill();
        let _ = child.wait();
        signal.stop();
        signal.wakeup();
        let _ = screen.join();
        return result;
    }

    let address = web::serve(shared.clone(), input, control, rice.name(), options.port).map_err(|e| format!("Could not use port {}: {e}", options.port))?;
    println!("{} is at {address}\nPress Ctrl+C to stop.", rice.name());
    if options.open {
        let _ = Command::new("xdg-open").arg(&address).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    lines.into_iter().for_each(|l| drop(l.join()));
    let ended = sandbox::ended(status);
    shared.tell(json!(["ended", ended]));
    // Long enough for the page to hear about it.
    thread::sleep(Duration::from_millis(300));
    Err(ended)
}

/// The line to the pretend services inside. What is sent to the result is passed in, and what comes out is kept
/// for the page.
fn control(work: &Path, shared: &Arc<Shared>, first: &serde_json::Map<String, Value>) -> Result<mpsc::Sender<String>, String> {
    let first = Value::Object(first.clone());
    inside::Hardware::default().with(&first).map_err(|e| format!("That hardware can't be set: {e}"))?;
    let listener = UnixListener::bind(work.join("control")).map_err(|e| format!("Could not prepare the sandbox: {e}"))?;
    let (to, changes) = mpsc::channel::<String>();
    let _ = to.send(first.to_string());
    let shared = shared.clone();
    thread::spawn(move || {
        // Only the first one to connect is ours. It does so before the rice starts.
        let Ok((mut stream, _)) = listener.accept() else { return };
        drop(listener);
        let Ok(from) = stream.try_clone() else { return };
        thread::spawn(move || {
            for change in changes {
                if writeln!(stream, "{change}").is_err() {
                    return;
                }
            }
        });
        for line in BufReader::new(from).lines().map_while(Result::ok) {
            shared.hardware(line);
        }
    });
    Ok(to)
}

fn wait_for(child: &mut Child, seconds: f64) -> Result<(), String> {
    let end = Instant::now() + Duration::from_secs_f64(seconds);
    while Instant::now() < end {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(sandbox::ended(status));
        }
        thread::sleep(Duration::from_millis(20));
    }
    Ok(())
}

fn save(shared: &Shared, to: &Path) -> Result<(), String> {
    let picture = shared.picture.lock().unwrap();
    let file = fs::File::create(to).map_err(|e| format!("Could not write {}: {e}", to.display()))?;
    let mut encoder = png::Encoder::new(std::io::BufWriter::new(file), picture.width as u32, picture.height as u32);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .and_then(|mut w| w.write_image_data(&picture.pixels))
        .map_err(|e| format!("Could not write {}: {e}", to.display()))
}

/// Passes on every line the rice prints, to the terminal and the page.
fn listen(from: Option<impl Read + Send + 'static>, shared: &Arc<Shared>) -> thread::JoinHandle<()> {
    let shared = shared.clone();
    thread::spawn(move || {
        let Some(from) = from else { return };
        let mut from = BufReader::new(from);
        let mut line = vec![];
        while from.read_until(b'\n', &mut line).is_ok_and(|n| n > 0) {
            let text = String::from_utf8_lossy(&line).trim_end().to_string();
            line.clear();
            if text.is_empty() {
                continue;
            }
            eprintln!("{text}");
            shared.tell(json!(["log", text]));
        }
    })
}

/// Puts quotes around arguments that need them.
fn quote(text: &str) -> String {
    let plain = !text.is_empty() && text.chars().all(|c| c.is_alphanumeric() || "-_./:=+,%@".contains(c));
    if plain { text.into() } else { format!("'{}'", text.replace('\'', r"'\''")) }
}

#[cfg(test)]
mod tests {
    #[test]
    fn arguments_keep_their_edges() {
        assert_eq!(super::quote("suspend"), "suspend");
        assert_eq!(super::quote("two words"), "'two words'");
        assert_eq!(super::quote(""), "''");
        assert_eq!(super::quote("it's"), r"'it'\''s'");
    }
}
