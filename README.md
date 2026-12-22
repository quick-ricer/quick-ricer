# ricer

Try a Quickshell widget or a full Hyprland rice without installing it.

Ricer runs a rice inside a sandboxed desktop. The rice gets a fake battery, fake speakers, a fake network and an empty home folder, and you change those values to see how it reacts. Anything that would touch your real machine is blocked or faked, and logged.

There are two ways to use it:

- **Linux app:** open a folder or a git address and run it locally.
- **Web app:** the same preview next to a code editor, with nothing to install.

## Status

Design stage. There is no working code yet.

- [Architecture and open risks](docs/architecture.md)
- [Design canvas](https://claude.ai/artifact/BipGtNHXb6jiLeMZpGoVQu) (private to its owner until shared)

## First milestone

`ricer run <folder>` starts one rice in a sandbox on Linux and shows it in a browser tab. The steps are in the architecture notes.
