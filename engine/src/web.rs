//! Shows the screen in a browser tab and passes mouse and keys back.
//!
//! Only this computer can connect, and only with the address that is printed: it holds a secret, so another
//! website or another user can't watch the preview or click in it.

use std::{
    io::{self, Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicUsize, Ordering},
        mpsc,
    },
    thread,
    time::Duration,
};

use serde_json::{Value, json};
use smithay::reexports::calloop::channel::Sender;
use tungstenite::{Message, WebSocket, protocol::Role};

use crate::screen::{Input, Picture, Shared, TILE};

const PAGE: &str = include_str!("page.html");
const LOGO: &str = include_str!("../../web/src/logo.svg");
/// Left, middle, right, back and forward, as Linux numbers them.
const BUTTONS: [u32; 5] = [0x110, 0x112, 0x111, 0x113, 0x114];

pub struct Site {
    pub shared: Arc<Shared>,
    pub input: Sender<Input>,
    pub control: mpsc::Sender<String>,
    pub name: String,
    secret: String,
    port: u16,
    watching: AtomicUsize,
}

/// Starts serving in the background and returns the address to open.
pub fn serve(shared: Arc<Shared>, input: Sender<Input>, control: mpsc::Sender<String>, name: String, port: u16) -> io::Result<String> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port))?;
    let port = listener.local_addr()?.port();
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(io::Error::other)?;
    let secret = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
    let address = format!("http://127.0.0.1:{port}/{secret}/");
    let site = Arc::new(Site {
        shared,
        input,
        control,
        name,
        secret,
        port,
        watching: AtomicUsize::new(0),
    });
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let site = site.clone();
            thread::spawn(move || drop(site.answer(stream)));
        }
    });
    Ok(address)
}

impl Site {
    fn answer(&self, mut stream: TcpStream) -> io::Result<()> {
        stream.set_nodelay(true)?;
        stream.set_read_timeout(Some(Duration::from_secs(10)))?;
        let mut head = vec![];
        let mut chunk = [0; 1024];
        while !head.windows(4).any(|w| w == b"\r\n\r\n") {
            let n = stream.read(&mut chunk)?;
            if n == 0 || head.len() > 16_384 {
                return Ok(());
            }
            head.extend_from_slice(&chunk[..n]);
        }
        let head = String::from_utf8_lossy(&head).into_owned();
        let path = head.split(' ').nth(1).unwrap_or("");
        let header = |name: &str| {
            head.lines()
                .skip(1)
                .filter_map(|l| l.split_once(':'))
                .find(|(k, _)| k.eq_ignore_ascii_case(name))
                .map(|(_, v)| v.trim())
        };
        // A page elsewhere could point its own name at 127.0.0.1, so the name has to be ours too.
        let host = header("Host").unwrap_or("");
        let ours = [format!("127.0.0.1:{}", self.port), format!("localhost:{}", self.port)];
        let inside = path.strip_prefix('/').and_then(|p| p.strip_prefix(self.secret.as_str()));
        if !head.starts_with("GET ") || !ours.iter().any(|h| h == host) {
            return send(&mut stream, "403 Forbidden", "text/plain", "");
        }
        match inside {
            Some("/") => {
                let page = PAGE.replace("{{name}}", &escape(&self.name)).replace("{{logo}}", LOGO);
                send(&mut stream, "200 OK", "text/html; charset=utf-8", &page)
            }
            Some("/live") if header("Origin").is_some_and(|o| ours.iter().any(|h| o == format!("http://{h}"))) => {
                let Some(key) = header("Sec-WebSocket-Key") else {
                    return send(&mut stream, "400 Bad Request", "text/plain", "");
                };
                let accept = tungstenite::handshake::derive_accept_key(key.as_bytes());
                write!(
                    stream,
                    "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
                )?;
                stream.set_read_timeout(None)?;
                self.watch(stream)
            }
            _ => send(&mut stream, "404 Not Found", "text/plain", ""),
        }
    }

    /// One thread sends pictures while this one listens.
    fn watch(&self, stream: TcpStream) -> io::Result<()> {
        // The browser says when it has shown a picture. Until then newer ones replace each other here,
        // so a slow tab sees fewer pictures instead of late ones.
        let ready = Arc::new(AtomicBool::new(true));
        let open = Arc::new(AtomicBool::new(true));
        let writer = {
            let (shared, ready, open, stream) = (self.shared.clone(), ready.clone(), open.clone(), stream.try_clone()?);
            thread::spawn(move || feed(shared, ready, open, WebSocket::from_raw_socket(stream, Role::Server, None)))
        };
        self.watching.fetch_add(1, Ordering::SeqCst);
        let mut socket = WebSocket::from_raw_socket(stream, Role::Server, None);
        while let Ok(message) = socket.read() {
            let Message::Text(text) = message else { if message.is_close() { break } else { continue } };
            let Ok(Value::Array(m)) = serde_json::from_str(&text) else { continue };
            let number = |n: usize| m.get(n).and_then(Value::as_f64).filter(|v| v.is_finite()).unwrap_or(0.0);
            let down = m.get(2).and_then(Value::as_bool).unwrap_or(false);
            let input = match m.first().and_then(Value::as_str) {
                Some("shown") => {
                    let _picture = self.shared.picture.lock().unwrap();
                    ready.store(true, Ordering::SeqCst);
                    self.shared.changed.notify_all();
                    continue;
                }
                Some("move") => Input::Move(number(1), number(2)),
                Some("leave") => Input::Leave,
                Some("button") => match BUTTONS.get(number(1) as usize) {
                    Some(&b) => Input::Button(b, down),
                    None => continue,
                },
                Some("wheel") => Input::Wheel(number(1).clamp(-2000.0, 2000.0), number(2).clamp(-2000.0, 2000.0)),
                Some("key") if (1.0..=247.0).contains(&number(1)) => Input::Key(number(1) as u32, down),
                Some("release") => Input::Release,
                Some("set") if m.get(1).is_some_and(Value::is_object) => {
                    let _ = self.control.send(m[1].to_string());
                    continue;
                }
                _ => continue,
            };
            if self.input.send(input).is_err() {
                break;
            }
        }
        {
            let _picture = self.shared.picture.lock().unwrap();
            open.store(false, Ordering::SeqCst);
            self.shared.changed.notify_all();
        }
        let _ = writer.join();
        if self.watching.fetch_sub(1, Ordering::SeqCst) == 1 {
            let _ = self.input.send(Input::Release);
        }
        Ok(())
    }
}

fn feed(shared: Arc<Shared>, ready: Arc<AtomicBool>, open: Arc<AtomicBool>, mut socket: WebSocket<TcpStream>) {
    let (mut seen, mut told, mut cursor, mut hardware) = (0, 0, String::new(), String::new());
    let mut first = true;
    loop {
        let mut texts = vec![];
        let mut bytes = None;
        {
            let mut picture = shared.picture.lock().unwrap();
            loop {
                if !open.load(Ordering::SeqCst) {
                    return;
                }
                if first {
                    first = false;
                    texts.push(json!(["size", picture.width, picture.height]).to_string());
                }
                if picture.cursor != cursor {
                    cursor = picture.cursor.clone();
                    texts.push(json!(["cursor", cursor]).to_string());
                }
                if picture.hardware != hardware {
                    hardware = picture.hardware.clone();
                    texts.push(format!("[\"hardware\",{hardware}]"));
                }
                let events = &picture.events;
                texts.extend(events.since(told).cloned());
                told = events.end();
                if picture.version > seen && ready.swap(false, Ordering::SeqCst) {
                    bytes = Some(pack(&picture, seen));
                    seen = picture.version;
                }
                if bytes.is_some() || !texts.is_empty() {
                    break;
                }
                picture = shared.changed.wait(picture).unwrap();
            }
        }
        for text in texts {
            if socket.write(Message::text(text)).is_err() {
                return;
            }
        }
        if let Some(bytes) = bytes
            && socket.write(Message::binary(bytes)).is_err()
        {
            return;
        }
        if socket.flush().is_err() {
            return;
        }
    }
}

/// The squares that changed since `seen`, joined along each row: x, y, width, height, then the pixels.
fn pack(picture: &Picture, seen: u64) -> Vec<u8> {
    let across = picture.width.div_ceil(TILE);
    let mut out = vec![];
    for ty in 0..picture.height.div_ceil(TILE) {
        let mut tx = 0;
        while tx < across {
            let from = tx;
            while tx < across && picture.tiles[ty * across + tx] > seen {
                tx += 1;
            }
            if tx == from {
                tx += 1;
                continue;
            }
            let (x, y) = (from * TILE, ty * TILE);
            let (w, h) = ((tx * TILE).min(picture.width) - x, TILE.min(picture.height - y));
            for n in [x, y, w, h] {
                out.extend_from_slice(&(n as u16).to_le_bytes());
            }
            for row in y..y + h {
                out.extend_from_slice(&picture.pixels[(row * picture.width + x) * 4..][..w * 4]);
            }
        }
    }
    out
}

fn send(stream: &mut TcpStream, status: &str, kind: &str, body: &str) -> io::Result<()> {
    write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

#[cfg(test)]
mod tests {
    use super::pack;
    use crate::screen::{Shared, TILE};

    #[test]
    fn only_changed_squares_are_sent() {
        let shared = Shared::new(TILE * 3 + 10, TILE + 5);
        let mut picture = shared.picture.lock().unwrap();
        assert!(pack(&picture, 0).is_empty());
        // Two next to each other on the first row, and the short corner.
        for tile in [1, 2, 7] {
            picture.tiles[tile] = 4;
        }
        let sent = pack(&picture, 3);
        let area = TILE * 2 * TILE + 10 * 5;
        assert_eq!(sent.len(), 2 * 8 + area * 4);
        assert_eq!(&sent[..8], &[TILE as u8, 0, 0, 0, (TILE * 2) as u8, 0, TILE as u8, 0]);
        assert!(pack(&picture, 4).is_empty());
    }
}
