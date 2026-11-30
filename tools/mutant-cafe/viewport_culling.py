"""Replay intersection and routed-detour mutations through the core renderer suite."""
import hashlib
from pathlib import Path
import sys

from bun_replay import replay

PACKAGE = Path(__file__).resolve().parents[2] / "packages/foldkit-zloz"
FILE = Path("src/viewport-culling.ts")
TEST = Path("test/diagnostics.test.ts")


def candidates(source, listed):
    booleans = [m for m in listed if m["functionName"] == "intersects"]
    if sorted(m["id"] for m in booleans) != [
        "4fd60b6b5cdb23e61b7f14ef", "baa0a55a0eb5ef77ae3a02cd",
    ]:
        raise ValueError("Review the generated intersection candidates")

    viewport = next(m for m in listed if m["functionName"] == "viewportItems")
    edit = viewport["replacement"]
    body = source[2 * edit["startOffset"]:2 * edit["endOffset"]].decode("utf-16-le")
    fallback = "routes.get(edge.id)?.points ?? []"
    if body.count(fallback) != 1:
        raise ValueError("Review the layout route fallback before replaying")
    custom = {
        **viewport,
        "id": hashlib.sha256(b"packages/foldkit-zloz:viewportItems:ignore-layout-route:v1").hexdigest()[:24],
        "genre": "CustomIgnoreLayoutRoute",
        "description": "Custom replay: ignore layout-supplied route points when deciding whether an edge is visible.",
        "replacement": {**edit, "text": body.replace(fallback, "[]")},
    }
    return [*booleans, custom]


if __name__ == "__main__":
    replay(PACKAGE, FILE, TEST, candidates, Path(sys.argv[1]).resolve(),
           fixtures=[Path("foldkit-zloz/test/render-effect-ui.ts")])
