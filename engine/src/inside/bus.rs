//! Puts a tree of objects on D-Bus and keeps it up to date.
//!
//! Services describe their objects as plain data. When the hardware changes the description is made again, and
//! only the differences are announced.

use std::{
    collections::{BTreeMap, HashMap},
    sync::{Arc, Mutex},
    thread,
};

use zbus::{
    blocking::{Connection, MessageIterator},
    message::Type,
    zvariant::{ObjectPath, Value},
};

use super::{Hardware, World, newest};

pub type Properties = BTreeMap<&'static str, Value<'static>>;
pub type Interfaces = BTreeMap<&'static str, Properties>;
pub type Tree = BTreeMap<String, Interfaces>;

pub fn text(value: impl Into<String>) -> Value<'static> {
    Value::from(value.into())
}
pub fn path(value: impl Into<String>) -> ObjectPath<'static> {
    ObjectPath::try_from(value.into()).expect("paths are made of letters and digits")
}

/// One set of services on one connection.
pub trait Service: Send + Sync + 'static {
    fn objects(&self, hardware: &Hardware) -> Tree;
    /// A program sets a property.
    fn set(&self, _at: &str, _property: &str, _value: &Value<'_>, _hardware: &mut Hardware) {}
    /// A program calls a method. Answers through `call` and returns true, or returns false if there is none.
    fn call(&self, _call: &Call<'_>) -> zbus::Result<bool> {
        Ok(false)
    }
    /// Values that change all the time, which are only told when asked for.
    fn live(&self, _interface: &str, _hardware: &Hardware) -> Properties {
        Properties::new()
    }
    /// After objects or properties changed, for signals of its own.
    fn announce(&self, _bus: &Connection, _change: &Change<'_>) -> zbus::Result<()> {
        Ok(())
    }
}

pub enum Change<'a> {
    Added(&'a str, &'a Interfaces),
    Removed(&'a str, &'a Interfaces),
    Set(&'a str, &'a str, &'a BTreeMap<&'a str, &'a Value<'static>>),
}

pub struct Call<'a> {
    pub world: &'a World,
    pub at: &'a str,
    pub interface: &'a str,
    pub member: &'a str,
    pub message: &'a zbus::Message,
    pub bus: &'a Connection,
}
impl Call<'_> {
    pub fn reply(&self, body: &(impl serde::Serialize + zbus::zvariant::DynamicType)) -> zbus::Result<bool> {
        self.bus.reply(&self.message.header(), body)?;
        Ok(true)
    }
    pub fn argument<T: for<'d> serde::Deserialize<'d> + zbus::zvariant::Type>(&self) -> zbus::Result<T> {
        self.message.body().deserialize()
    }
}

/// Answers for a service until the connection closes.
pub fn serve(bus: Connection, world: &Arc<World>, service: impl Service) -> Arc<Mutex<Tree>> {
    let service = Arc::new(service);
    let changes = world.listen();
    let tree = Arc::new(Mutex::new(service.objects(&world.now())));
    {
        let (bus, tree, service) = (bus.clone(), tree.clone(), service.clone());
        thread::spawn(move || {
            while let Some(hardware) = newest(&changes) {
                let new = service.objects(&hardware);
                let old = std::mem::replace(&mut *tree.lock().unwrap(), new);
                if bus.is_closed() || tell(&bus, &*service, &old, &tree.lock().unwrap()).is_err() {
                    return;
                }
            }
        });
    }
    let (world, shared) = (world.clone(), tree.clone());
    let messages = MessageIterator::from(&bus);
    thread::spawn(move || {
        for message in messages.flatten() {
            if message.message_type() == Type::MethodCall {
                // A program that asks for something odd gets an error, and the next one is still answered.
                let _ = answer(&bus, &*service, &world, &tree, &message);
            }
        }
    });
    shared
}

/// Announces what differs between two descriptions. New objects come first, because properties may name them.
fn tell(bus: &Connection, service: &dyn Service, old: &Tree, new: &Tree) -> zbus::Result<()> {
    for (at, interfaces) in new.iter().filter(|(at, _)| !old.contains_key(*at)) {
        service.announce(bus, &Change::Added(at, interfaces))?;
    }
    for (at, interfaces) in new {
        let Some(before) = old.get(at) else { continue };
        for (interface, properties) in interfaces {
            let Some(before) = before.get(interface) else { continue };
            let changed: BTreeMap<&str, &Value> = properties.iter().filter(|(k, v)| before.get(*k) != Some(*v)).map(|(k, v)| (*k, v)).collect();
            if !changed.is_empty() {
                let nothing: [&str; 0] = [];
                bus.emit_signal(None::<&str>, at.as_str(), "org.freedesktop.DBus.Properties", "PropertiesChanged", &(interface, &changed, &nothing[..]))?;
                service.announce(bus, &Change::Set(at, interface, &changed))?;
            }
        }
    }
    for (at, interfaces) in old.iter().filter(|(at, _)| !new.contains_key(*at)) {
        service.announce(bus, &Change::Removed(at, interfaces))?;
    }
    Ok(())
}

fn answer(bus: &Connection, service: &dyn Service, world: &World, tree: &Mutex<Tree>, message: &zbus::Message) -> zbus::Result<()> {
    let header = message.header();
    let at = header.path().map_or("", |p| p.as_str());
    let interface = header.interface().map_or("", |i| i.as_str());
    let member = header.member().map_or("", |m| m.as_str());
    let missing = |what: &str| bus.reply_error(&header, "org.freedesktop.DBus.Error.UnknownObject", &format!("There is no {what} here."));
    match (interface, member) {
        ("org.freedesktop.DBus.Peer", "Ping") => bus.reply(&header, &()),
        ("org.freedesktop.DBus.Introspectable", "Introspect") => bus.reply(&header, &describe(&tree.lock().unwrap(), at)),
        ("org.freedesktop.DBus.ObjectManager", "GetManagedObjects") if at == "/" => {
            let tree = tree.lock().unwrap();
            let all: HashMap<ObjectPath, &Interfaces> = tree.iter().filter(|(p, _)| *p != "/").map(|(p, i)| (path(p.as_str()), i)).collect();
            bus.reply(&header, &all)
        }
        ("org.freedesktop.DBus.Properties", "GetAll") => {
            let body = message.body();
            let wanted: &str = body.deserialize()?;
            let live = service.live(wanted, &world.now());
            let tree = tree.lock().unwrap();
            let Some(properties) = tree.get(at).and_then(|i| i.get(wanted)) else { return missing(wanted) };
            bus.reply(&header, &properties.iter().chain(&live).collect::<HashMap<_, _>>())
        }
        ("org.freedesktop.DBus.Properties", "Get") => {
            let body = message.body();
            let (wanted, name): (&str, &str) = body.deserialize()?;
            let live = service.live(wanted, &world.now());
            let tree = tree.lock().unwrap();
            match live.get(name).or_else(|| tree.get(at)?.get(wanted)?.get(name)) {
                Some(value) => bus.reply(&header, value),
                None => missing(name),
            }
        }
        ("org.freedesktop.DBus.Properties", "Set") => {
            let body = message.body();
            let (_, name, value): (&str, &str, Value) = body.deserialize()?;
            bus.reply(&header, &())?;
            world.change(|h| service.set(at, name, &value, h));
            Ok(())
        }
        _ => {
            if service.call(&Call {
                world,
                at,
                interface,
                member,
                message,
                bus,
            })? {
                Ok(())
            } else {
                bus.reply_error(&header, "org.freedesktop.DBus.Error.UnknownMethod", &format!("{member} does nothing here."))
            }
        }
    }
}

/// The XML that some programs read before they use an object.
fn describe(tree: &Tree, at: &str) -> String {
    let mut xml = String::from("<node>");
    for (interface, properties) in tree.get(at).into_iter().flatten() {
        xml += &format!("<interface name=\"{interface}\">");
        for (name, value) in properties {
            xml += &format!("<property name=\"{name}\" type=\"{}\" access=\"readwrite\"/>", value.value_signature());
        }
        xml += "</interface>";
    }
    xml + "</node>"
}
