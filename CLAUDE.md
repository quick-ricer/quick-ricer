# quick-ricer

Preview and build Quickshell (QML) widgets and shells without installing them. One public repository, `shrey715/quick-ricer`.

| Folder | What it is |
| --- | --- |
| `web/` | The web app (React, TypeScript, Vite, CodeMirror 6). The widget library is its first page |
| `vscode/` | The VS Code extension: only the preview, no library |
| `library/` | The widgets, their manifests and the tool that checks them (Python, PySide6) |
| `mcp/` | The MCP server for AI agents (Python, MCP SDK 2.x, PySide6) |
| `runtime/` | The stand-ins for Quickshell's modules |
| `wallpapers/`, `licenses/`, `logo/` | Shared files |
| `tools/` | Checks that need a browser or a real Quickshell |

## One source

There are no copies to keep in step.

- `runtime/` is read by the web app, the extension, the MCP server and `library/tools/library.py`
- `library/widgets/` is read by the web app and the MCP server
- The extension builds from `web/src/engine.ts` and `web/src/qml.ts`
- `library.py` loads widgets with `mcp/src/quick_ricer_mcp/sandbox.py`
- An installed MCP server has `runtime` and `library` inside the package. `force-include` in `mcp/pyproject.toml` puts them there

`web` and `vscode` are npm workspaces: run `npm install` in the top folder, never inside them.

After changing a widget, run `python library/tools/library.py render <id>` and `python library/tools/library.py index`.

## Run and check

- Web: `npm run dev`, `npm run build`
- Web, in a browser: `npm run preview -- --port 5198`, then `python tools/web-checks.py http://localhost:5198/` (needs Playwright). 70 checks, all passing on 2026-12-25. One 404 in the console is expected
- Publish the web app: push to `main`. Vercel builds it from GitHub and puts it on quick-ricer.vercel.app. `vercel deploy --prod` in the top folder does the same by hand, and `.vercelignore` lists what that uploads
- Typing speed: `python tools/typing-benchmark.py now`, with the same server running
- Library: `python library/tools/library.py check`
- Widgets in real Quickshell: `python3 tools/quickshell-check.py` (needs quickshell and kwin_wayland). It runs in an invisible KWin on its own session bus and saves pictures
- MCP: `uv run pytest` in `mcp/`
- Extension: `npm run extension`
- Publish the extension: upload the `.vsix` at marketplace.visualstudio.com/manage, publisher `shrey715`. Push first, because the listing's pictures load from GitHub

## Things that are easy to break

- Qt keeps old copies of a file that changes at the same address. `Engine.render` renames the project folder on every load for that reason. Don't go back to writing files in place.
- Stand-ins live in `runtime/Quickshell`. Lists use `ObjectModel` from the `Bridge` module. Moving it into the `Quickshell` module makes a circular import.
- Property names were checked against the Quickshell 0.3.2 source. Check new ones there too.
- `PanelWindow` anchors become `edges` at load, in `web/src/qml.ts` and in `sandbox.py`. Change both.
- Don't name a widget's property `left`, `right`, `top` or another anchor line: Qt marks them FINAL. Words such as `long` are reserved in the Qt that Quickshell uses, though the preview accepts them, so run `tools/quickshell-check.py` on every new widget.
- Lists of networks or devices change by themselves all the time. Keep the rows while something is being typed in one.
- Small circles need a whole number as radius, or Qt draws them as squares.
- `library.py render` paints a widget in its `palette` and speeds up `every`, so a history is full in the picture. Name the widget you changed: the pictures of launcher, pocket-pill, notification-stack and tray-drawer were taken open, and rendering them again closes them.
- The preview must not take keyboard focus until someone clicks in it.
- Movement in the web app lives in `web/src/motion.tsx`. While a panel glides, the preview is stretched and only redrawn at the end, because redrawing QML at every step drops frames.
- `web/src/Tabs.tsx` keeps the order of a tab being dragged to itself and saves it on drop. The strip's elements carry `data-tab`; faded copies carry `.ghost`.
- Lists that open (`Select.tsx`, `Zoom.tsx`) are drawn in `body`, because a parent with `translate` would throw off their position.
- `Engine.pause` parks Qt's frames while the library covers the preview. Anything that needs a fresh frame, such as a picture, has to unpause it first.
- The extension draws its own toolbar in `vscode/webview`. `motion.ts` there is the plain version of the web app's `motion.tsx`, `Select.tsx` and `Zoom.tsx`, so change both.
- The preview's size is measured without scrollbars. Counting them makes fit to width flicker.
- Wrap a change of page in `turn()`. Menus and dialogs leave a copy behind to fade out, so they are gone from React at once.
- `vscode/vite.config.mts` patches one line of qmlbox, so its scripts load inside a VS Code webview.

## Not done

- Workspace track has not been run with real workspaces, because Hyprland isn't installed here, and Buds pill hides itself without connected headphones. The other widgets and the README example ran in Quickshell 0.3.2 without warnings on 2026-12-25. Clicking and dragging them there is untested.
- Workspaces, Wayland and popups have only partial stand-ins.

## House rules

- Widgets are our own designs. Never copy someone's config. Credit people in the README.
- No filler or disclaimer text in the interface. Neutral and compact, in the spirit of Figma and VS Code.
- The app and extension are GPL-3.0-only because of qmlbox. The library and MCP server are MIT.
