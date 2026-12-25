# Build it

In the top folder of the repository:

```sh
npm install
npm run extension                                          # makes vscode/quick-ricer-0.2.0.vsix
code --install-extension vscode/quick-ricer-0.2.0.vsix
```

The preview engine, the stand-ins and the wallpapers come from `web/src/engine.ts`, `web/src/qml.ts`, `runtime` and `wallpapers`, so a change there reaches the web app too.

How it stays light: one Qt instance runs for the whole session, only changed files are sent to it, the stand-ins are compiled once, and drawing stops while the tab is hidden. `vite.config.mts` changes one line of qmlbox so its scripts can load inside VS Code.
