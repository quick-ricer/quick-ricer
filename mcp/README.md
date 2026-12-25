# quick-ricer-mcp

An MCP server that lets AI agents design, preview and test [Quickshell](https://quickshell.org) widgets. The agent writes QML, gets a picture back, clicks through it, and fixes what looks wrong before you ever load it.

![A shell an agent can build and look at](media/shell.jpg)

It draws with Qt directly, so it needs no browser, no Quickshell and no running desktop.

## Set it up

You need [uv](https://docs.astral.sh/uv/).

Claude Code:

```sh
claude mcp add quick-ricer -- uvx --from "git+https://github.com/shrey715/quick-ricer#subdirectory=mcp" quick-ricer-mcp
```

Any other client, in its MCP settings:

```json
{
  "mcpServers": {
    "quick-ricer": {
      "command": "uvx",
      "args": ["--from", "git+https://github.com/shrey715/quick-ricer#subdirectory=mcp", "quick-ricer-mcp"]
    }
  }
}
```

Then ask for something: *"Design a pomodoro pill for my bar, warm colors, and show me how it looks at 5 minutes left."*

To let the agent change your real config, add `--config ~/.config/quickshell` at the end. Without it, nothing on your computer is changed. With it, each overwritten file is first copied to `.quick-ricer-backups`.

## Tools

| Tool | What it does |
| --- | --- |
| `design_guide` | How to build a widget that looks right and works outside the preview |
| `preview` | Runs QML and returns pictures, errors, visible text and blocked commands. Can click, hover, hold, drag, scroll, type and change hardware |
| `check` | Loads it with normal hardware, a low battery and long titles, and nothing connected, and lists every problem |
| `module_reference` | The exact properties, signals and functions of each Quickshell module that can be previewed |
| `search_library`, `get_widget` | Finished widgets to use or learn from |
| `list_config`, `read_config`, `write_config` | Your own config. Only with `--config` |

There is also a `design_widget` prompt that takes an idea.

## What is safe and what isn't

- Commands and links are recorded, never run or opened, because there is no Quickshell behind the stand-ins.
- Each request runs in its own process, which is stopped after 60 seconds.
- QML is still code: while it is being previewed it can load pictures from your disk or the web, like any Qt app. Preview only what you or your agent wrote, or have read.

## Limits

- The modules are stand-ins that follow the Quickshell 0.3.2 API. A widget that passes here can still behave differently in the real thing.
- It draws without a graphics card, so shader effects such as blur don't show.

## Work on it

```sh
uv sync
uv run pytest
```

The stand-ins and widgets come from [runtime](../runtime) and [library](../library), and are packed in when the server is installed.

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [PySide6](https://doc.qt.io/qtforpython-6), Qt for Python, LGPL-3.0. Installed as a dependency.
- The [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk) and the [Model Context Protocol](https://modelcontextprotocol.io).
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

MIT.
