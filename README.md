# quick-ricer

Design and preview [Quickshell](https://quickshell.org) widgets and full rices without installing them.

**Try it at [quick-ricer.vercel.app](https://quick-ricer.vercel.app).**

It is a code editor next to a live preview. Real QML runs in the browser, with stand-ins for Quickshell's modules, so you can change the battery, volume, music, network and notifications and see how a widget reacts. Commands that a config tries to run are listed and never run. There is a library of widgets to start from.

It only runs Quickshell configs. Waybar, eww, AGS and other bars are out of scope.

## What is here

| Folder | What it is | License |
| --- | --- | --- |
| [web](web) | The web app. Its README also explains how the preview works and what it can't do | GPL-3.0-only |
| [vscode](vscode) | The VS Code extension: the same preview beside your own files | GPL-3.0-only |
| [library](library) | The widgets, to copy into your config | MIT |
| [mcp](mcp) | A server that lets AI agents design, preview and test widgets | MIT |
| [runtime](runtime) | The stand-ins for Quickshell's modules, used by all of the above | MIT |
| [wallpapers](wallpapers) | Pictures to put behind the preview | GPL-3.0-only |
| [tools](tools) | Browser checks, a typing benchmark, and a check in real Quickshell | GPL-3.0-only |

## Work on it

```sh
npm install
npm run dev          # the web app, at http://localhost:5173
npm run build        # the web app as static files, in web/dist
npm run extension    # the VS Code extension, as a .vsix in vscode/
```

The library and the MCP server are Python and explain their own setup.

## License

The web app and extension are GPL-3.0-only, because they include [qmlbox](https://github.com/OminduD/qmlbox). The widgets, the stand-ins and the MCP server are MIT. Fonts are under the SIL Open Font License. The texts are in [licenses](licenses).
