import type { ZlozNode } from '@opsydyn/foldkit-zloz';
export function overlaps(
  a: Pick<ZlozNode, 'position' | 'size'>,
  b: Pick<ZlozNode, 'position' | 'size'>,
  gap = 0,
) {
  return (
    a.position.x < b.position.x + b.size.width + gap &&
    b.position.x < a.position.x + a.size.width + gap &&
    a.position.y < b.position.y + b.size.height + gap &&
    b.position.y < a.position.y + a.size.height + gap
  );
}

// Keep the workshop chronological. Jump past occupied ranges, including resized nodes.
export function nextPosition(existing: readonly ZlozNode[], size: ZlozNode['size'], gap = 28) {
  const step = { x: size.width + gap, y: size.height + 30 };
  const columns = Math.max(1, Math.floor(1310 / step.x));
  let row = 0;
  for (;;) {
    const y = 80 + row * step.y;
    let nextRow = Infinity;
    for (let column = 0; column < columns; column++) {
      const position = { x: 90 + column * step.x, y };
      const obstacle = existing.find((node) => overlaps({ position, size }, node, 16));
      if (!obstacle) return position;
      nextRow = Math.min(
        nextRow,
        Math.ceil((obstacle.position.y + obstacle.size.height + 16 - 80) / step.y),
      );
    }
    row = Math.max(row + 1, nextRow);
  }
}
