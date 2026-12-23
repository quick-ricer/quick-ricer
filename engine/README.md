# quick-ricer engine

Runs a Quickshell rice in a sandbox on Linux and shows it in a browser tab. Written in Rust.

Download it from [Releases](https://github.com/quick-ricer/quick-ricer/releases), or build it:

```sh
cargo build --release
target/release/quick-ricer run ~/.config/quickshell
target/release/quick-ricer picture ../web/samples/dunes-shell dunes.png --size 1920x1080
```

It needs [Quickshell](https://quickshell.org), [bubblewrap](https://github.com/containers/bubblewrap) and `dbus-daemon`, and PipeWire for the pretend sound. It brings its own screen, so no other compositor has to be installed. Building needs the development files of `libxkbcommon`.

Quickshell reloads a rice by itself when a file in it changes, so you can edit while it runs.

## Pretend hardware

The rice gets a battery, power modes, speakers and a microphone, Wi-Fi, Bluetooth headphones, a music player, tray icons and notifications. Change them in the panel on the right, or from the start:

```sh
target/release/quick-ricer run <folder> --set battery=4 --set hasWifi=false --set "title=A long title"
```

The names are `hasBattery battery charging hasSpeakers volume muted hasPlayer playing title artist hasWifi wifi connected wifiName signal hasBluetooth bluetooth headphones profile trayIcons notifications notifyTitle notifyBody notifyUrgent`.

It goes both ways. When the rice turns Wi-Fi off, pauses the music or runs `wpctl set-volume`, the panel follows.

## How it works

- `src/screen.rs`: a small Wayland compositor made with [Smithay](https://github.com/Smithay/smithay). It has panels, windows, popups, mouse and keyboard, and keeps the picture in memory
- `src/sandbox.rs`: starts Quickshell in bubblewrap, and stands in for commands such as `systemctl`
- `src/inside/`: runs in the sandbox before the rice. It starts a private D-Bus and PipeWire, and answers as UPower, NetworkManager, BlueZ, a music player and tray icons. Each service is worked out from one description of the hardware, and only what changed is announced
- `src/web.rs` and `src/page.html`: the browser tab. Only squares that changed are sent
- `src/main.rs`: the command line

## What a rice can reach

It can read the system's programs, your fonts and icons, and its own folder. It gets an empty home folder that is gone afterwards. It has no network, and the D-Bus and sound server it finds are pretend ones of its own. It can't see your files or programs. `cargo test` loads a rice that tries.

About 40 commands that act on a computer are replaced. Each call is listed as blocked and fails. `wpctl`, `playerctl`, `notify-send` and `upower` are listed and do run, because they only reach the pretend hardware. Other programs run inside the sandbox and aren't listed.

This keeps a rice away from your desktop. It is not strong enough to run strangers' code on a public server: there is no system call filter and no limit on memory or processor time. `--graphics` also hands over the graphics card.

The page is served to this computer only, at an address with a secret in it.

## Measured

On an Intel laptop with 16 threads, 1920 × 1080, drawn without the graphics card, on 2026-12-23:

| | |
| --- | --- |
| Click to changed picture in the browser | 32 ms, 36 ms at worst |
| Still rice, with all the pretend services | 0% of a core |
| Full-screen animation | 60 pictures a second. The engine takes a third of a core, Quickshell 2.4 cores |

## Not there yet

- Pretend processor and memory use. Those are this computer's own
- `nmcli` and `bluetoothctl`, which are still blocked
- `Quickshell.Hyprland`, screen capture and session lock
- Screens with a scale other than 1, and more than one screen
- The web app's editor around it, and a window of its own

## License

GPL-3.0-only, like the web app.
