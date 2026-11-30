"""Replay the three generated label replacements through the public Mermaid exporter."""
from pathlib import Path
import sys

from bun_replay import replay

PACKAGE = Path(__file__).resolve().parents[2] / "packages/foldkit-zloz-mermaid"
FILE = Path("src/export-mermaid.ts")
TEST = Path("test/export.test.ts")
WAYPOINTS = Path("foldkit-zloz/test/fixtures/waypoints-v1.json")


def candidates(_source, listed):
    mutants = [m for m in listed if m["functionName"] == "label"]
    if sorted(m["id"] for m in mutants) != [
        "2fb829a8768dd7030195145e", "92a36c720f09a963c7f1a0e3", "dbd4a49342ed662734594e08",
    ]:
        raise ValueError("Review the generated Mermaid label candidates")
    return mutants


if __name__ == "__main__":
    replay(PACKAGE, FILE, TEST, candidates, Path(sys.argv[1]).resolve(), fixtures=[WAYPOINTS])
