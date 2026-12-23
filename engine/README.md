# quick-ricer engine

Runs a Quickshell rice in a sandbox on Linux and shows it in a browser tab. Written in Rust.

```sh
cargo build --release
target/release/quick-ricer run ~/.config/quickshell
target/release/quick-ricer picture ../web/samples/dunes-shell dunes.png --size 1920x1080
```

It needs [Quickshell](https://quickshell.org), [bubblewrap](https://github.com/containers/bubblewrap) and `dbus-run-session`. It brings its own screen, so no other compositor has to be installed. Building needs the development files of `libxkbcommon`.

Quickshell reloads a rice by itself when a file in it changes, so you can edit while it runs.

## How it works

- `src/screen.rs`: a small Wayland compositor made with [Smithay](https://github.com/Smithay/smithay). It has panels, windows, popups, mouse and keyboard, and keeps the picture in memory
- `src/sandbox.rs`: starts Quickshell in bubblewrap, and stands in for commands such as `systemctl`
- `src/web.rs` and `src/page.html`: the browser tab. Only squares that changed are sent
- `src/main.rs`: the command line

## What a rice can reach

It can read the system's programs, your fonts and icons, and its own folder. It gets an empty home folder that is gone afterwards. It has no network, no sound, no D-Bus but its own, and can't see your files or programs. `cargo test` loads a rice that tries.

About 40 commands that act on a computer are replaced. Each call is listed as blocked and fails. Other programs run inside the sandbox and aren't listed.

This keeps a rice away from your desktop. It is not strong enough to run strangers' code on a public server: there is no system call filter and no limit on memory or processor time. `--graphics` also hands over the graphics card.

The page is served to this computer only, at an address with a secret in it.

## Measured

On an Intel laptop with 16 threads, 1920 × 1080, drawn without the graphics card, on 2026-12-23:

| | |
| --- | --- |
| Click to changed picture in the browser | 32 ms, 36 ms at worst |
| Still rice | 0% of a core |
| Full-screen animation | 60 pictures a second. The engine takes a third of a core, Quickshell 2.4 cores |

## Not there yet

- Pretend battery, sound, network, music, tray and notifications. Widgets show their empty state
- `Quickshell.Hyprland`, screen capture and session lock
- Screens with a scale other than 1, and more than one screen
- The web app's editor around it, and a window of its own

## License

GPL-3.0-only, like the web app.
