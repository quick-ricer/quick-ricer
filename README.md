# quick-ricer for VS Code

See your [Quickshell](https://quickshell.org) widgets and shells while you write them. The preview runs real QML next to your editor, so you don't need Quickshell, Hyprland or even Linux to work on a rice.

![A widget previewed beside its code](media/preview.png)

## Use it

Open a `.qml` file and press `Ctrl+Shift+V`, or the preview button at the top right of the editor.

- **Live:** it updates as you type, before you save. Errors show in the preview and in the Problems panel.
- **Shell or widget:** open `shell.qml` to see the whole screen, or any other file to see that widget alone.
- **Pretend hardware:** change the battery, volume, music, network, notifications and more from the panel on the right, and watch your widget react.
- **Wallpapers:** pick one, or choose a picture of your own.
- **Library:** run **quick-ricer: Open widget library** and click a widget to add it to your config.

Commands your config tries to run are never run. They are listed in the quick-ricer output.

## Settings

- `quickRicer.reloadDelay`: how long to wait after a key before reloading. 150 ms by default.
- `quickRicer.wallpaper`: the plain color behind the preview.
- `quickRicer.ignore`: files to leave out.

## Limits

- Quickshell's modules are stand-ins that follow the 0.3.2 API. Modules without one don't load yet, and a widget can still behave differently in the real thing.
- The preview uses Qt 6.8.

## Build it

```sh
npm install
npm run package                                      # makes quick-ricer-0.1.0.vsix
code --install-extension quick-ricer-0.1.0.vsix
```

`webview/shared`, `webview/runtime`, `webview/library` and `webview/wallpapers` are copied from the [web app](https://github.com/quick-ricer/quick-ricer) with `npm run sync -- ../quick-ricer/web`. Change them there.

How it stays light: one Qt instance runs for the whole session, only changed files are sent to it, the stand-ins are compiled once, and drawing stops while the tab is hidden. `vite.config.mts` changes one line of qmlbox so its scripts can load inside VS Code.

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [qmlbox](https://github.com/OminduD/qmlbox) by OminduD, which runs real Qt Quick in a browser. GPL-3.0-only.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

GPL-3.0-only, because the extension includes qmlbox. The widgets in the library are MIT.
