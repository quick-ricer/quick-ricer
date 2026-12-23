# quick-ricer

Design and preview [Quickshell](https://quickshell.org) widgets and full rices without installing them.

**Try it at [quick-ricer.vercel.app](https://quick-ricer.vercel.app).**

It is a code editor next to a live preview. Real QML runs in the browser, with stand-ins for Quickshell's modules, so you can change the battery, volume, music, network and notifications and see how a widget reacts. Commands that a config tries to run are listed and never run. There is a library of 18 widgets to start from.

The code is in [web](web), which also explains how it works and what the preview can't do.

It only runs Quickshell configs. Waybar, eww, AGS and other bars are out of scope.

## Also

- [VS Code extension](https://github.com/quick-ricer/vscode): the same preview beside your own files
- [MCP server](https://github.com/quick-ricer/mcp): lets AI agents design, preview and test widgets
- [Widget library](https://github.com/quick-ricer/library): the widgets, to copy into your config

## License

GPL-3.0-only, because the web app includes [qmlbox](https://github.com/OminduD/qmlbox). The widgets in `web/library` are MIT. Fonts are under the SIL Open Font License. Both texts are in `web/licenses`.
