export const DEFAULT_W = 260;
const GAP = 24;

// Column-packed layout centred on (cx, cy). Starts z above `zBase` so new images land on top.
export function autoLayout(list, { cx = 0, cy = 0, zBase = 0 } = {}) {
  if (!list.length) return {};
  const cols = Math.ceil(Math.sqrt(list.length));
  const heights = new Array(cols).fill(0);
  const placed = list.map((it) => {
    let col = 0;
    for (let i = 1; i < cols; i++) if (heights[i] < heights[col]) col = i;
    const p = { id: it.id, col, y: heights[col] };
    heights[col] += (DEFAULT_W * it.h) / it.w + GAP;
    return p;
  });
  const x0 = cx - (cols * (DEFAULT_W + GAP)) / 2;
  const y0 = cy - Math.max(...heights) / 2;
  const out = {};
  let z = zBase;
  for (const p of placed) out[p.id] = { x: x0 + p.col * (DEFAULT_W + GAP), y: y0 + p.y, w: DEFAULT_W, z: ++z };
  return out;
}
