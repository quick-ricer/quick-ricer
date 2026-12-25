# Build it

```sh
npm install
npm run package                                      # makes quick-ricer-0.1.2.vsix
code --install-extension quick-ricer-0.1.2.vsix
```

`webview/shared`, `webview/runtime`, `webview/library` and `webview/wallpapers` are copied from the [web app](https://github.com/quick-ricer/quick-ricer) with `npm run sync -- ../quick-ricer/web`. Change them there.

How it stays light: one Qt instance runs for the whole session, only changed files are sent to it, the stand-ins are compiled once, and drawing stops while the tab is hidden. `vite.config.mts` changes one line of qmlbox so its scripts can load inside VS Code.
