//! Runs Quickshell with nothing of the real computer in reach.
//!
//! bubblewrap gives it its own processes, network, users and home folder. The system's programs and
//! libraries can be read, the rice can be read, and the only ways out are the screen in `screen.rs` and a
//! socket that stand-in commands report to.

use std::{
    env,
    ffi::{OsStr, OsString},
    fs,
    io::{self, Write},
    os::{
        fd::AsRawFd,
        unix::{
            ffi::OsStrExt,
            fs::PermissionsExt,
            net::UnixDatagram,
            process::{CommandExt, ExitStatusExt},
        },
    },
    path::{Path, PathBuf},
    process::{Child, Command, ExitStatus, Stdio},
};

use smithay::reexports::rustix::io::{FdFlags, fcntl_setfd};

use crate::inside;

/// Commands that would act on the computer. This program takes their place, writes down the call and fails it.
/// Other programs do run, but inside the sandbox, where there is nothing to act on.
const STAND_INS: &[&str] = &[
    "systemctl",
    "loginctl",
    "shutdown",
    "reboot",
    "poweroff",
    "halt",
    "busctl",
    "nmcli",
    "rfkill",
    "bluetoothctl",
    "pactl",
    "pamixer",
    "amixer",
    "brightnessctl",
    "light",
    "hyprctl",
    "swaymsg",
    "niri",
    "xdg-open",
    "gio",
    "pkexec",
    "sudo",
    "su",
    "powerprofilesctl",
    "grim",
    "slurp",
    "wl-copy",
    "wl-paste",
    "cliphist",
    "hyprlock",
    "swaylock",
    "hypridle",
    "swww",
    "matugen",
    "curl",
    "wget",
    "git",
    "ssh",
];

const HOME: &str = "/home/rice";
const RUN: &str = "/run/user/1000";
/// Set for stand-ins, so they know where to report.
const REPORT: &str = "QUICK_RICER_REPORT";

/// Commands that only reach the pretend services, so they really run. They are written down as well.
const LET_THROUGH: &[&str] = &["wpctl", "playerctl", "notify-send", "upower"];

/// SOCKET is replaced by where it listens.
const BUS: &str = r#"<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:path=SOCKET</listen><auth>EXTERNAL</auth>
<policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
"#;

pub struct Rice {
    /// The folder Quickshell loads, and the file in it.
    pub folder: PathBuf,
    pub entry: String,
}

impl Rice {
    /// A folder with a shell.qml in it, or a single QML file.
    pub fn find(path: &Path) -> Result<Self, String> {
        let real = path.canonicalize().map_err(|_| format!("There is nothing at {}.", path.display()))?;
        if real.is_file() {
            let entry = real.file_name().unwrap().to_string_lossy().into_owned();
            return if entry.ends_with(".qml") {
                Ok(Self {
                    folder: real.parent().unwrap().into(),
                    entry,
                })
            } else {
                Err(format!("{} is not a QML file.", path.display()))
            };
        }
        if real.join("shell.qml").is_file() {
            return Ok(Self {
                folder: real,
                entry: "shell.qml".into(),
            });
        }
        Err(format!("{} has no shell.qml. Give the folder that has it, or one QML file.", path.display()))
    }

    pub fn name(&self) -> String {
        self.folder.file_name().map_or("rice".into(), |n| n.to_string_lossy().into_owned())
    }
}

fn which(name: &str) -> Option<PathBuf> {
    env::split_paths(&env::var_os("PATH")?)
        .map(|dir| dir.join(name))
        .find(|p| p.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0))
}

/// Starts the rice. `work` is an empty private folder and `screen` is the Wayland socket.
pub fn start(rice: &Rice, work: &Path, screen: &Path, graphics: bool) -> Result<Child, String> {
    let bwrap = which("bwrap").ok_or("bubblewrap is not installed. The package is usually called bubblewrap.")?;
    let quickshell = which("quickshell").or_else(|| which("qs")).ok_or("Quickshell is not installed, or is not on the PATH.")?;
    let quickshell = quickshell.canonicalize().map_err(|e| e.to_string())?;
    let own = env::current_exe().map_err(|e| e.to_string())?;
    let io = |e: io::Error| format!("Could not prepare the sandbox: {e}");

    fs::write(work.join("system.conf"), BUS.replace("SOCKET", inside::SYSTEM_BUS)).map_err(io)?;
    fs::write(work.join("session.conf"), BUS.replace("SOCKET", inside::SESSION_BUS)).map_err(io)?;
    fs::write(work.join("pipewire.conf"), include_str!("inside/pipewire.conf")).map_err(io)?;
    fs::write(work.join("passwd"), format!("rice:x:1000:1000::{HOME}:/bin/sh\n")).map_err(io)?;
    fs::write(work.join("group"), "rice:x:1000:\n").map_err(io)?;
    fs::write(work.join("machine-id"), "00000000000000000000000000000001\n").map_err(io)?;

    let mut c = Arguments::default();
    c.args([
        "--unshare-all",
        "--die-with-parent",
        "--new-session",
        "--clearenv",
        "--uid",
        "1000",
        "--gid",
        "1000",
        "--hostname",
        "rice",
        "--cap-drop",
        "ALL",
    ]);
    c.args(["--ro-bind", "/usr", "/usr", "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp"]);
    // Older systems keep these as folders of their own.
    for dir in ["/bin", "/sbin", "/lib", "/lib64", "/lib32"] {
        match fs::read_link(dir) {
            Ok(to) => drop(c.arg("--symlink").arg(to).arg(dir)),
            Err(_) => drop(c.args(["--ro-bind-try", dir, dir])),
        }
    }
    for part in [
        "/etc/fonts",
        "/etc/ld.so.cache",
        "/etc/ld.so.conf",
        "/etc/ld.so.conf.d",
        "/etc/alternatives",
        "/etc/localtime",
        "/etc/xdg/menus",
        "/nix/store",
        "/gnu/store",
    ] {
        c.args(["--ro-bind-try", part, part]);
    }
    for file in ["passwd", "group", "machine-id"] {
        c.arg("--ro-bind").arg(work.join(file)).arg(format!("/etc/{file}"));
    }
    if graphics {
        c.args([
            "--dev-bind-try",
            "/dev/dri",
            "/dev/dri",
            "--ro-bind-try",
            "/sys/dev/char",
            "/sys/dev/char",
            "--ro-bind-try",
            "/sys/devices",
            "/sys/devices",
        ]);
    }

    // A home folder that is gone afterwards, with the fonts and icons a rice was made for.
    c.args(["--tmpfs", HOME, "--perms", "0700", "--dir", RUN]);
    if let Some(home) = env::var_os("HOME") {
        for part in [".local/share/fonts", ".fonts", ".local/share/icons", ".icons"] {
            c.arg("--ro-bind-try").arg(Path::new(&home).join(part)).arg(format!("{HOME}/{part}"));
        }
    }
    let config = format!("{HOME}/.config/quickshell/rice");
    c.arg("--ro-bind").arg(&rice.folder).arg(&config);
    c.arg("--ro-bind").arg(&quickshell).arg("/app/quickshell");
    c.arg("--ro-bind").arg(&own).arg("/app/quick-ricer");
    for file in ["system.conf", "session.conf", "pipewire.conf"] {
        c.arg("--ro-bind").arg(work.join(file)).arg(format!("/app/{file}"));
    }
    c.args(["--dir", "/run/dbus"]);
    c.arg("--bind").arg(screen).arg(format!("{RUN}/wayland-0"));
    c.arg("--bind").arg(work.join("report")).arg(format!("{RUN}/report"));
    c.arg("--bind").arg(work.join("control")).arg(format!("{RUN}/control"));

    // Over the real path as well, because a changed PATH misses scripts that name /usr/bin/systemctl.
    for name in STAND_INS {
        c.arg("--ro-bind").arg(&own).arg(format!("/app/bin/{name}"));
        for dir in ["/usr/bin", "/usr/sbin", "/usr/local/bin"] {
            // A link such as reboot leads to a program that is replaced itself.
            let real = Path::new(dir).join(name);
            if fs::symlink_metadata(&real).is_ok_and(|m| m.is_file()) {
                c.arg("--ro-bind").arg(&own).arg(real);
            }
        }
    }

    // These stay where they are. The first place on the PATH is enough to hear about them, and some systems
    // have rules for what runs from /usr/bin/notify-send that would stop this program.
    for name in LET_THROUGH {
        c.arg("--ro-bind").arg(&own).arg(format!("/app/bin/{name}"));
    }

    for (key, value) in [
        ("HOME", HOME),
        ("USER", "rice"),
        ("PATH", "/app/bin:/usr/local/bin:/usr/bin"),
        ("XDG_RUNTIME_DIR", RUN),
        ("WAYLAND_DISPLAY", "wayland-0"),
        ("QT_QPA_PLATFORM", "wayland"),
        ("XDG_CONFIG_HOME", "/home/rice/.config"),
        ("XDG_CACHE_HOME", "/home/rice/.cache"),
        ("XDG_STATE_HOME", "/home/rice/.local/state"),
        ("XDG_DATA_HOME", "/home/rice/.local/share"),
        ("XDG_DATA_DIRS", "/usr/local/share:/usr/share"),
        ("XDG_SESSION_TYPE", "wayland"),
        // Without this, wpctl warns that it can't have real-time priority.
        ("PIPEWIRE_DEBUG", "1"),
        ("XDG_CURRENT_DESKTOP", "quick-ricer"),
        (REPORT, "/run/user/1000/report"),
    ] {
        c.args(["--setenv", key, value]);
    }
    if !graphics {
        c.args(["--setenv", "LIBGL_ALWAYS_SOFTWARE", "1"]);
    }
    for key in ["LANG", "LC_ALL", "LC_TIME", "TZ", "QT_LOGGING_RULES", "WAYLAND_DEBUG"] {
        if let Ok(value) = env::var(key) {
            c.args(["--setenv", key, &value]);
        }
    }
    c.args(["--chdir", HOME]);
    c.program = ["/app/quick-ricer", "inside"].map(OsString::from).to_vec();
    c.program.push(if rice.entry == "shell.qml" { config } else { format!("{config}/{}", rice.entry) }.into());
    let failed = |e: io::Error| format!("Could not start the sandbox: {e}");
    // On its command line they could be read from inside, along with the names of real folders.
    let (from, mut to) = io::pipe().map_err(failed)?;
    fcntl_setfd(&from, FdFlags::empty()).map_err(|e| failed(e.into()))?;
    let mut run = Command::new(bwrap);
    run.arg("--args").arg(from.as_raw_fd().to_string()).arg("--").args(&c.program);
    let child = run.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(failed)?;
    drop(from);
    to.write_all(&c.options).map_err(failed)?;
    Ok(child)
}

/// What bubblewrap is told: options, each ended by a zero byte, and the program to run.
#[derive(Default)]
struct Arguments {
    options: Vec<u8>,
    program: Vec<OsString>,
}
impl Arguments {
    fn arg(&mut self, arg: impl AsRef<OsStr>) -> &mut Self {
        self.options.extend_from_slice(arg.as_ref().as_bytes());
        self.options.push(0);
        self
    }
    fn args<A: AsRef<OsStr>>(&mut self, args: impl IntoIterator<Item = A>) -> &mut Self {
        for arg in args {
            self.arg(arg);
        }
        self
    }
}

/// Where stand-ins report to. Each message is "ran", "blocked" or "missing", the command and its arguments, separated by
/// zero bytes.
pub fn reports(work: &Path) -> io::Result<UnixDatagram> {
    UnixDatagram::bind(work.join("report"))
}

/// Runs instead of the program this was started as. Returns None when it was started as itself.
pub fn stand_in() -> Option<i32> {
    let mut args = env::args_os();
    let name = PathBuf::from(args.next()?).file_name()?.to_string_lossy().into_owned();
    if !STAND_INS.iter().chain(LET_THROUGH).any(|n| *n == name) || !Path::new("/app/quickshell").exists() {
        return None;
    }
    let args: Vec<OsString> = args.collect();
    let real = LET_THROUGH.contains(&name.as_str()).then(|| Path::new("/usr/bin").join(&name));
    let kind = match &real {
        None => "blocked",
        Some(real) if real.exists() => "ran",
        Some(_) => "missing",
    };
    let call = [kind.to_string(), name.clone()]
        .into_iter()
        .chain(args.iter().map(|a| a.to_string_lossy().into_owned()))
        .collect::<Vec<_>>()
        .join("\0");
    if let Ok(socket) = UnixDatagram::unbound() {
        let to = env::var_os(REPORT).unwrap_or_else(|| format!("{RUN}/report").into());
        let _ = socket.send_to(&call.as_bytes()[..call.floor_char_boundary(4000)], to);
    }
    if let Some(real) = real {
        eprintln!(
            "{name}: {}",
            if real.exists() {
                Command::new(real).arg0(&name).args(args).exec().to_string()
            } else {
                "not installed on this computer".into()
            }
        );
        return Some(127);
    }
    Some(1)
}

pub fn ended(status: ExitStatus) -> String {
    match (status.code(), status.signal()) {
        (Some(0), _) => "The rice closed by itself.".into(),
        (Some(code), _) => format!("The rice stopped with error {code}."),
        (_, Some(signal)) => format!("The rice was stopped by signal {signal}."),
        _ => "The rice stopped.".into(),
    }
}
