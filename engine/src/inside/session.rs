//! The session bus: a music player (MPRIS), tray icons and notifications.

use std::{
    collections::HashMap,
    sync::{Arc, LazyLock},
    thread,
};

use zbus::{
    MatchRule,
    blocking::{Connection, MessageIterator, connection::Builder, fdo::DBusProxy},
    zvariant::{Structure, StructureBuilder, Value},
};

use super::{
    Hardware, SESSION_BUS, World,
    bus::{Call, Change, Interfaces, Properties, Service, Tree, path, serve, text},
};

pub fn start(world: &Arc<World>) -> zbus::Result<()> {
    let connect = || Builder::address(format!("unix:path={SESSION_BUS}").as_str())?.build();
    let music = connect()?;
    serve(music.clone(), world, Music);
    let changes = world.listen();
    let show = |bus: &Connection, on: bool| if on { bus.request_name(PLAYER).map(drop) } else { bus.release_name(PLAYER).map(drop) };
    let mut shown = world.now().has_player;
    if shown {
        show(&music, true)?;
    }
    thread::spawn(move || {
        for h in changes {
            if h.has_player != shown {
                shown = h.has_player;
                let _ = show(&music, shown);
            }
        }
    });

    let changes = world.listen();
    let owner = world.clone();
    thread::spawn(move || {
        // Icons leave the tray when their program does, so turning them off ends the connection.
        let mut tray: Vec<Connection> = vec![];
        let mut now = Some(owner.now());
        while let Some(h) = now {
            if h.tray_icons && tray.is_empty() {
                tray = tray_icons(connect, &owner).unwrap_or_default();
            } else if !h.tray_icons {
                tray.drain(..).for_each(|bus| drop(bus.close()));
            }
            now = changes.recv().ok();
        }
    });
    notifications(world.clone())
}

/// Calls `then` whenever something starts to own the name, and once now if something does.
fn when_owned(bus: &Connection, name: &'static str, then: impl Fn() + Send + 'static) -> zbus::Result<()> {
    let rule = MatchRule::builder()
        .msg_type(zbus::message::Type::Signal)
        .sender("org.freedesktop.DBus")?
        .interface("org.freedesktop.DBus")?
        .member("NameOwnerChanged")?
        .add_arg(name)?
        .build();
    let signals = MessageIterator::for_match_rule(rule, bus, None)?;
    let already = DBusProxy::new(bus)?.name_has_owner(name.try_into()?)?;
    thread::spawn(move || {
        if already {
            then();
        }
        for signal in signals.flatten() {
            if signal.body().deserialize::<(&str, &str, &str)>().is_ok_and(|(_, _, new)| !new.is_empty()) {
                then();
            }
        }
    });
    Ok(())
}

// ---- music

const PLAYER: &str = "org.mpris.MediaPlayer2.pretend";
const TRACKS: [(&str, &str); 3] = [
    ("Test track", "Test artist"),
    ("Second track", "Another artist"),
    ("A very long track title that keeps going well past the edge", "An artist with an equally long name"),
];

struct Music;

impl Music {
    fn skip(h: &mut Hardware, by: usize) {
        let now = TRACKS.iter().position(|(title, _)| *title == h.title).unwrap_or(0);
        let (title, artist) = TRACKS[(now + by) % TRACKS.len()];
        (h.title, h.artist) = (title.into(), artist.into());
        h.seek(0.0);
    }
}

impl Service for Music {
    fn objects(&self, h: &Hardware) -> Tree {
        let track = 1 + TRACKS.iter().position(|(title, _)| *title == h.title).unwrap_or(TRACKS.len());
        let metadata: HashMap<String, Value> = HashMap::from([
            ("mpris:trackid".into(), path(format!("/track/{track}")).into()),
            ("mpris:length".into(), ((Hardware::LENGTH * 1e6) as i64).into()),
            ("xesam:title".into(), text(h.title.as_str())),
            ("xesam:artist".into(), vec![h.artist.clone()].into()),
            ("xesam:album".into(), text("Test album")),
        ]);
        let nothing = Vec::<String>::new;
        Tree::from([(
            "/org/mpris/MediaPlayer2".into(),
            Interfaces::from([
                (
                    "org.mpris.MediaPlayer2",
                    Properties::from([
                        ("Identity", text("Pretend player")),
                        ("DesktopEntry", text("")),
                        ("CanQuit", false.into()),
                        ("CanRaise", false.into()),
                        ("HasTrackList", false.into()),
                        ("SupportedUriSchemes", nothing().into()),
                        ("SupportedMimeTypes", nothing().into()),
                    ]),
                ),
                (
                    "org.mpris.MediaPlayer2.Player",
                    Properties::from([
                        ("PlaybackStatus", text(if h.playing { "Playing" } else { "Paused" })),
                        ("Metadata", metadata.into()),
                        ("Rate", 1.0.into()),
                        ("MinimumRate", 1.0.into()),
                        ("MaximumRate", 1.0.into()),
                        ("Volume", 1.0.into()),
                        ("CanControl", true.into()),
                        ("CanPlay", true.into()),
                        ("CanPause", true.into()),
                        ("CanSeek", true.into()),
                        ("CanGoNext", true.into()),
                        ("CanGoPrevious", true.into()),
                    ]),
                ),
            ]),
        )])
    }

    fn live(&self, interface: &str, h: &Hardware) -> Properties {
        match interface {
            "org.mpris.MediaPlayer2.Player" => Properties::from([("Position", ((h.now() % Hardware::LENGTH * 1e6) as i64).into())]),
            _ => Properties::new(),
        }
    }

    fn call(&self, c: &Call<'_>) -> zbus::Result<bool> {
        if c.interface != "org.mpris.MediaPlayer2.Player" {
            return Ok(false);
        }
        let mut jumped = matches!(c.member, "Next" | "Previous");
        match c.member {
            "PlayPause" => c.world.change(|h| h.play(!h.playing)),
            "Play" => c.world.change(|h| h.play(true)),
            "Pause" | "Stop" => c.world.change(|h| h.play(false)),
            "Next" => c.world.change(|h| Self::skip(h, 1)),
            "Previous" => c.world.change(|h| Self::skip(h, TRACKS.len() - 1)),
            "Seek" => {
                let by: i64 = c.argument()?;
                c.world.change(|h| h.seek((h.now() + by as f64 / 1e6).clamp(0.0, Hardware::LENGTH - 1.0)));
                jumped = true;
            }
            "SetPosition" => {
                let (_, to): (zbus::zvariant::OwnedObjectPath, i64) = c.argument()?;
                c.world.change(|h| h.seek((to as f64 / 1e6).clamp(0.0, Hardware::LENGTH - 1.0)));
                jumped = true;
            }
            _ => return Ok(false),
        }
        if jumped {
            let now = (c.world.now().now() * 1e6) as i64;
            c.bus.emit_signal(None::<&str>, c.at, c.interface, "Seeked", &now)?;
        }
        c.reply(&())
    }

    fn announce(&self, _: &Connection, _: &Change<'_>) -> zbus::Result<()> {
        Ok(())
    }
}

// ---- tray

/// Red, green, blue and alpha of an icon, and its size.
type Icon = (i32, i32, Vec<u8>);

const ICONS: [(&str, &str, &[u8]); 4] = [
    ("Chat", "NeedsAttention", include_bytes!("../../../web/runtime/Quickshell/Services/SystemTray/tray-chat.png")),
    ("Files", "Active", include_bytes!("../../../web/runtime/Quickshell/Services/SystemTray/tray-files.png")),
    ("Notes", "Active", include_bytes!("../../../web/runtime/Quickshell/Services/SystemTray/tray-notes.png")),
    ("Updates", "Active", include_bytes!("../../../web/runtime/Quickshell/Services/SystemTray/tray-updates.png")),
];
const MENU: [&str; 3] = ["Open", "Settings", "Quit"];

static PIXELS: LazyLock<Vec<Icon>> = LazyLock::new(|| ICONS.iter().filter_map(|(.., png)| decode(png)).collect());

/// The tray wants alpha first.
fn decode(data: &[u8]) -> Option<Icon> {
    let mut reader = png::Decoder::new(std::io::Cursor::new(data)).read_info().ok()?;
    let mut pixels = vec![0; reader.output_buffer_size()?];
    let info = reader.next_frame(&mut pixels).ok()?;
    pixels.truncate(info.buffer_size());
    pixels.chunks_exact_mut(4).for_each(|p| p.rotate_right(1));
    Some((info.width as i32, info.height as i32, pixels))
}

/// Each icon is on a connection of its own, as if it came from its own program.
fn tray_icons(connect: impl Fn() -> zbus::Result<Connection>, world: &Arc<World>) -> zbus::Result<Vec<Connection>> {
    ICONS
        .iter()
        .map(|(name, ..)| {
            let bus = connect()?;
            serve(bus.clone(), world, Tray(name));
            let from = bus.clone();
            when_owned(&bus, "org.kde.StatusNotifierWatcher", move || {
                let _ = from.call_method(
                    Some("org.kde.StatusNotifierWatcher"),
                    "/StatusNotifierWatcher",
                    Some("org.kde.StatusNotifierWatcher"),
                    "RegisterStatusNotifierItem",
                    &"/StatusNotifierItem",
                );
            })?;
            Ok(bus)
        })
        .collect()
}

/// The icon with this name.
struct Tray(&'static str);

impl Service for Tray {
    fn objects(&self, _: &Hardware) -> Tree {
        let mut tree = Tree::new();
        for ((name, status, _), icon) in ICONS.iter().zip(PIXELS.iter()).filter(|((name, ..), _)| *name == self.0) {
            tree.insert(
                "/StatusNotifierItem".into(),
                Interfaces::from([(
                    "org.kde.StatusNotifierItem",
                    Properties::from([
                        ("Id", text(*name)),
                        ("Title", text(*name)),
                        ("Category", text("ApplicationStatus")),
                        ("Status", text(*status)),
                        ("IconName", text("")),
                        ("IconPixmap", vec![icon.clone()].into()),
                        ("ItemIsMenu", false.into()),
                        ("Menu", path("/Menu").into()),
                        ("ToolTip", Value::from(Structure::from(("", Vec::<Icon>::new(), *name, "")))),
                    ]),
                )]),
            );
            tree.insert(
                "/Menu".into(),
                Interfaces::from([(
                    "com.canonical.dbusmenu",
                    Properties::from([
                        ("Version", 3u32.into()),
                        ("Status", text("normal")),
                        ("TextDirection", text("ltr")),
                        ("IconThemePath", Vec::<String>::new().into()),
                    ]),
                )]),
            );
        }
        tree
    }

    fn call(&self, c: &Call<'_>) -> zbus::Result<bool> {
        let entry = |id: i32| HashMap::from([("label", text(MENU[id as usize - 1])), ("enabled", true.into()), ("visible", true.into())]);
        match (c.interface, c.member) {
            ("org.kde.StatusNotifierItem", "Activate" | "SecondaryActivate" | "ContextMenu" | "Scroll") => c.reply(&()),
            ("com.canonical.dbusmenu", "GetLayout") => {
                let (parent, _, _): (i32, i32, Vec<String>) = c.argument()?;
                let rows = |ids: std::ops::RangeInclusive<i32>| ids.map(|id| Value::from(Structure::from((id, entry(id), Vec::<Value>::new())))).collect::<Vec<_>>();
                match parent {
                    0 => c.reply(&(1u32, (0, HashMap::from([("children-display", text("submenu"))]), rows(1..=MENU.len() as i32)))),
                    id @ 1..=3 => c.reply(&(1u32, (id, entry(id), Vec::<Value>::new()))),
                    _ => Ok(false),
                }
            }
            ("com.canonical.dbusmenu", "GetGroupProperties") => {
                let (ids, _): (Vec<i32>, Vec<String>) = c.argument()?;
                c.reply(&ids.into_iter().filter(|id| (1..=3).contains(id)).map(|id| (id, entry(id))).collect::<Vec<_>>())
            }
            ("com.canonical.dbusmenu", "AboutToShow") => c.reply(&false),
            ("com.canonical.dbusmenu", "Event") => c.reply(&()),
            _ => Ok(false),
        }
    }
}

// ---- notifications

/// App, title, text and buttons.
const FIRST: [(&str, &str, &str, &[&str]); 4] = [
    ("Backup", "Backup finished", "1,204 files copied.", &[]),
    ("Calendar", "Test event in 10 minutes", "Room 2", &["Snooze", "Open"]),
    ("Mail", "Test sender", "Can you look at this before lunch?", &[]),
    ("Updates", "12 updates available", "", &[]),
];

fn notifications(world: Arc<World>) -> zbus::Result<()> {
    let bus = Builder::address(format!("unix:path={SESSION_BUS}").as_str())?.build()?;
    let (to, start) = (bus.clone(), world.clone());
    // Also after a reload, which begins with an empty list.
    when_owned(&bus, "org.freedesktop.Notifications", move || {
        for (app, title, body, buttons) in FIRST.iter().take(start.now().notifications as usize) {
            send(&to, app, title, body, buttons, false);
        }
    })?;
    let changes = world.listen();
    let mut sent = world.now().sent;
    thread::spawn(move || {
        for h in changes {
            // A few at most, however far the number jumped.
            for _ in 0..h.sent.saturating_sub(sent).min(5) {
                send(&bus, "", &h.notify_title, &h.notify_body, &["Open"], h.notify_urgent);
            }
            sent = h.sent;
        }
    });
    Ok(())
}

fn send(bus: &Connection, app: &str, title: &str, body: &str, buttons: &[&str], urgent: bool) {
    let actions: Vec<String> = buttons.iter().flat_map(|b| [b.to_lowercase(), b.to_string()]).collect();
    let hints = HashMap::from([("urgency", Value::from(if urgent { 2u8 } else { 1 }))]);
    let message = StructureBuilder::new()
        .add_field(app)
        .add_field(0u32)
        .add_field("")
        .add_field(title)
        .add_field(body)
        .add_field(actions)
        .add_field(hints)
        .add_field(-1i32)
        .build();
    if let Ok(message) = message {
        let _ = bus.call_method(
            Some("org.freedesktop.Notifications"),
            "/org/freedesktop/Notifications",
            Some("org.freedesktop.Notifications"),
            "Notify",
            &message,
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icons_are_whole() {
        assert_eq!(PIXELS.len(), ICONS.len());
        for (w, h, pixels) in PIXELS.iter() {
            assert_eq!(pixels.len(), (w * h * 4) as usize);
        }
        assert!(ICONS.iter().all(|(name, ..)| Tray(name).objects(&Hardware::default()).len() == 2));
    }

    #[test]
    fn skipping_comes_around() {
        let mut h = Hardware::default();
        for _ in 0..TRACKS.len() {
            Music::skip(&mut h, 1);
        }
        assert_eq!(h.title, TRACKS[0].0);
        assert!(h.now() < 1.0);
    }
}
