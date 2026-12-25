# quick-ricer web app

A code editor and live preview for Quickshell configs. The preview runs real QML in the browser, using Qt compiled to WebAssembly and stand-ins for Quickshell's modules.

```sh
npm install      # once, in the folder above
npm run dev      # http://localhost:5173
npm run build    # static files in dist/, for any web host
```

There is no server. Projects and wallpapers are kept in the browser, or in a folder on your computer when you open one in a Chromium browser.

## Where things are

- `src/engine.ts`: keeps one Qt running, loads projects into it, and reports errors, commands and hardware changes
- `src/qml.ts`: reads QML structure for the outline, the inspector and the command list
- `src/themes.ts`: the editor themes. Each one is a line of colors, and the rest is worked out from it
- `src/Library.tsx`: the widget library and the live widget page
- `src/store.ts`: projects, files, wallpapers and settings
- `src/actions.ts`: every command, shared by the menus, shortcuts and command palette
- `../runtime/`: the stand-ins for Quickshell's modules, and `Host.qml`, which shows a shell or a single widget
- `../library/widgets/`: the widgets, MIT licensed
- `samples/`: the configs under Open a sample

The VS Code extension builds from the same `src/engine.ts`, `src/qml.ts`, `../runtime/` and `../wallpapers/`. The MCP server uses the same `../runtime/` and `../library/widgets/`.

## Why it stays fast

- One Qt instance lives as long as the page. A reload writes only the files that changed, and Qt reuses its compiled copy of the stand-ins.
- The preview stops drawing while the library covers it, and is stretched instead of redrawn while a panel slides.
- Qt starts downloading while you look through the library, unless the browser is set to save data.
- The editor hands its text to the rest of the app in a pause between keys, so typing doesn't redraw the panels.

## What the preview can't do

- Modules without a stand-in fail to load. There are stand-ins for the core module, Io, Wayland (partly), Hyprland, Networking, Bluetooth, Widgets, and the Mpris, Notifications, Pipewire, SystemTray and UPower services.
- Commands never run. They are listed as blocked, and a `Process` ends with exit code 1 and no output. `FileView` knows a few files in `/proc` and nothing else.
- `PanelWindow` anchors are renamed to `edges` when a file loads, because QML can't redefine `anchors`. Your files aren't changed.
- It uses Qt 6.8, so newer Qt features won't work.
- The stand-ins follow the Quickshell 0.3.2 API and the library's widgets look the same in a real one, but other configs can still behave differently there.

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [qmlbox](https://github.com/OminduD/qmlbox) by OminduD, which runs real Qt Quick in a browser. GPL-3.0-only.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [CodeMirror](https://codemirror.net) by Marijn Haverbeke and contributors, [React](https://react.dev), [Zustand](https://github.com/pmndrs/zustand), [fflate](https://github.com/101arrowz/fflate) by Arjun Barrett and [Vite](https://vite.dev).
- [Lucide](https://lucide.dev) icons.
- Theme colors: [Catppuccin](https://catppuccin.com), [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme) by enkia, [Monokai](https://monokai.pro) by Wimer Hazenberg, One Dark by the Atom team, [Dracula](https://draculatheme.com), [Nord](https://www.nordtheme.com) by Sven Greb, [Gruvbox](https://github.com/morhetz/gruvbox) by Pavel Pertsev, [Rosé Pine](https://rosepinetheme.com), [Everforest](https://github.com/sainnhe/everforest) by Sainnhe Park and [Solarized](https://ethanschoonover.com/solarized) by Ethan Schoonover. Some shades were adjusted so text stays readable.
- [Nothing](https://nothing.tech), whose dot-matrix look and light strips inspired some of the widgets. None of its fonts or artwork are used.
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.
- [JetBrains Mono](https://www.jetbrains.com/lp/mono) by JetBrains, SIL Open Font License.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

GPL-3.0-only, because the app includes qmlbox. The widgets and the stand-ins are MIT.
