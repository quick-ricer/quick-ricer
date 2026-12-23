# quick-ricer architecture

Milestones 1 and 2 are built, in [engine](../engine). The rest is a proposal.

## Decided in milestone 1

- **Our own compositor instead of labwc and wayvnc.** It is about 700 lines of Rust on top of Smithay. Pictures and input stay in one process, nothing extra has to be installed, and a click shows after 32 ms.
- **Drawn on the processor.** Programs share memory with the compositor, so Mesa draws in software and shader effects still work. A full-screen animation at 1920 × 1080 reaches 60 pictures a second. That also suits a server without a graphics card.
- **Pretend services in Rust instead of python-dbusmock.** One process in the sandbox describes every object from one set of values and announces the differences. Sound is a real PipeWire with a null sink and no session manager.
- **Only changed squares are sent**, uncompressed, over a WebSocket on this computer. A hosted version would need a video stream.
- **Hyprland configs** still need Hyprland itself. It could run nested, but it asks for graphics buffers that our compositor doesn't take yet.

## Scope

quick-ricer runs Quickshell configs and nothing else. A compositor is still needed underneath, because Quickshell draws its bars and panels as Wayland surfaces. Many configs also use the `Quickshell.Hyprland` module, so those need Hyprland itself.

## Shape

One engine, two front ends.

| Part | Job | Proposed choice |
| --- | --- | --- |
| Engine | Starts the sandbox, compositor, fake services and Quickshell | Rust library plus a `quick-ricer` command |
| Preview | Sends the sandbox's screen to the UI and input back | One stream, used by both apps |
| UI | Preview, fake hardware panel, activity log, editor | One web front end with CodeMirror |
| Linux app | Runs the engine locally | Tauri window around that front end |
| Web app | Runs the engine on a server, one sandbox per session | Same front end, hosted |

Both apps use the streamed preview so that there is only one preview path to build. Embedding a live Wayland compositor directly in the Linux app's window would be faster to respond, but it is a separate and harder project.

## Inside a sandbox

1. **Isolation.** Locally, `bubblewrap` with its own process, network and user namespaces, a temporary home folder, and the rice mounted read-only.
2. **Compositor.** labwc runs headless. Quickshell runs in it directly, or Hyprland runs nested inside it for configs that use `Quickshell.Hyprland`.
3. **Fake services.** Private D-Bus session and system buses carry mock UPower, NetworkManager, BlueZ and media player services. `python-dbusmock` is a starting point. Audio uses a private PipeWire with a null sink.
4. **Commands.** Stand-ins are mounted over `systemctl`, `nmcli`, `wpctl`, `hyprctl` and similar. Each one logs the call, then fakes it or refuses it. Mounting over the real path matters, because a changed `PATH` misses absolute paths.
5. **Preview.** `wayvnc` with noVNC for the first version. Move to WebRTC or WebCodecs if it feels slow.

The scan shown before a rice runs is only a hint. QML can build commands at runtime, so the sandbox is what protects the user, not the scan.

## Main risks

### 1. Hyprland without a graphics card

This is the biggest risk for the web app.

- Stock Hyprland's headless backend can't allocate buffers without a graphics device, so it exits at startup. [Report, Hyprland 0.57.2](https://github.com/MartinPTielemans/ilo/issues/2492)
- Nesting it in Sway fails too: Hyprland asks for version 6 of `xdg_wm_base` and Sway offers version 5. Nesting in headless labwc has worked, with a GPU render node. [Working example](https://github.com/ViktorJannicke/nix-manager/pull/4)
- Patches exist that run it entirely on the processor. They are unofficial. [aquamarine-swrender](https://github.com/timsonner/aquamarine-swrender)

### 2. Running strangers' code on our server

A rice can run any command. A plain container is not a strong enough boundary for a public service, so the web app needs a microVM or gVisor per session, no outbound network by default, and limits on time, memory and processor use.

This pulls against risk 1, because microVMs usually have no graphics card. **Proposed answer:** the first web version renders in software and supports Quickshell on labwc only. Configs that need Hyprland run in the Linux app until the patched route is proven.

### 3. Dependencies

Real rices expect fonts, icon themes, matugen and custom plugins. Start with one Arch-based image that holds the common ones, and report what is missing before running.

## Milestones

1. **Spike.** A script runs one widget in bubblewrap and labwc, viewed through noVNC. Measure input delay and software rendering speed.
2. **Fakes.** Battery, volume, network and notifications, controlled from the command line.
3. **Hyprland.** Nest it in labwc on a machine with a GPU. Try five public Quickshell configs and record what breaks.
4. **Linux app.** Wrap the front end around milestones 1 to 3.
5. **Web app.** Add the editor and per-session microVMs, on labwc only.

Milestone 1 decides the preview approach, so do it before any UI work.
