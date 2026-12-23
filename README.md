# quick-ricer: Quickshell preview

See your [Quickshell](https://quickshell.org) widgets and shells while you write them. Real QML runs beside your code, so you don't need Quickshell, Hyprland or even Linux to work on a rice.

![Changing a color and the battery level, and the widget following](media/live.gif)

## Start

1. Open a `.qml` file.
2. Press `Ctrl+Shift+V` (`Cmd+Shift+V` on a Mac), or the preview button at the top right of the editor.

No config yet? Run **quick-ricer: Open widget library** from the Command Palette and click a widget.

## What it does

- **Updates as you type**, before you save. Errors show in the preview and in the Problems panel.
- **Whole shells and single widgets.** Open `shell.qml` to see the full screen, or any other file to see that widget alone.
- **Pretend hardware.** Change the battery, volume, music, network, notifications and more, and watch your widget react.
- **Nothing runs on your computer.** Commands your config tries to run are listed in the output, not run.
- **Zoom, screen sizes and wallpapers**, including a picture of your own.

![A whole shell with its bar, panels and clocks](media/shell.png)

## Widget library

18 widgets to use or take apart: clocks, music, volume, notifications, a launcher, a power menu and more. They are MIT licensed.

![The widget library](media/library.png)

## Settings

| Setting | |
| --- | --- |
| `quickRicer.reloadDelay` | How long to wait after a key before reloading. 150 ms by default |
| `quickRicer.wallpaper` | The plain color behind the preview |
| `quickRicer.ignore` | Files to leave out |

## Good to know

- Quickshell's modules are stand-ins that follow the 0.3.2 API. Ones without a stand-in don't load yet, and a widget can still behave differently in the real thing.
- The preview uses Qt 6.8.
- This is not an official Quickshell project.

Something broken or missing? [Open an issue](https://github.com/quick-ricer/vscode/issues). To build it yourself, see [CONTRIBUTING.md](https://github.com/quick-ricer/vscode/blob/main/CONTRIBUTING.md). There is also a [web version](https://quick-ricer.vercel.app).

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [qmlbox](https://github.com/OminduD/qmlbox) by OminduD, which runs real Qt Quick in a browser. GPL-3.0-only.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

GPL-3.0-only, because the extension includes qmlbox. The widgets in the library are MIT.
