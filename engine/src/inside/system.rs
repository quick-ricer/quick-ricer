//! The system bus: battery and power modes (UPower), Wi-Fi (NetworkManager) and Bluetooth (BlueZ).

use std::{
    collections::HashMap,
    hash::{DefaultHasher, Hash, Hasher},
    sync::Arc,
};

use zbus::{
    blocking::{Connection, connection::Builder},
    zvariant::{ObjectPath, OwnedObjectPath, OwnedValue, Value},
};

use super::{
    Hardware, SYSTEM_BUS, World,
    bus::{Call, Change, Interfaces, Properties, Service, Tree, path, serve, text},
};

const POWER: &str = "/org/freedesktop/UPower";
const PROFILES: &str = "/org/freedesktop/UPower/PowerProfiles";
const NETWORK: &str = "/org/freedesktop/NetworkManager";
const RADIO: &str = "/org/freedesktop/NetworkManager/Devices/1";
const ADAPTER: &str = "/org/bluez/hci0";
const HEADPHONES: &str = "/org/bluez/hci0/dev_02_00_00_00_00_01";
const KEYBOARD: &str = "/org/bluez/hci0/dev_02_00_00_00_00_02";
const MODES: [&str; 3] = ["power-saver", "balanced", "performance"];
/// Networks nearby that nobody has joined yet: name, strength, and whether they need a password.
const NEARBY: [(&str, u8, bool); 3] = [("Neighbors", 54, true), ("Library guest", 41, false), ("Printer setup", 23, true)];

pub fn start(world: &Arc<World>) -> zbus::Result<()> {
    let bus = Builder::address(format!("unix:path={SYSTEM_BUS}").as_str())?.build()?;
    serve(bus.clone(), world, System);
    for name in ["org.freedesktop.UPower", "org.freedesktop.UPower.PowerProfiles", "org.freedesktop.NetworkManager", "org.bluez"] {
        bus.request_name(name)?;
    }
    Ok(())
}

struct System;

/// Objects of a network are found by its name, so a new name makes new objects, as it would for real.
fn key(name: &str) -> String {
    let mut hasher = DefaultHasher::new();
    name.hash(&mut hasher);
    format!("n{:016x}", hasher.finish())
}
fn point(name: &str) -> String {
    format!("{NETWORK}/AccessPoint/{}", key(name))
}
fn saved(name: &str) -> String {
    format!("{NETWORK}/Settings/{}", key(name))
}
fn active(name: &str) -> String {
    format!("{NETWORK}/ActiveConnection/{}", key(name))
}

impl Service for System {
    fn objects(&self, h: &Hardware) -> Tree {
        let mut tree = Tree::new();
        power(h, &mut tree);
        if h.has_wifi {
            network(h, &mut tree);
        }
        tree.entry(NETWORK.into()).or_default().insert(
            "org.freedesktop.NetworkManager",
            Properties::from([
                ("WirelessEnabled", h.wifi.into()),
                ("WirelessHardwareEnabled", h.has_wifi.into()),
                ("NetworkingEnabled", true.into()),
                ("Connectivity", (if online(h) { 4u32 } else { 1 }).into()),
                ("ConnectivityCheckAvailable", true.into()),
                ("ConnectivityCheckEnabled", true.into()),
                ("State", (if online(h) { 70u32 } else { 20 }).into()),
                ("Version", text("1.50.0")),
                ("Devices", Value::from(if h.has_wifi { vec![path(RADIO)] } else { vec![] })),
            ]),
        );
        if h.has_bluetooth {
            bluetooth(h, &mut tree);
        }
        tree
    }

    fn set(&self, at: &str, property: &str, value: &Value<'_>, h: &mut Hardware) {
        let on = bool::try_from(value).ok();
        match (at, property) {
            (NETWORK, "WirelessEnabled") => h.wifi = on.unwrap_or(h.wifi),
            (ADAPTER, "Powered") => h.bluetooth = on.unwrap_or(h.bluetooth),
            (PROFILES, "ActiveProfile") => {
                let wanted = <&str>::try_from(value).unwrap_or("");
                h.profile = MODES.iter().position(|m| *m == wanted).map_or(h.profile, |n| n as u8);
            }
            _ => {}
        }
    }

    fn call(&self, c: &Call<'_>) -> zbus::Result<bool> {
        let h = c.world.now();
        match (c.interface, c.member) {
            ("org.freedesktop.UPower", "GetDisplayDevice") => c.reply(&path(format!("{POWER}/devices/DisplayDevice"))),
            ("org.freedesktop.UPower", "EnumerateDevices") => c.reply(&if h.has_battery { vec![path(format!("{POWER}/devices/battery_BAT0"))] } else { vec![] }),
            ("org.freedesktop.UPower", "GetCriticalAction") => c.reply(&"PowerOff"),
            ("org.freedesktop.UPower.PowerProfiles", "HoldProfile") => c.reply(&1u32),
            ("org.freedesktop.UPower.PowerProfiles", "ReleaseProfile") => c.reply(&()),

            ("org.freedesktop.NetworkManager", "GetAllDevices" | "GetDevices") => c.reply(&if h.has_wifi { vec![path(RADIO)] } else { vec![] }),
            ("org.freedesktop.NetworkManager", "CheckConnectivity") => c.reply(&if online(&h) { 4u32 } else { 1 }),
            ("org.freedesktop.NetworkManager", "ActivateConnection") => {
                let (_, _, _): (OwnedObjectPath, OwnedObjectPath, OwnedObjectPath) = c.argument()?;
                c.reply(&path(active(&h.wifi_name)))?;
                c.world.change(|h| (h.wifi, h.connected) = (true, true));
                Ok(true)
            }
            ("org.freedesktop.NetworkManager", "AddAndActivateConnection") => {
                let (_, _, to): (HashMap<String, HashMap<String, OwnedValue>>, OwnedObjectPath, OwnedObjectPath) = c.argument()?;
                let name = nearby(&h).into_iter().map(|(name, ..)| name).find(|name| point(name) == to.as_str()).unwrap_or(h.wifi_name);
                c.reply(&(path(saved(&name)), path(active(&name))))?;
                c.world.change(|h| (h.wifi, h.connected, h.wifi_name) = (true, true, name));
                Ok(true)
            }
            ("org.freedesktop.NetworkManager.Device", "Disconnect") => {
                c.world.change(|h| h.connected = false);
                c.reply(&())
            }
            ("org.freedesktop.NetworkManager.Device.Wireless", "GetAllAccessPoints" | "GetAccessPoints") => c.reply(&nearby(&h).iter().map(|(n, ..)| path(point(n))).collect::<Vec<_>>()),
            ("org.freedesktop.NetworkManager.Device.Wireless", "RequestScan") => c.reply(&()),
            ("org.freedesktop.NetworkManager.Settings.Connection", "GetSettings") => c.reply(&settings(&h.wifi_name)),
            ("org.freedesktop.NetworkManager.Settings.Connection", "GetSecrets") => c.reply(&HashMap::<String, HashMap<String, Value>>::new()),
            ("org.freedesktop.NetworkManager.Settings.Connection", "Delete" | "ClearSecrets" | "Update") => {
                if c.member == "Delete" {
                    c.world.change(|h| h.connected = false);
                }
                c.reply(&())
            }

            ("org.bluez.Adapter1", "StartDiscovery" | "StopDiscovery" | "RemoveDevice") => c.reply(&()),
            ("org.bluez.Device1", "Connect" | "Disconnect" | "Pair" | "CancelPairing") => {
                if c.at == HEADPHONES && matches!(c.member, "Connect" | "Disconnect") {
                    c.world.change(|h| h.headphones = c.member == "Connect");
                }
                c.reply(&())
            }
            _ => Ok(false),
        }
    }

    fn announce(&self, bus: &Connection, change: &Change<'_>) -> zbus::Result<()> {
        let none = None::<&str>;
        let (at, interfaces, added) = match change {
            Change::Added(at, i) => (*at, *i, true),
            Change::Removed(at, i) => (*at, *i, false),
            Change::Set(at, "org.freedesktop.NetworkManager.Device", new) => {
                if let Some(state) = new.get("State").and_then(|v| u32::try_from(*v).ok()) {
                    bus.emit_signal(none, *at, "org.freedesktop.NetworkManager.Device", "StateChanged", &(state, 0u32, 0u32))?;
                }
                return Ok(());
            }
            Change::Set(..) => return Ok(()),
        };
        let has = |name: &str| interfaces.contains_key(name);
        if has("org.freedesktop.UPower.Device") {
            bus.emit_signal(none, POWER, "org.freedesktop.UPower", if added { "DeviceAdded" } else { "DeviceRemoved" }, &path(at))?;
        }
        if has("org.freedesktop.NetworkManager.Device") {
            bus.emit_signal(none, NETWORK, "org.freedesktop.NetworkManager", if added { "DeviceAdded" } else { "DeviceRemoved" }, &path(at))?;
        }
        if has("org.freedesktop.NetworkManager.AccessPoint") {
            bus.emit_signal(
                none,
                RADIO,
                "org.freedesktop.NetworkManager.Device.Wireless",
                if added { "AccessPointAdded" } else { "AccessPointRemoved" },
                &path(at),
            )?;
        }
        if at.starts_with(ADAPTER) {
            const MANAGER: &str = "org.freedesktop.DBus.ObjectManager";
            if added {
                bus.emit_signal(none, "/", MANAGER, "InterfacesAdded", &(path(at), interfaces))?;
            } else {
                bus.emit_signal(none, "/", MANAGER, "InterfacesRemoved", &(path(at), interfaces.keys().collect::<Vec<_>>()))?;
            }
        }
        Ok(())
    }
}

// ---- battery

fn power(h: &Hardware, tree: &mut Tree) {
    let full = 50.0;
    let state: u32 = match (h.charging, h.battery) {
        (_, b) if b >= 100.0 => 4,
        (true, _) => 1,
        _ => 2,
    };
    let left = full * h.battery / 100.0;
    let device = |path: &str| {
        Interfaces::from([(
            "org.freedesktop.UPower.Device",
            Properties::from([
                // Without a battery, the summary is still there and says so.
                ("Type", (if h.has_battery { 2u32 } else { 0 }).into()),
                ("PowerSupply", h.has_battery.into()),
                ("IsPresent", h.has_battery.into()),
                ("IsRechargeable", true.into()),
                ("Percentage", (if h.has_battery { h.battery } else { 0.0 }).into()),
                ("State", (if h.has_battery { state } else { 0 }).into()),
                ("Energy", left.into()),
                ("EnergyFull", full.into()),
                ("EnergyFullDesign", 52.0.into()),
                ("EnergyRate", (if state == 4 { 0.0 } else { 9.5 }).into()),
                ("TimeToEmpty", (if state == 2 { (left / 9.5 * 3600.0) as i64 } else { 0 }).into()),
                ("TimeToFull", (if state == 1 { ((full - left) / 9.5 * 3600.0) as i64 } else { 0 }).into()),
                ("Capacity", 96.0.into()),
                ("WarningLevel", 1u32.into()),
                ("IconName", text(icon(h))),
                ("NativePath", text(path.rsplit('_').next().unwrap_or(""))),
                ("Model", text("Pretend battery")),
                ("Vendor", text("quick-ricer")),
                ("Serial", text("")),
                ("UpdateTime", 1_790_000_000u64.into()),
            ]),
        )])
    };
    tree.insert(
        POWER.into(),
        Interfaces::from([(
            "org.freedesktop.UPower",
            Properties::from([
                ("OnBattery", (h.has_battery && !h.charging).into()),
                ("LidIsClosed", false.into()),
                ("LidIsPresent", true.into()),
                ("DaemonVersion", text("1.90.0")),
            ]),
        )]),
    );
    tree.insert(format!("{POWER}/devices/DisplayDevice"), device(""));
    if h.has_battery {
        tree.insert(format!("{POWER}/devices/battery_BAT0"), device("battery_BAT0"));
    }
    let modes: Vec<HashMap<String, Value>> = MODES
        .iter()
        .map(|m| HashMap::from([("Profile".to_string(), text(*m)), ("Driver".to_string(), text("pretend"))]))
        .collect();
    tree.insert(
        PROFILES.into(),
        Interfaces::from([(
            "org.freedesktop.UPower.PowerProfiles",
            Properties::from([
                ("ActiveProfile", text(MODES[h.profile as usize])),
                ("Profiles", modes.into()),
                ("PerformanceDegraded", text("")),
                ("ActiveProfileHolds", Vec::<HashMap<String, Value>>::new().into()),
            ]),
        )]),
    );
}

fn icon(h: &Hardware) -> String {
    let level = match h.battery {
        b if b < 10.0 => "empty",
        b if b < 25.0 => "caution",
        b if b < 50.0 => "low",
        b if b < 90.0 => "good",
        _ => "full",
    };
    format!("battery-{level}{}-symbolic", if h.charging { "-charging" } else { "" })
}

// ---- Wi-Fi

fn online(h: &Hardware) -> bool {
    h.has_wifi && h.wifi && h.connected
}

fn nearby(h: &Hardware) -> Vec<(String, u8, bool)> {
    if !h.has_wifi || !h.wifi {
        return vec![];
    }
    let own = (h.wifi_name.clone(), h.signal as u8, true);
    std::iter::once(own)
        .chain(NEARBY.iter().filter(|(n, ..)| *n != h.wifi_name).map(|(n, s, l)| (n.to_string(), *s, *l)))
        .collect()
}

fn settings(name: &str) -> HashMap<&'static str, HashMap<&'static str, Value<'static>>> {
    let uuid = format!("00000000-0000-4000-8000-{}", &key(name)[5..17]);
    HashMap::from([
        ("connection", HashMap::from([("id", text(name)), ("uuid", text(uuid)), ("type", text("802-11-wireless"))])),
        ("802-11-wireless", HashMap::from([("ssid", Value::from(name.as_bytes().to_vec())), ("mode", text("infrastructure"))])),
        ("802-11-wireless-security", HashMap::from([("key-mgmt", text("wpa-psk"))])),
    ])
}

fn network(h: &Hardware, tree: &mut Tree) {
    let own = &h.wifi_name;
    let none = || path("/");
    for (name, strength, locked) in nearby(h) {
        tree.insert(
            point(&name),
            Interfaces::from([(
                "org.freedesktop.NetworkManager.AccessPoint",
                Properties::from([
                    ("Ssid", Value::from(name.as_bytes().to_vec())),
                    ("Strength", strength.into()),
                    ("Flags", u32::from(locked).into()),
                    ("WpaFlags", 0u32.into()),
                    // Both ciphers are CCMP, and the key is a password.
                    ("RsnFlags", (if locked { 0x188u32 } else { 0 }).into()),
                    ("Mode", 2u32.into()),
                    ("Frequency", 5180u32.into()),
                    ("MaxBitrate", 540_000u32.into()),
                    ("HwAddress", text("02:00:00:00:01:00")),
                ]),
            )]),
        );
    }
    if h.wifi {
        tree.insert(
            saved(own),
            Interfaces::from([(
                "org.freedesktop.NetworkManager.Settings.Connection",
                Properties::from([("Unsaved", false.into()), ("Flags", 0u32.into()), ("Filename", text(""))]),
            )]),
        );
    }
    if online(h) {
        tree.insert(
            active(own),
            Interfaces::from([(
                "org.freedesktop.NetworkManager.Connection.Active",
                Properties::from([
                    ("Connection", path(saved(own)).into()),
                    ("State", 2u32.into()),
                    ("Id", text(own.as_str())),
                    ("Type", text("802-11-wireless")),
                    ("Default", true.into()),
                ]),
            )]),
        );
    }
    let state: u32 = if !h.wifi {
        20
    } else if h.connected {
        100
    } else {
        30
    };
    let connections: Vec<ObjectPath> = if h.wifi { vec![path(saved(own))] } else { vec![] };
    tree.insert(
        RADIO.into(),
        Interfaces::from([
            (
                "org.freedesktop.NetworkManager.Device",
                Properties::from([
                    ("DeviceType", 2u32.into()),
                    ("Interface", text("wlan0")),
                    ("HwAddress", text("02:00:00:00:00:10")),
                    ("Managed", true.into()),
                    ("Autoconnect", true.into()),
                    ("State", state.into()),
                    ("AvailableConnections", connections.into()),
                    ("ActiveConnection", if online(h) { path(active(own)) } else { none() }.into()),
                    ("InterfaceFlags", (if online(h) { 0x1_0003u32 } else { 1 }).into()),
                ]),
            ),
            (
                "org.freedesktop.NetworkManager.Device.Wireless",
                Properties::from([
                    ("HwAddress", text("02:00:00:00:00:10")),
                    ("Mode", 2u32.into()),
                    ("Bitrate", 540_000u32.into()),
                    ("LastScan", 1000i64.into()),
                    ("WirelessCapabilities", 0x7ffu32.into()),
                    ("ActiveAccessPoint", if online(h) { path(point(own)) } else { none() }.into()),
                ]),
            ),
        ]),
    );
}

// ---- Bluetooth

fn bluetooth(h: &Hardware, tree: &mut Tree) {
    tree.insert(
        ADAPTER.into(),
        Interfaces::from([(
            "org.bluez.Adapter1",
            Properties::from([
                ("Address", text("02:00:00:00:00:00")),
                ("Name", text("rice")),
                ("Alias", text("rice")),
                ("Powered", h.bluetooth.into()),
                ("PowerState", text(if h.bluetooth { "on" } else { "off" })),
                ("Discoverable", false.into()),
                ("DiscoverableTimeout", 180u32.into()),
                ("Discovering", false.into()),
                ("Pairable", true.into()),
                ("PairableTimeout", 0u32.into()),
            ]),
        )]),
    );
    for (at, address, name, icon, connected) in [
        (HEADPHONES, "02:00:00:00:00:01", "Test headphones", "audio-headphones", h.headphones),
        (KEYBOARD, "02:00:00:00:00:02", "Test keyboard", "input-keyboard", false),
    ] {
        tree.insert(
            at.into(),
            Interfaces::from([
                (
                    "org.bluez.Device1",
                    Properties::from([
                        ("Address", text(address)),
                        ("Name", text(name)),
                        ("Alias", text(name)),
                        ("Icon", text(icon)),
                        ("Connected", (connected && h.bluetooth).into()),
                        ("Paired", true.into()),
                        ("Bonded", true.into()),
                        ("Trusted", true.into()),
                        ("Blocked", false.into()),
                        ("WakeAllowed", false.into()),
                        ("Adapter", path(ADAPTER).into()),
                    ]),
                ),
                ("org.bluez.Battery1", Properties::from([("Percentage", 80u8.into())])),
            ]),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everything_that_is_named_exists() {
        for (wifi, connected) in [(true, true), (true, false), (false, true)] {
            let h = Hardware {
                wifi,
                connected,
                ..Default::default()
            };
            let tree = System.objects(&h);
            for (at, interfaces) in &tree {
                for value in interfaces.values().flat_map(|p| p.values()) {
                    if let Value::ObjectPath(to) = value {
                        assert!(to.as_str() == "/" || tree.contains_key(to.as_str()), "{at} names {to}, which is missing");
                    }
                }
            }
        }
    }

    #[test]
    fn missing_hardware_is_gone() {
        let h = Hardware {
            has_wifi: false,
            has_bluetooth: false,
            has_battery: false,
            ..Default::default()
        };
        let tree = System.objects(&h);
        assert!(!tree.keys().any(|p| p.contains("bluez") || p.contains("Devices/") || p.contains("BAT0")));
        assert!(tree.contains_key("/org/freedesktop/UPower/devices/DisplayDevice"));
    }
}
