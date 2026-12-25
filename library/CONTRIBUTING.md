# Add a widget

In this folder:

1. Create `widgets/<id>/` with your QML and a `widget.json`. Copy an existing one to start.
2. Run the checks:

   ```sh
   pip install -r requirements.txt
   python tools/library.py render <id>
   python tools/library.py index
   ```

3. Look at the new `preview.png`, then open a pull request.

## Rules

- The root is a visual item with an `implicitWidth` and `implicitHeight`, not a `PanelWindow`.
- It has `ground`, `ink` and `accent` color properties.
- It loads without warnings, including when there is no battery, player or audio device.
- `palette` in `widget.json` holds the three colors shown in `preview.png`.
- `widget.json` lists every Quickshell module it imports and every command it can run.
- The license allows sharing. If the widget came from someone else's config, set `source` and keep their license and name.

If a widget needs a Quickshell module that isn't in [runtime](../runtime) yet, add a small stand-in with the properties you use. Check the names against the Quickshell docs, because the stand-ins are only as accurate as we make them. `HyprlandWorkspace.id` can't be faked in plain QML, so use `name`.

The command check reads the code without running it, so it can miss a command that is hidden on purpose. Read the QML before merging.
