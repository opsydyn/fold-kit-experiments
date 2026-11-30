"""Replay two generated route replacements and one bend omission through the ELK adapter."""
import hashlib
from pathlib import Path
import sys

from bun_replay import replay

PACKAGE = Path(__file__).resolve().parents[2] / "packages/foldkit-zloz-elk"
FILE = Path("src/index.ts")
TEST = Path("test/layout.test.ts")


def candidates(source, listed):
    generated = [m for m in listed if m["functionName"] == "routePoints"]
    if sorted(m["id"] for m in generated) != [
        "dfca555db206aa4c66117093", "ea0d216c474c0c695530b624",
    ]:
        raise ValueError("Review the generated routePoints candidates")
    edit = generated[0]["replacement"]
    body = source[2 * edit["startOffset"]:2 * edit["endOffset"]].decode("utf-16-le")
    bends = "for (const bend of current.bendPoints ?? []) points.push(bend);"
    if body.count(bends) != 1:
        raise ValueError("Review the bend omission against the current route builder")
    custom = {
        **generated[0],
        "id": hashlib.sha256(b"packages/foldkit-zloz-elk:routePoints:drop-bends:v1").hexdigest()[:24],
        "genre": "CustomDropBends",
        "description": "Custom replay: drop every bend while retaining the endpoints of each ELK section.",
        "replacement": {**edit, "text": body.replace(bends, "")},
    }
    return [*generated, custom]


if __name__ == "__main__":
    replay(PACKAGE, FILE, TEST, candidates, Path(sys.argv[1]).resolve())
