# quick-ricer

Preview and build Quickshell (QML) widgets and shells without installing them. This folder holds four separate git repos, all in the GitHub org `quick-ricer`. All four are public. The folder itself is not a repo.

| Folder | GitHub | What it is |
| --- | --- | --- |
| `quick-ricer/` | `quick-ricer/quick-ricer` | The web app in `web/` (React, TypeScript, Vite, CodeMirror 6) |
| `library/` | `quick-ricer/library` | 18 widgets, their manifests and the tool that checks them (Python, PySide6) |
| `vscode/` | `quick-ricer/vscode` | The VS Code extension |
| `mcp/` | `quick-ricer/mcp` | The MCP server for AI agents (Python, MCP SDK 2.x, PySide6) |

## One source, several copies

Edit `quick-ricer/web` first, then copy. Nothing does this for you.

- `web/src/engine.ts`, `web/src/qml.ts`, `web/runtime`, `web/library`, `web/wallpapers` go to the extension: `cd vscode && npm run sync -- ../quick-ricer/web`
- `web/runtime` goes to `mcp/src/quick_ricer_mcp/runtime` and `library/sandbox/runtime`
- `web/library` goes to `mcp/src/quick_ricer_mcp/library` and `library/widgets`
- `mcp/src/quick_ricer_mcp/sandbox.py` goes to `library/sandbox/sandbox.py`

After changing a widget, run `python tools/library.py render <id>` and `python tools/library.py index` in `library/`.

## Run and check

- Web: `npm install`, `npm run dev`, `npm run build` in `quick-ricer/web`
- Web, in a browser: `npx vite preview --port 5198` there, then `python tools/web-checks.py http://localhost:5198/` here (needs Playwright). 70 checks, all passing on 2026-12-23. One 404 in the console is expected
- Publish the web app: `vercel deploy --prod` in `quick-ricer/web`. It goes to quick-ricer.vercel.app and is not connected to GitHub
- Typing speed: `python tools/typing-benchmark.py now`, with the same server running
- Library: `python tools/library.py check`
- Widgets in real Quickshell: `python3 tools/quickshell-check.py` here (needs quickshell and kwin_wayland). It runs in an invisible KWin on its own session bus and saves pictures
- MCP: `uv run pytest` in `mcp/`
- Extension: `npm install && npm run package` in `vscode/`
- Publish the extension: upload the `.vsix` at marketplace.visualstudio.com/manage, publisher `shrey715`. Push first, because the listing's pictures load from GitHub

## Things that are easy to break

- Qt keeps old copies of a file that changes at the same address. `Engine.render` renames the project folder on every load for that reason. Don't go back to writing files in place.
- Stand-ins live in `web/runtime/Quickshell`. Lists use `ObjectModel` from the `Bridge` module. Moving it into the `Quickshell` module makes a circular import.
- Property names were checked against the Quickshell 0.3.2 source. Check new ones there too.
- `PanelWindow` anchors become `edges` at load, in `web/src/qml.ts` and in `sandbox.py`. Change both.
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

- Workspace track has not been run with real workspaces, because Hyprland isn't installed here. The other 17 widgets and the README example ran in Quickshell 0.3.2 without warnings on 2026-12-23. Clicking and dragging them there is untested.
- Workspaces, Wayland and popups have only partial stand-ins.

## House rules

- Widgets are our own designs. Never copy someone's config. Credit people in the README.
- No filler or disclaimer text in the interface. Neutral and compact, in the spirit of Figma and VS Code.
- The app and extension are GPL-3.0-only because of qmlbox. The library and MCP server are MIT.
