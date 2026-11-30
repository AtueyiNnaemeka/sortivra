/** Podium geometry, shared by the scene and the camera rig. Pure maths: no three.js import. */
export const CARD_W = 2.2;
export const CARD_H = 1.36;
export const GAP = 2.5;

export type PodiumLayout = { perRow: number; rows: number; halfWidth: number };

/** Two tiers on wide screens (5 per row), three per row in portrait. Rank 1 is the centre of the back tier. */
export function layoutFor(count: number, aspect: number): PodiumLayout {
  const perRow = Math.max(1, Math.min(count, aspect < 0.9 ? 3 : 5));
  const ringMax = Math.ceil((perRow - 1) / 2);
  return { perRow, rows: Math.ceil(count / perRow), halfWidth: ringMax * GAP + CARD_W / 2 + 0.4 };
}

/** Within a row: centre, then alternating left and right. Later rows sit lower and closer to the camera. */
export function slot(index: number, layout: PodiumLayout) {
  const row = Math.floor(index / layout.perRow);
  const inRow = index % layout.perRow;
  const ring = Math.ceil(inRow / 2);
  const side = inRow === 0 ? 0 : inRow % 2 === 1 ? -1 : 1;
  return { x: side * ring * GAP, z: -2.4 + row * 3.4 + ring * 0.55, row, ring };
}
