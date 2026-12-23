# quick-ricer

Try a Quickshell widget or a full Quickshell rice without installing it.

quick-ricer runs a rice inside a sandboxed desktop. The rice gets a fake battery, fake speakers, a fake network and an empty home folder, and you change those values to see how it reacts. Anything that would touch your real machine is blocked or faked, and logged.

There are two ways to use it:

- **Linux app:** open a folder or a git address and run it locally.
- **Web app:** the same preview next to a code editor, with nothing to install.

It only runs Quickshell configs. Waybar, eww, AGS and other bars are out of scope.

## Status

- **Web app:** works. Real QML runs in the browser with stand-ins for Quickshell's modules. See [web](web)
- **Linux app:** the engine works from the command line. It runs a rice in real Quickshell, in a sandbox, and shows it live in a browser tab. The battery, sound, network, music, tray and notifications in there are pretend, and you change them in a panel. An app window is next. See [engine](engine)

Try it at [quick-ricer.vercel.app](https://quick-ricer.vercel.app).

There is also a [VS Code extension](https://github.com/quick-ricer/vscode), an [MCP server](https://github.com/quick-ricer/mcp) for AI agents and a [widget library](https://github.com/quick-ricer/library).

[Architecture](docs/architecture.md)

## License

GPL-3.0-only, because the web app includes [qmlbox](https://github.com/OminduD/qmlbox). The widgets in `web/library` are MIT. Fonts are under the SIL Open Font License. Both texts are in `web/licenses`.
