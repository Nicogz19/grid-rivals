import Phaser from 'phaser';
import { pointAtDistance } from '../../core/track/trackGeometry';
import { projectOnTrack } from '../../core/track/projection';
import type { Gate, Track } from '../../core/track/trackTypes';

export const PALETTE = {
  sea: 0x1d6f93,
  seaFoam: 0x5fb3c9,
  sand: 0xe2cc93,
  grass: 0x3f7d4b,
  grassLight: 0x4c8c55,
  runoff: 0x5a9960,
  barrierDark: 0x1c1f24,
  barrierLight: 0xdde2e8,
  asphalt: 0x2d3035,
  asphaltEdge: 0xf1f1ee,
  curbRed: 0xd63c35,
  curbWhite: 0xf4f4f0,
  tree: 0x2b5e37,
  treeLight: 0x3b7446,
  checkpoint: 0x5ce1ff,
} as const;

/** Margin of decorative scenery drawn around the circuit bounds. */
const SCENERY_MARGIN = 1600;
const STROKE_STRIDE = 2;
const CURB_DEPTH = 12;
const CURB_SEGMENT = 3; // samples per curb block
const CURB_CURVATURE = 1 / 1100;

function v(x: number, y: number): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(x, y);
}

/** Centerline points offset laterally by `offset` (positive = right). */
function offsetLine(track: Track, offset: number, stride = STROKE_STRIDE): Phaser.Math.Vector2[] {
  const out: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < track.samples.length; i += stride) {
    const s = track.samples[i];
    out.push(v(s.x + s.nx * offset, s.y + s.ny * offset));
  }
  return out;
}

/** Deterministic PRNG so the scenery is identical every race. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws the static circuit procedurally from the same geometry the simulation
 * uses: sea and beach, grass, run-off, barriers, asphalt, curbs on corners,
 * the start/finish line, grid boxes and checkpoint markers.
 */
export function drawTrack(scene: Phaser.Scene, track: Track, depth: number): void {
  const { bounds } = track;
  const left = bounds.minX - SCENERY_MARGIN;
  const top = bounds.minY - SCENERY_MARGIN;
  const width = bounds.maxX - bounds.minX + SCENERY_MARGIN * 2;
  const height = bounds.maxY - bounds.minY + SCENERY_MARGIN * 2;

  // Ground and the coastline along the top (north) edge: four cheap live rects.
  const bg = scene.add.graphics().setDepth(depth);
  bg.fillStyle(PALETTE.grass, 1).fillRect(left, top, width, height);
  const shoreY = bounds.minY - 40;
  bg.fillStyle(PALETTE.sand, 1).fillRect(left, top, width, shoreY - top);
  bg.fillStyle(PALETTE.seaFoam, 1).fillRect(left, top, width, shoreY - top - 110);
  bg.fillStyle(PALETTE.sea, 1).fillRect(left, top, width, shoreY - top - 130);

  addTrees(scene, track, left, shoreY + 60, width, top + height - (shoreY + 60), depth + 1);

  // The circuit itself is drawn once into textures (see bakeToTiles).
  const g = scene.make.graphics({}, false);
  drawCircuit(g, track);
  bakeToTiles(scene, g, bounds.minX - BAKE_MARGIN, bounds.minY - BAKE_MARGIN, bounds.maxX + BAKE_MARGIN, bounds.maxY + BAKE_MARGIN, depth + 2);
  g.destroy();
}

/** Extra space around the barriers included in the baked circuit texture. */
const BAKE_MARGIN = 40;
/** Max tile edge, within the texture size limit of virtually every WebGL device. */
const MAX_TILE = 2048;

/**
 * Renders a (static) Graphics object into a grid of RenderTextures once.
 * Phaser re-processes Graphics commands every frame, which for a whole circuit
 * of wide strokes and hundreds of curb polygons costs several ms per frame; a
 * handful of textured quads costs almost nothing.
 */
function bakeToTiles(
  scene: Phaser.Scene,
  g: Phaser.GameObjects.Graphics,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  depth: number,
): void {
  const totalW = Math.ceil(maxX - minX);
  const totalH = Math.ceil(maxY - minY);
  const cols = Math.ceil(totalW / MAX_TILE);
  const rows = Math.ceil(totalH / MAX_TILE);
  const tileW = Math.ceil(totalW / cols);
  const tileH = Math.ceil(totalH / rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.floor(minX + c * tileW);
      const y = Math.floor(minY + r * tileH);
      const rt = scene.add.renderTexture(x, y, tileW, tileH).setOrigin(0, 0).setDepth(depth);
      // `draw` offsets are added to the object's own position (0, 0).
      rt.draw(g, -x, -y).render();
    }
  }
}

const TREE_TEXTURE = 'gr-tree';
const TREE_RADIUS = 40;
const TREE_CENTER = TREE_RADIUS + 4;
/** Texture size leaves room for the shadow, offset down-right. */
const TREE_TEX_W = TREE_CENTER * 2 + 14;
const TREE_TEX_H = TREE_CENTER * 2 + 16;

/** Trees as sprites from one generated texture: batched, so effectively free per frame. */
function addTrees(scene: Phaser.Scene, track: Track, x: number, y: number, w: number, h: number, depth: number): void {
  if (!scene.textures.exists(TREE_TEXTURE)) {
    const t = scene.make.graphics({}, false);
    const c = TREE_CENTER;
    t.fillStyle(0x000000, 0.18).fillCircle(c + 10, c + 12, TREE_RADIUS);
    t.fillStyle(PALETTE.tree, 1).fillCircle(c, c, TREE_RADIUS);
    t.fillStyle(PALETTE.treeLight, 1).fillCircle(c - TREE_RADIUS * 0.25, c - TREE_RADIUS * 0.25, TREE_RADIUS * 0.55);
    t.generateTexture(TREE_TEXTURE, TREE_TEX_W, TREE_TEX_H);
    t.destroy();
  }
  const rand = mulberry32(0xc0a57);
  const clearance = track.barrierOffset + 70;
  for (let i = 0; i < 320; i++) {
    const tx = x + rand() * w;
    const ty = y + rand() * h;
    const r = 26 + rand() * 30;
    if (Math.abs(projectOnTrack(track, tx, ty).lateral) < clearance + r) continue;
    const scale = r / TREE_RADIUS;
    scene.add
      .image(tx, ty, TREE_TEXTURE)
      .setOrigin(TREE_CENTER / TREE_TEX_W, TREE_CENTER / TREE_TEX_H)
      .setScale(scale)
      .setDepth(depth);
  }
}

/** Run-off, barriers, asphalt, curbs, checkpoints, start/finish line and grid boxes. */
function drawCircuit(g: Phaser.GameObjects.Graphics, track: Track): void {
  // Run-off (grass, lighter) and barriers.
  const barrier = track.barrierOffset;
  g.lineStyle(barrier * 2 + 14, PALETTE.barrierDark, 1).strokePoints(offsetLine(track, 0), true, true);
  g.lineStyle(barrier * 2 + 6, PALETTE.barrierLight, 1).strokePoints(offsetLine(track, 0), true, true);
  g.lineStyle(barrier * 2, PALETTE.runoff, 1).strokePoints(offsetLine(track, 0), true, true);

  // Asphalt with white edge lines.
  g.lineStyle(track.roadWidth + 8, PALETTE.asphaltEdge, 1).strokePoints(offsetLine(track, 0), true, true);
  g.lineStyle(track.roadWidth, PALETTE.asphalt, 1).strokePoints(offsetLine(track, 0), true, true);

  drawCurbs(g, track);
  for (const cp of track.checkpoints) drawCheckpoint(g, cp, track);
  drawStartFinish(g, track);
  drawGridBoxes(g, track);
}

/** Alternating red/white curb blocks on the edges of corners only. */
function drawCurbs(g: Phaser.GameObjects.Graphics, track: Track): void {
  const n = track.samples.length;
  const inner = track.halfWidth - 2;
  const outer = track.halfWidth + CURB_DEPTH;
  for (let i = 0; i < n; i += CURB_SEGMENT) {
    const a = track.samples[i];
    const b = track.samples[(i + CURB_SEGMENT) % n];
    if (Math.abs(a.curvature) < CURB_CURVATURE && Math.abs(b.curvature) < CURB_CURVATURE) continue;
    const color = (i / CURB_SEGMENT) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
    for (const side of [-1, 1]) {
      g.fillStyle(color, 1).fillPoints(
        [
          v(a.x + a.nx * inner * side, a.y + a.ny * inner * side),
          v(b.x + b.nx * inner * side, b.y + b.ny * inner * side),
          v(b.x + b.nx * outer * side, b.y + b.ny * outer * side),
          v(a.x + a.nx * outer * side, a.y + a.ny * outer * side),
        ],
        true,
      );
    }
  }
}

function drawCheckpoint(g: Phaser.GameObjects.Graphics, gate: Gate, track: Track): void {
  const hw = track.halfWidth;
  g.lineStyle(3, PALETTE.checkpoint, 0.22).lineBetween(
    gate.x - gate.nx * hw,
    gate.y - gate.ny * hw,
    gate.x + gate.nx * hw,
    gate.y + gate.ny * hw,
  );
  // Posts just outside the asphalt on both sides.
  for (const side of [-1, 1]) {
    const px = gate.x + gate.nx * (hw + 26) * side;
    const py = gate.y + gate.ny * (hw + 26) * side;
    g.fillStyle(0x000000, 0.25).fillCircle(px + 3, py + 4, 9);
    g.fillStyle(PALETTE.checkpoint, 1).fillCircle(px, py, 8);
    g.fillStyle(0xffffff, 1).fillCircle(px, py, 3);
  }
}

function drawStartFinish(g: Phaser.GameObjects.Graphics, track: Track): void {
  const f = track.finish;
  const cell = 12;
  const cells = Math.ceil(track.roadWidth / cell);
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < cells; k++) {
      const color = (row + k) % 2 === 0 ? 0xffffff : 0x111111;
      const a0 = -track.halfWidth + k * cell;
      const a1 = Math.min(track.halfWidth, a0 + cell);
      const l0 = (row - 1) * cell;
      const l1 = l0 + cell;
      const p = (along: number, across: number) => v(f.x + f.tx * along + f.nx * across, f.y + f.ty * along + f.ny * across);
      g.fillStyle(color, 1).fillPoints([p(l0, a0), p(l0, a1), p(l1, a1), p(l1, a0)], true);
    }
  }
}

function drawGridBoxes(g: Phaser.GameObjects.Graphics, track: Track): void {
  for (const slot of track.grid) {
    const p = pointAtDistance(track, slot.distance);
    const nx = -p.ty;
    const ny = p.tx;
    const along = (d: number, across: number) =>
      v(slot.x + p.tx * d + nx * across, slot.y + p.ty * d + ny * across);
    g.lineStyle(3, 0xffffff, 0.75);
    g.strokePoints([along(-26, -17), along(30, -17), along(30, 17), along(-26, 17)], false);
  }
}
