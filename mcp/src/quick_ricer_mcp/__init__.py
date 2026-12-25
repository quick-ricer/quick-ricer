"""Design, preview and test Quickshell widgets."""

from pathlib import Path

HERE = Path(__file__).resolve().parent


def shared(name: str, source: str) -> Path:
    """A folder from the repo. An installed copy has it inside the package."""
    inside = HERE / name
    return inside if inside.is_dir() else HERE.parents[2] / source


__version__ = "0.1.0"
