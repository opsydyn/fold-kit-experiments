"""Replay two generated colour maps and a custom range-index substitution."""
import hashlib
from pathlib import Path
import sys

from bun_replay import replay

TOOLS = Path(__file__).resolve().parent
PACKAGE = TOOLS.parents[1] / "packages/effect-three-troika"
FILE = Path("src/layout.ts")
TEST = Path("test/troika.test.ts")
PINNED = {"2136ec8a02aec174c59277a5", "481ffc2b7ae25721fd6e1ce4"}


def candidates(source, listed):
    generated = [m for m in listed if m["functionName"] == "colorRangesOf" and m["id"] in PINNED]
    if len(generated) != 2 or {m["id"] for m in generated} != PINNED:
        raise ValueError("Review the pinned null and empty colour map replacements")
    edit = generated[0]["replacement"]
    body = source[2 * edit["startOffset"]:2 * edit["endOffset"]].decode("utf-16-le")
    original = "for (const { start, color } of label.colorRanges) ranges[start] = color;"
    indexed = "for (const [index, { color }] of label.colorRanges.entries()) ranges[index] = color;"
    if body.count(original) != 1:
        raise ValueError("Review the range-index substitution against the current mapper")
    custom = {
        **generated[0],
        "id": hashlib.sha256(b"packages/effect-three-troika:colorRangesOf:range-index:v1").hexdigest()[:24],
        "genre": "CustomRangeIndex",
        "description": "Custom replay: start each colour at its array index instead of its character offset.",
        "replacement": {**edit, "text": body.replace(original, indexed)},
    }
    return [*generated, custom]


if __name__ == "__main__":
    replay(PACKAGE, FILE, TEST, candidates, Path(sys.argv[1]).resolve(), tsconfig=TOOLS / "tsconfig.troika.json")
