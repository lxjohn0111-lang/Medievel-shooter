// Character, creature and weapon models: atlas-textured parts on simple
// bone hierarchies, with procedural keyframed animation.
import * as THREE from 'three';
import { Batch, M } from '../render/batch.js';
import { C } from '../render/textures.js';
import { clamp, lerp } from '../core/math.js';

const PI = Math.PI;
export const CB = () => new Batch(0.35, 8);
const TABARDS = new Set([C.TABARD_SUN, C.TABARD_BANDIT, C.TABARD_RED, C.TABARD_GILT]);
const PLATES = new Set([C.PLATE, C.PLATE_DARK, C.PLATE_RED]);

function meshOf(b, mat) {
  const m = new THREE.Mesh(b.geometry(), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}


// Rigid-skinned rig: every part is built in its bone's local space and merged
// into ONE SkinnedMesh, so a whole character costs a single draw call.
class Rig {
  constructor() { this.bones = []; this.by = {}; this.master = CB(); this.skin = []; }
  bone(name, parent, x, y, z) {
    const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z);
    if (parent) parent.add(b);
    this.bones.push(b); this.by[name] = b; return b;
  }
  part(bone, batch) {
    if (batch.empty) return;
    bone.updateWorldMatrix(true, false);
    const idx = this.bones.indexOf(bone), before = this.master.vcount;
    this.master.appendT(batch, bone.matrixWorld);
    for (let i = before; i < this.master.vcount; i++) this.skin.push(idx);
  }
  build(mat, radius = 1.6, cy = 1) {
    const g = this.master.geometry();
    const n = this.master.vcount, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = this.skin[i]; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.add(this.bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), radius);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
}

// ---------------------------------------------------------------- shapes
export function bladeGeo(b, tile, len, w, t, m = new THREE.Matrix4()) {
  const k = len * 0.82;
  const P = (x, y, z) => [x, y, z];
  const L = [-w / 2, 0], Rr = [w / 2, 0];
  const faces = [
    [P(-w / 2, 0, 0), P(0, 0, t / 2), P(0, k, t / 2), P(-w * 0.38, k, 0)],
    [P(0, 0, t / 2), P(w / 2, 0, 0), P(w * 0.38, k, 0), P(0, k, t / 2)],
    [P(w / 2, 0, 0), P(0, 0, -t / 2), P(0, k, -t / 2), P(w * 0.38, k, 0)],
    [P(0, 0, -t / 2), P(-w / 2, 0, 0), P(-w * 0.38, k, 0), P(0, k, -t / 2)],
  ];
  const uvs = [[0, 0], [0.5, 0], [0.5, 0.82], [0.05, 0.82]];
  const uvs2 = [[0.5, 0], [0.999, 0], [0.95, 0.82], [0.5, 0.82]];
  faces.forEach((f, i) => b.quadPts(m, f, i % 2 ? uvs2 : uvs, tile));
  const tip = P(0, len, 0);
  b.tri(m, [P(-w * 0.38, k, 0), P(0, k, t / 2), tip], [[0.05, 0.82], [0.5, 0.82], [0.5, 0.999]], tile);
  b.tri(m, [P(0, k, t / 2), P(w * 0.38, k, 0), tip], [[0.5, 0.82], [0.95, 0.82], [0.5, 0.999]], tile);
  b.tri(m, [P(w * 0.38, k, 0), P(0, k, -t / 2), tip], [[0.95, 0.82], [0.5, 0.82], [0.5, 0.999]], tile);
  b.tri(m, [P(0, k, -t / 2), P(-w * 0.38, k, 0), tip], [[0.5, 0.82], [0.05, 0.82], [0.5, 0.999]], tile);
}

// Extruded polygon (in XY plane, depth along z), front tile stretched to bounds.
export function prismPoly(b, front, side, pts, depth, m = new THREE.Matrix4(), back = null) {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const uv = ([x, y]) => [(x - minX) / (maxX - minX) * 0.999, (y - minY) / (maxY - minY) * 0.999];
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length];
    b.tri(m, [[cx, cy, depth / 2], [a[0], a[1], depth / 2], [c[0], c[1], depth / 2]], [uv([cx, cy]), uv(a), uv(c)], front);
    b.tri(m, [[cx, cy, -depth / 2], [c[0], c[1], -depth / 2], [a[0], a[1], -depth / 2]], [uv([cx, cy]), uv(c), uv(a)], back ?? side);
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    b.quadPts(m, [[a[0], a[1], -depth / 2], [c[0], c[1], -depth / 2], [c[0], c[1], depth / 2], [a[0], a[1], depth / 2]], [[0, 0], [l / 0.35, 0], [l / 0.35, depth / 0.35], [0, depth / 0.35]], side);
  }
}

export function kiteShape(w, h) {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([-w / 2 + w * t, h * 0.42 + Math.sin(t * PI) * 0.04]); }
  for (let i = 1; i <= 8; i++) { const t = i / 8; pts.push([w / 2 * Math.cos(t * PI / 2) ** 0.7, h * 0.42 - (h * 0.98) * t ** 1.4]); }
  pts.push([0, -h * 0.58]);
  for (let i = 7; i >= 1; i--) { const t = i / 8; pts.push([-w / 2 * Math.cos(t * PI / 2) ** 0.7, h * 0.42 - (h * 0.98) * t ** 1.4]); }
  return pts;
}

export function heaterShape(w, h) {
  const pts = [[-w / 2, h / 2], [w / 2, h / 2]];
  for (let i = 1; i <= 8; i++) { const t = i / 8; pts.push([w / 2 * (1 - t ** 1.8), h / 2 - h * 0.35 - h * 0.65 * Math.sin(t * PI / 2)]); }
  for (let i = 7; i >= 1; i--) { const t = i / 8; pts.push([-w / 2 * (1 - t ** 1.8), h / 2 - h * 0.35 - h * 0.65 * Math.sin(t * PI / 2)]); }
  return pts;
}

// --------------------------------------------------------------- weapons
export const SWORDS = [
  { name: 'Rusty Arming Sword', dmg: 20, blade: C.RUST, guard: C.RUST, len: 0.78, w: 0.05, grip: C.LEATHER_DARK, cost: 0 },
  { name: 'Iron Longsword', dmg: 28, blade: C.BLADE, guard: C.PLATE, len: 0.88, w: 0.052, grip: C.LEATHER, cost: 150 },
  { name: 'Steel Bastard Sword', dmg: 38, blade: C.BLADE, guard: C.GOLD_TRIM, len: 0.98, w: 0.056, grip: C.CLOTH_BLUE, cost: 420 },
  { name: "Knight's Oathblade", dmg: 50, blade: C.BLADE, guard: C.GOLD, len: 1.04, w: 0.062, grip: C.CLOTH_RED, cost: 900 },
  { name: 'Sunforged Blade', dmg: 66, blade: C.BLADE_SUN, guard: C.GOLD, len: 1.08, w: 0.066, grip: C.CLOTH_PURPLE, cost: 1800, glow: true },
];
export const SHIELDS = [
  { name: 'Plank Buckler', block: 0.6, kind: 'round', face: C.SHIELD_WOOD, rim: C.RUST, cost: 0 },
  { name: 'Painted Kite Shield', block: 0.72, kind: 'kite', face: C.TABARD_SUN, rim: C.PLATE, cost: 180 },
  { name: 'Steel Heater', block: 0.82, kind: 'heater', face: C.PLATE, rim: C.GOLD_TRIM, cost: 480 },
  { name: 'Lionheart Aegis', block: 0.92, kind: 'heater', face: C.TABARD_SUN, rim: C.GOLD, cost: 1100 },
];
export const ARMORS = [
  { name: 'Padded Gambeson', def: 0.0, arm: C.LINEN, hand: C.LEATHER, cost: 0 },
  { name: 'Riveted Mail', def: 0.15, arm: C.MAIL, hand: C.LEATHER_DARK, cost: 200 },
  { name: 'Brigandine & Mail', def: 0.27, arm: C.MAIL, hand: C.PLATE, cost: 520 },
  { name: 'Full Knightly Plate', def: 0.4, arm: C.PLATE, hand: C.PLATE, cost: 1200 },
];

export function swordBatch(tier, scale = 1) {
  const s = SWORDS[tier] ?? SWORDS[0];
  const b = CB();
  b.box(s.grip, 0.034, 0.19, 0.034, M(0, 0, 0));
  for (let i = 0; i < 5; i++) b.box(C.LEATHER_DARK, 0.04, 0.012, 0.04, M(0, -0.08 + i * 0.04, 0));
  b.box(s.guard, 0.05, 0.05, 0.05, M(0, -0.12, 0), { stretch: true });
  b.box(s.guard, 0.075, 0.025, 0.04, M(0, -0.15, 0, 0, PI / 4, 0));
  b.box(s.guard, 0.24 * (tier > 2 ? 1.15 : 1), 0.03, 0.045, M(0, 0.105, 0));
  if (tier > 1) for (const sx of [-1, 1]) b.box(s.guard, 0.035, 0.05, 0.05, M(sx * 0.13, 0.115, 0, 0, 0, sx * 0.4));
  if (s.glow) b.glow(1.0, 0.75, 0.3, 1);
  bladeGeo(b, s.blade, s.len, s.w, 0.016, M(0, 0.12, 0));
  if (s.glow) b.noGlow();
  // fuller groove
  b.box(C.BLACK, 0.008, s.len * 0.55, 0.019, M(0, 0.12 + s.len * 0.3, 0));
  return b;
}

export function shieldBatch(tier) {
  const s = SHIELDS[tier] ?? SHIELDS[0];
  const b = CB();
  if (s.kind === 'round') {
    b.cyl(C.SHIELD_WOOD, 0.33, 0.33, 0.04, 14, M(0, 0, 0, PI / 2, 0, 0), { cap: s.face, stretchCap: true });
    b.cyl(s.rim, 0.345, 0.345, 0.05, 14, M(0, 0, -0.005, PI / 2, 0, 0), { caps: false });
    b.lathe(C.PLATE, [[0.09, 0], [0.085, 0.03], [0.05, 0.06], [0.0, 0.07]], 8, M(0, 0, 0.04, PI / 2, 0, 0));
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; b.box(C.GOLD, 0.02, 0.02, 0.02, M(Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.03)); }
  } else {
    const shape = s.kind === 'kite' ? kiteShape(0.52, 0.86) : heaterShape(0.56, 0.68);
    prismPoly(b, s.face, s.rim, shape, 0.045, M(0, 0, 0), C.WOOD);
    const rimShape = shape.map(([x, y]) => [x * 1.06, y * 1.04 + 0.004]);
    for (let i = 0; i < rimShape.length; i++) {
      const a = rimShape[i], c = rimShape[(i + 1) % rimShape.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      b.box(s.rim, l + 0.01, 0.022, 0.06, M((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0, 0, 0, Math.atan2(c[1] - a[1], c[0] - a[0])));
    }
    if (tier === 3) { b.glow(1, 0.8, 0.3, 1); b.box(C.GOLD, 0.06, 0.06, 0.02, M(0, 0.12, 0.03, 0, 0, PI / 4)); b.noGlow(); }
  }
  return b;
}

// --------------------------------------------------------------- humanoid
export const OUTFITS = {
  villager: { face: C.FACE, hair: C.HAIR_BROWN, torso: C.LINEN, vest: C.CLOTH_BROWN, arms: C.LINEN, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true },
  farmer: { face: C.FACE_BEARD, hair: C.HAIR_BLOND, torso: C.LINEN, vest: C.CLOTH_GREEN, arms: C.LINEN, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, hat: 'straw' },
  woman: { face: C.FACE_WOMAN, hair: C.HAIR_RED, torso: C.CLOTH_BLUE, vest: C.LINEN, arms: C.CLOTH_BLUE, legs: C.CLOTH_BLUE, boots: C.BOOTS, belt: true, skirt: true, hairLong: true },
  reeve: { face: C.FACE_OLD, hair: C.HAIR_BLOND, torso: C.CLOTH_RED, vest: C.CLOTH_RED, arms: C.CLOTH_RED, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, skirt: true, cloak: C.CLOTH_BLUE, gold: true },
  smith: { face: C.FACE_SMITH, hair: C.HAIR_BROWN, torso: C.LINEN, vest: C.APRON, arms: C.SKIN, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, bulk: 1.15, apron: true, weapon: 'hammer' },
  merchant: { face: C.FACE_BEARD, hair: C.HAIR_BROWN, torso: C.CLOTH_YELLOW, vest: C.CLOTH_GREEN, arms: C.CLOTH_YELLOW, legs: C.CLOTH_GREEN, boots: C.BOOTS, belt: true, hat: 'cap', bulk: 1.1 },
  priest: { face: C.FACE_PRIEST, hair: C.HAIR_BLOND, torso: C.CLOTH_PURPLE, vest: C.CLOTH_PURPLE, arms: C.CLOTH_PURPLE, legs: C.CLOTH_PURPLE, boots: C.BOOTS, belt: true, skirt: true, gold: true },
  guard: { face: C.FACE_BEARD, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_SUN, arms: C.MAIL, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'kettle', weapon: 'spear' },
  bandit: { face: C.FACE_BANDIT, hair: C.HAIR_BROWN, torso: C.LEATHER, vest: C.LEATHER_DARK, arms: C.CLOTH_BROWN, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'hood', cloak: C.HOOD, weapon: 'axe', shield: 'round' },
  banditSword: { face: C.FACE_BANDIT, hair: C.HAIR_BROWN, torso: C.LEATHER_DARK, vest: C.TABARD_BANDIT, arms: C.LEATHER, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'hood', weapon: 'sword' },
  archer: { face: C.FACE_BANDIT, hair: C.HAIR_BROWN, torso: C.CLOTH_GREEN, vest: C.LEATHER, arms: C.CLOTH_GREEN, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'hood', cloak: C.CLOTH_GREEN, weapon: 'bow' },
  chief: { face: C.FACE_BEARD, hair: C.HAIR_RED, torso: C.MAIL, vest: C.TABARD_BANDIT, arms: C.MAIL, legs: C.LEATHER_DARK, boots: C.BOOTS, belt: true, helmet: 'horned', cloak: C.FUR_BROWN, weapon: 'greataxe', bulk: 1.2, pauldrons: C.FUR_GREY },
  skeleton: { face: C.SKULL, torso: C.BONE, vest: null, arms: C.BONE, legs: C.BONE, boots: C.BONE, skeleton: true, weapon: 'rustsword', shield: 'rust', helmet: 'rusthelm' },
  // ---- the Sunbanner (blue and gold)
  sunFoot: { face: C.FACE_BEARD, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_SUN, arms: C.MAIL, legs: C.CLOTH_BLUE, boots: C.BOOTS, belt: true, helmet: 'kettle', weapon: 'sword', shield: 'kite', shieldFace: C.TABARD_SUN, shieldRim: C.PLATE, gloves: C.LEATHER },
  sunSpear: { face: C.FACE, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_SUN, arms: C.MAIL, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'nasal', weapon: 'spear', shield: 'round', shieldFace: C.TABARD_SUN, shieldRim: C.PLATE, gloves: C.LEATHER },
  sunArcher: { face: C.FACE_YOUNG, hair: C.HAIR_BLOND, torso: C.LINEN, vest: C.TABARD_SUN, arms: C.CLOTH_BLUE, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'kettle', weapon: 'bow', gloves: C.LEATHER },
  sunXbow: { face: C.FACE_BEARD, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_SUN, arms: C.CLOTH_BLUE, legs: C.CLOTH_BLUE, boots: C.BOOTS, belt: true, helmet: 'sallet', weapon: 'crossbow', gloves: C.LEATHER_DARK },
  sunKnight: { face: C.FACE_KNIGHT, torso: C.PLATE, vest: C.TABARD_SUN, arms: C.PLATE, legs: C.PLATE, boots: C.PLATE, belt: true, helmet: 'greathelm', plume: C.CLOTH_BLUE, weapon: 'sword', shield: 'heater', shieldFace: C.TABARD_SUN, shieldRim: C.GOLD_TRIM, pauldrons: C.PLATE, cloak: C.CLOTH_BLUE, gorget: C.PLATE, bulk: 1.08 },
  sunBanner: { face: C.FACE_YOUNG, hair: C.HAIR_BLOND, torso: C.MAIL, vest: C.TABARD_SUN, arms: C.MAIL, legs: C.CLOTH_BLUE, boots: C.BOOTS, belt: true, helmet: 'kettle', weapon: 'warbanner', flag: C.FLAG_SUN, cloak: C.CLOTH_BLUE, gloves: C.LEATHER },
  sunCaptain: { face: C.FACE_KNIGHT, torso: C.PLATE, vest: C.TABARD_GILT, arms: C.PLATE, legs: C.PLATE, boots: C.PLATE, belt: true, helmet: 'greathelm', crest: 'crown', plume: C.CLOTH_YELLOW, weapon: 'sword', shield: 'heater', shieldFace: C.TABARD_SUN, shieldRim: C.GOLD, pauldrons: C.PLATE, cloak: C.CLOTH_BLUE, gorget: C.GOLD_TRIM, bulk: 1.12, gold: true },
  sunRider: { face: C.FACE_KNIGHT, torso: C.PLATE, vest: C.TABARD_SUN, arms: C.PLATE, legs: C.PLATE, boots: C.PLATE, belt: true, helmet: 'greathelm', plume: C.CLOTH_YELLOW, weapon: 'lance', lanceTile: C.CLOTH_BLUE, shield: 'heater', shieldFace: C.TABARD_SUN, shieldRim: C.GOLD_TRIM, cloak: C.CLOTH_BLUE },
  // ---- the Red Host (crimson and black)
  redRaider: { face: C.FACE_RAIDER, hair: C.HAIR_BROWN, torso: C.LEATHER, vest: C.TABARD_RED, arms: C.LEATHER, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'nasal', helmTile: C.RUST, weapon: 'axe', shield: 'round', shieldFace: C.TABARD_RED, gloves: C.LEATHER_DARK },
  redSword: { face: C.FACE_BANDIT, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_RED, arms: C.MAIL, legs: C.CLOTH_CRIMSON, boots: C.BOOTS, belt: true, helmet: 'nasal', weapon: 'sword', shield: 'kite', shieldFace: C.TABARD_RED, shieldRim: C.PLATE_DARK, gloves: C.LEATHER_DARK },
  redPike: { face: C.FACE_RAIDER, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_RED, arms: C.CLOTH_CRIMSON, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'sallet', helmTile: C.PLATE_DARK, weapon: 'halberd', gloves: C.LEATHER_DARK },
  redArcher: { face: C.FACE_RAIDER, hair: C.HAIR_BROWN, torso: C.CLOTH_CRIMSON, vest: C.LEATHER, arms: C.CLOTH_CRIMSON, legs: C.CLOTH_BROWN, boots: C.BOOTS, belt: true, helmet: 'hood', cloak: C.CLOTH_CRIMSON, weapon: 'bow', gloves: C.LEATHER },
  redXbow: { face: C.FACE_BANDIT, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_RED, arms: C.MAIL, legs: C.CLOTH_CRIMSON, boots: C.BOOTS, belt: true, helmet: 'sallet', helmTile: C.RUST, weapon: 'crossbow', gloves: C.LEATHER_DARK },
  redKnight: { face: C.FACE_RAIDER, torso: C.PLATE_RED, vest: C.TABARD_RED, arms: C.PLATE_RED, legs: C.PLATE_RED, boots: C.PLATE_DARK, belt: true, helmet: 'greathelm', helmTile: C.PLATE_RED, helmTrim: C.PLATE_DARK, crest: 'horns', weapon: 'mace', shield: 'heater', shieldFace: C.TABARD_RED, shieldRim: C.PLATE_DARK, pauldrons: C.PLATE_RED, cloak: C.CLOTH_CRIMSON, gorget: C.PLATE_DARK, bulk: 1.1 },
  redBerserker: { face: C.FACE_RAIDER, hair: C.HAIR_RED, torso: C.SKIN_TAN, vest: C.FUR_BROWN, arms: C.SKIN_TAN, gloves: C.SKIN_TAN, legs: C.LEATHER_DARK, boots: C.BOOTS, belt: true, helmet: 'horned', weapon: 'greataxe', bulk: 1.2, pauldrons: C.FUR_GREY },
  redBanner: { face: C.FACE_RAIDER, hair: C.HAIR_BROWN, torso: C.MAIL, vest: C.TABARD_RED, arms: C.MAIL, legs: C.CLOTH_CRIMSON, boots: C.BOOTS, belt: true, helmet: 'nasal', weapon: 'warbanner', flag: C.FLAG_RED, cloak: C.CLOTH_CRIMSON, gloves: C.LEATHER_DARK },
  redRider: { face: C.FACE_RAIDER, torso: C.PLATE_RED, vest: C.TABARD_RED, arms: C.PLATE_RED, legs: C.PLATE_RED, boots: C.PLATE_DARK, belt: true, helmet: 'greathelm', helmTile: C.PLATE_RED, helmTrim: C.PLATE_DARK, crest: 'horns', weapon: 'lance', lanceTile: C.CLOTH_CRIMSON, shield: 'heater', shieldFace: C.TABARD_RED, shieldRim: C.PLATE_DARK, cloak: C.CLOTH_CRIMSON },
  vargoth: { face: C.FACE_RAIDER, torso: C.PLATE_RED, vest: C.TABARD_RED, arms: C.PLATE_RED, legs: C.PLATE_RED, boots: C.PLATE_DARK, belt: true, helmet: 'horned', weapon: 'greataxe', bulk: 1.28, pauldrons: C.PLATE_RED, horns: true, cloak: C.CLOTH_CRIMSON, gold: true, gorget: C.PLATE_DARK },
  // ---- the Hollow (risen dead)
  skelSpear: { face: C.SKULL, torso: C.BONE, vest: null, arms: C.BONE, legs: C.BONE, boots: C.BONE, skeleton: true, weapon: 'spear', shield: 'rust', helmet: 'rusthelm' },
  skelArcher: { face: C.SKULL, torso: C.BONE, vest: null, arms: C.BONE, legs: C.BONE, boots: C.BONE, skeleton: true, weapon: 'bow', helmet: 'skullcap' },
  hollowKnight: { face: C.HOLLOW_HELM, torso: C.PLATE_DARK, vest: C.PLATE_DARK, arms: C.PLATE_DARK, legs: C.PLATE_DARK, boots: C.PLATE_DARK, belt: true, helmet: 'hollow', cloak: C.BLACK, weapon: 'greatsword', bulk: 1.1, pauldrons: C.PLATE_DARK },
  warlord: { face: C.HOLLOW_HELM, torso: C.PLATE_DARK, vest: C.PLATE_DARK, arms: C.PLATE_DARK, legs: C.PLATE_DARK, boots: C.PLATE_DARK, belt: true, helmet: 'hollow', cloak: C.BLACK, weapon: 'greatsword', bulk: 1.25, pauldrons: C.PLATE_DARK, horns: true },
};

export class Humanoid {
  constructor(outfitName, mat, opts = {}) {
    const o = typeof outfitName === 'string' ? OUTFITS[outfitName] : outfitName;
    this.o = o;
    const S = opts.scale ?? 1;
    const bulk = o.bulk ?? 1;
    this.root = new THREE.Group();
    this.root.scale.setScalar(S);
    const rig = new Rig();
    const bones = (this.bones = rig.by);
    const mk = (name, parent, x, y, z) => rig.bone(name, parent, x, y, z);
    const add = (bone, b) => rig.part(bone, b);
    const sk = !!o.skeleton;
    this.body = mk('body', null, 0, 0, 0);
    const W = (v) => v * bulk;

    const hips = mk('hips', this.body, 0, 0.95, 0);
    const spine = mk('spine', hips, 0, 0.08, 0);
    const head = mk('head', spine, 0, 0.56, 0);
    const armR = mk('armR', spine, -W(0.25), 0.47, 0), armL = mk('armL', spine, W(0.25), 0.47, 0);
    const foreR = mk('foreR', armR, 0, -0.29, 0), foreL = mk('foreL', armL, 0, -0.29, 0);
    const handR = mk('handR', foreR, 0, -0.27, 0), handL = mk('handL', foreL, 0, -0.27, 0);
    const legR = mk('legR', hips, -W(0.1), -0.02, 0), legL = mk('legL', hips, W(0.1), -0.02, 0);
    const shinR = mk('shinR', legR, 0, -0.44, 0), shinL = mk('shinL', legL, 0, -0.44, 0);

    // pelvis
    let b = CB();
    if (sk) { b.box(C.BONE, 0.26, 0.12, 0.14, M(0, 0, 0)); b.box(C.BONE, 0.05, 0.12, 0.05, M(0, 0.1, -0.03)); }
    else {
      b.box(o.legs, W(0.34), 0.2, 0.22, M(0, 0, 0));
      if (o.belt) b.box({ pz: C.BELT, nz: C.LEATHER_DARK, side: C.LEATHER_DARK }, W(0.36), 0.08, 0.235, M(0, 0.07, 0), { stretch: true });
      if (o.skirt || o.apron) b.box(o.apron ? C.APRON : o.torso, W(0.38), 0.5, 0.25, M(0, -0.26, 0.0));
      if (TABARDS.has(o.vest)) { b.box(o.vest, W(0.26), 0.4, 0.02, M(0, -0.22, 0.125), { stretch: true }); b.box(o.vest, W(0.26), 0.4, 0.02, M(0, -0.22, -0.125), { stretch: true }); }
    }
    add(hips, b);
    // torso
    b = CB();
    if (sk) {
      b.box(C.BONE, 0.05, 0.5, 0.05, M(0, 0.25, -0.05));
      for (let i = 0; i < 5; i++) b.box(C.BONE, 0.3 - i * 0.02, 0.035, 0.18, M(0, 0.22 + i * 0.065, 0));
      b.box(C.BONE, 0.42, 0.06, 0.12, M(0, 0.48, -0.02));
    } else {
      b.box(o.torso, W(0.33), 0.26, 0.21, M(0, 0.12, 0), { off: [0.1, 0] });
      b.box(o.torso, W(0.42), 0.3, 0.25, M(0, 0.38, 0), { off: [0.3, 0.2] });
      if (o.vest && o.vest !== o.torso) {
        if (TABARDS.has(o.vest)) b.box({ pz: o.vest, nz: o.vest, side: o.vest, py: null, ny: null }, W(0.36), 0.5, 0.26, M(0, 0.25, 0), { stretch: true });
        else b.box({ pz: o.vest, nz: o.vest, px: o.vest, nx: o.vest, py: null, ny: null }, W(0.43), 0.46, 0.262, M(0, 0.27, 0));
      }
      if (PLATES.has(o.torso) && !TABARDS.has(o.vest)) { b.box(o.torso, 0.04, 0.4, 0.04, M(0, 0.3, 0.115, 0, PI / 4, 0)); for (let i = 0; i < 3; i++) b.box(o.torso, W(0.36 + i * 0.02), 0.06, 0.24 + i * 0.01, M(0, 0.0 - i * 0.055, 0)); }
      if (o.gorget) b.cyl(o.gorget, 0.12, 0.17, 0.1, 10, M(0, 0.5, 0));
      if (o.gold) { b.box(C.GOLD, W(0.12), 0.04, 0.27, M(0, 0.5, 0)); b.box(C.GOLD, 0.06, 0.06, 0.02, M(0, 0.36, 0.13)); }
      if (o.cloak) { b.box(o.cloak, W(0.5), 1.15, 0.05, M(0, -0.06, -0.15, 0.06, 0, 0)); b.box(o.cloak, W(0.5), 0.08, 0.3, M(0, 0.53, -0.02)); }
      if (o.weapon === 'bow' || o.weapon === 'crossbow') {
        b.cyl(C.LEATHER, 0.065, 0.06, 0.5, 8, M(0.1, 0.12, -0.17, 0.25, 0, -0.3));
        for (let i = 0; i < 4; i++) b.box(i % 2 ? C.LINEN : C.CLOTH_RED, 0.02, 0.1, 0.03, M(0.17 + (i % 2) * 0.03, 0.62 + (i >> 1) * 0.02, -0.06 + (i >> 1) * 0.03 - 0.1, 0.25, 0, -0.3));
      }
      if (o.pauldrons) for (const s of [-1, 1]) { b.box(o.pauldrons, 0.2, 0.12, 0.26, M(s * W(0.26), 0.52, 0, 0, 0, s * 0.35)); if (o.horns) b.box(C.HORN, 0.04, 0.18, 0.04, M(s * W(0.33), 0.64, 0, 0, 0, s * -0.4)); }
    }
    b.box(sk ? C.BONE : C.SKIN, 0.09, 0.1, 0.09, M(0, 0.55, 0));
    add(spine, b);
    // head
    b = CB();
    const hc = sk ? C.BONE : (o.helmet === 'hollow' ? C.PLATE_DARK : C.SKIN);
    b.box({ pz: o.face, px: hc, nx: hc, py: hc, ny: hc, nz: hc }, 0.23, 0.26, 0.25, M(0, 0.12, 0), { stretch: true });
    if (!sk && o.hair && !o.helmet) {
      b.box({ py: o.hair, px: o.hair, nx: o.hair, nz: o.hair, pz: null, ny: o.hair }, 0.25, 0.1, 0.27, M(0, 0.24, -0.005));
      b.box(o.hair, 0.25, 0.18, 0.06, M(0, 0.12, -0.12));
      if (o.hairLong) b.box(o.hair, 0.27, 0.36, 0.07, M(0, 0.02, -0.12));
    }
    if (o.helmet === 'kettle' || o.helmet === 'rusthelm') {
      const t = o.helmet === 'rusthelm' ? C.RUST : C.PLATE;
      b.cyl(t, 0.15, 0.16, 0.12, 10, M(0, 0.2, 0)); b.cyl(t, 0.24, 0.24, 0.02, 12, M(0, 0.2, 0)); b.lathe(t, [[0.15, 0.32], [0.12, 0.36], [0.05, 0.39], [0, 0.4]], 10, M(0, 0, 0));
    }
    if (o.helmet === 'hood') { b.box({ py: C.HOOD, px: C.HOOD, nx: C.HOOD, nz: C.HOOD, pz: null, ny: null }, 0.28, 0.3, 0.3, M(0, 0.14, -0.01)); b.box(C.HOOD, 0.28, 0.1, 0.1, M(0, 0.33, -0.08, 0.5, 0, 0)); }
    if (o.helmet === 'horned') { b.cyl(C.PLATE, 0.14, 0.15, 0.16, 10, M(0, 0.2, 0)); for (const s of [-1, 1]) { b.cyl(C.HORN, 0.05, 0.02, 0.22, 6, M(s * 0.14, 0.28, 0, 0, 0, s * -0.9)); b.cyl(C.HORN, 0.02, 0.0, 0.14, 5, M(s * 0.3, 0.38, 0, 0, 0, s * -0.2)); } b.box(C.PLATE, 0.03, 0.14, 0.03, M(0, 0.12, 0.135)); }
    if (o.helmet === 'hollow') {
      b.box(C.PLATE_DARK, 0.27, 0.32, 0.29, M(0, 0.13, 0), { skip: ['pz'] });
      b.glow(0.6, 0.95, 1.0, 1);
      b.box({ pz: C.HOLLOW_HELM, side: C.PLATE_DARK }, 0.265, 0.3, 0.02, M(0, 0.13, 0.145), { stretch: true });
      b.noGlow();
      for (const s of [-1, 1]) { b.cyl(C.HORN, 0.06, 0.015, 0.4, 6, M(s * 0.15, 0.26, -0.02, -0.3, 0, s * -1.1)); }
      b.box(C.PLATE_DARK, 0.04, 0.16, 0.24, M(0, 0.33, 0));
    }
    if (o.helmet === 'greathelm') {
      const t = o.helmTile || C.PLATE;
      b.cyl(t, 0.16, 0.165, 0.34, 12, M(0, -0.02, 0), { caps: false });
      b.lathe(t, [[0.16, 0.32], [0.14, 0.36], [0.08, 0.39], [0, 0.4]], 12, M(0, 0, 0));
      b.box(C.BLACK, 0.24, 0.022, 0.02, M(0, 0.14, 0.158)); b.box(C.BLACK, 0.02, 0.09, 0.02, M(0, 0.07, 0.162));
      for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) b.box(C.BLACK, 0.012, 0.012, 0.012, M(sx * (0.03 + i * 0.02), 0.04, 0.16));
      b.box(o.helmTrim || C.GOLD_TRIM, 0.03, 0.34, 0.025, M(0, 0.14, 0.16));
      b.cyl(o.helmTrim || C.GOLD_TRIM, 0.167, 0.167, 0.025, 12, M(0, 0.3, 0), { caps: false });
      if (o.crest === 'horns') for (const sx of [-1, 1]) { b.cyl(C.HORN, 0.045, 0.012, 0.3, 6, M(sx * 0.14, 0.28, 0, 0, 0, sx * -1.0)); }
      if (o.crest === 'crown') { b.glow(1, 0.75, 0.3, 1); for (let i = 0; i < 8; i++) { const an = i / 8 * PI * 2; b.box(C.GOLD, 0.04, 0.07, 0.02, M(Math.sin(an) * 0.15, 0.42, Math.cos(an) * 0.15, 0, an, 0)); } b.noGlow(); }
    }
    if (o.helmet === 'nasal') {
      const t = o.helmTile || C.PLATE;
      b.lathe(t, [[0.15, 0.18], [0.155, 0.24], [0.13, 0.32], [0.07, 0.39], [0, 0.42]], 10, M(0, 0, 0));
      b.box(t, 0.03, 0.12, 0.02, M(0, 0.15, 0.145));
      b.cyl(C.LEATHER_DARK, 0.158, 0.158, 0.03, 10, M(0, 0.18, 0), { caps: false });
      b.box(C.MAIL, 0.27, 0.16, 0.06, M(0, 0.04, -0.12));
      for (const sx of [-1, 1]) b.box(C.MAIL, 0.04, 0.16, 0.22, M(sx * 0.13, 0.04, -0.02));
    }
    if (o.helmet === 'sallet') {
      const t = o.helmTile || C.PLATE;
      b.lathe(t, [[0.16, 0.12], [0.165, 0.22], [0.14, 0.32], [0.08, 0.38], [0, 0.4]], 12, M(0, 0, 0));
      b.box(t, 0.3, 0.06, 0.18, M(0, 0.1, -0.14, -0.5, 0, 0));
      b.box(t, 0.3, 0.11, 0.06, M(0, 0.17, 0.15, -0.15, 0, 0)); b.box(C.BLACK, 0.24, 0.02, 0.02, M(0, 0.12, 0.175));
      b.box(t, 0.27, 0.13, 0.08, M(0, 0.0, 0.11));
      if (o.plume) b.box(o.plume, 0.05, 0.2, 0.18, M(0, 0.44, -0.08, -0.6, 0, 0));
    }
    if (o.plume && o.helmet === 'greathelm') { b.box(o.plume, 0.06, 0.24, 0.12, M(0, 0.48, -0.02, -0.3, 0, 0)); b.box(o.plume, 0.05, 0.2, 0.1, M(0, 0.44, -0.12, -0.9, 0, 0)); }
    if (o.helmet === 'skullcap') { const t = o.helmTile || C.RUST; b.lathe(t, [[0.145, 0.2], [0.14, 0.28], [0.1, 0.35], [0, 0.39]], 10, M(0, 0, 0)); }
    if (o.hat === 'straw') { b.cyl(C.STRAW, 0.33, 0.33, 0.02, 12, M(0, 0.24, 0)); b.cyl(C.STRAW, 0.08, 0.15, 0.14, 10, M(0, 0.25, 0)); }
    if (o.hat === 'cap') { b.cyl(C.CLOTH_RED, 0.16, 0.15, 0.1, 10, M(0, 0.24, 0)); b.box(C.CLOTH_RED, 0.12, 0.08, 0.2, M(0.05, 0.3, -0.1, 0.4, 0, 0.3)); }
    if (o.glowEyes || o.face === C.SKULL) { b.glow(1.0, 0.5, 0.15, 1); b.box(C.GLOW, 0.04, 0.03, 0.01, M(-0.05, 0.14, 0.127)); b.box(C.GLOW, 0.04, 0.03, 0.01, M(0.05, 0.14, 0.127)); b.noGlow(); }
    add(head, b);
    // arms
    for (const [arm, fore, hand, s] of [[armR, foreR, handR, -1], [armL, foreL, handL, 1]]) {
      b = CB();
      if (sk) b.box(C.BONE, 0.05, 0.28, 0.05, M(0, -0.14, 0));
      else {
        b.box(o.arms, W(0.12), 0.3, 0.12, M(0, -0.14, 0));
        if (o.vest && o.vest !== o.torso && !TABARDS.has(o.vest) && o.vest !== C.APRON) b.box(o.vest, W(0.13), 0.12, 0.13, M(0, -0.04, 0));
      }
      add(arm, b);
      b = CB();
      if (sk) b.box(C.BONE, 0.045, 0.26, 0.045, M(0, -0.13, 0));
      else {
        b.box(o.arms, W(0.105), 0.27, 0.105, M(0, -0.13, 0));
        if (PLATES.has(o.arms)) { b.box(o.arms, W(0.125), 0.14, 0.125, M(0, -0.19, 0)); b.lathe(o.arms, [[0.07, 0.0], [0.08, 0.03], [0.06, 0.06]], 8, M(0, -0.02, 0)); }
        else if (o.torso === C.MAIL || o.torso === C.PLATE || o.torso === C.PLATE_RED) b.box(C.LEATHER_DARK, W(0.12), 0.12, 0.12, M(0, -0.2, 0));
      }
      add(fore, b);
      b = CB();
      b.box(sk ? C.BONE : (PLATES.has(o.arms) ? o.arms : (o.gloves || C.SKIN)), 0.08, 0.1, 0.09, M(0, -0.05, 0.01));
      add(hand, b);
    }
    // legs
    for (const [leg, shin] of [[legR, shinR], [legL, shinL]]) {
      b = CB();
      b.box(o.legs, sk ? 0.06 : W(0.15), 0.44, sk ? 0.06 : 0.16, M(0, -0.22, 0));
      add(leg, b);
      b = CB();
      b.box(o.legs, sk ? 0.05 : 0.12, 0.42, sk ? 0.05 : 0.13, M(0, -0.2, 0));
      b.box(o.boots, sk ? 0.06 : 0.135, sk ? 0.06 : 0.22, sk ? 0.14 : 0.15, M(0, -0.34, 0.0));
      b.box(o.boots, sk ? 0.06 : 0.13, 0.08, 0.26, M(0, -0.43, 0.05));
      if (PLATES.has(o.legs)) { b.box(o.legs, 0.14, 0.1, 0.06, M(0, 0.0, 0.08, 0.3, 0, 0)); b.box(C.GOLD_TRIM, 0.145, 0.015, 0.02, M(0, -0.05, 0.085)); }
      add(shin, b);
    }
    this.mesh = rig.build(mat, 1.7 * (o.bulk || 1), 1.0);
    this.root.add(this.mesh);
    // weapons
    this.weaponKind = o.weapon || null;
    const w = o.weapon;
    if (w) {
      let wb = CB();
      const g = new THREE.Group(); handR.add(g); g.position.set(0, -0.07, 0.02); g.rotation.x = PI / 2;
      if (w === 'axe') { wb.box(C.WOOD, 0.035, 0.75, 0.035, M(0, 0.25, 0)); wb.box(C.RUST, 0.02, 0.16, 0.18, M(0, 0.55, 0.08)); wb.box(C.BLADE, 0.022, 0.2, 0.03, M(0, 0.55, 0.18)); }
      else if (w === 'greataxe') { wb.box(C.WOOD, 0.045, 1.3, 0.045, M(0, 0.35, 0)); for (const s of [-1, 1]) { wb.box(C.PLATE, 0.025, 0.3, 0.24, M(0, 0.9, s * 0.13)); wb.box(C.BLADE, 0.026, 0.36, 0.03, M(0, 0.9, s * 0.26)); } }
      else if (w === 'sword' || w === 'rustsword') { wb = swordBatch(w === 'rustsword' ? 0 : 1); }
      else if (w === 'greatsword') { wb.box(C.LEATHER_DARK, 0.045, 0.36, 0.045, M(0, 0.05, 0)); wb.box(C.PLATE_DARK, 0.5, 0.06, 0.07, M(0, 0.24, 0)); wb.glow(0.4, 0.8, 1, 1); bladeGeo(wb, C.BLADE_DARK, 1.55, 0.12, 0.03, M(0, 0.26, 0)); wb.noGlow(); }
      else if (w === 'hammer') { wb.box(C.WOOD, 0.035, 0.45, 0.035, M(0, 0.12, 0)); wb.box(C.PLATE, 0.09, 0.09, 0.2, M(0, 0.36, 0)); }
      else if (w === 'spear') { wb.box(C.WOOD, 0.035, 2.0, 0.035, M(0, 0.4, 0)); bladeGeo(wb, C.BLADE, 0.25, 0.06, 0.02, M(0, 1.4, 0)); }
      else if (w === 'mace') { wb.box(C.WOOD, 0.035, 0.62, 0.035, M(0, 0.2, 0)); wb.box(C.LEATHER_DARK, 0.042, 0.14, 0.042, M(0, -0.02, 0)); wb.lathe(C.PLATE, [[0.0, 0.46], [0.05, 0.48], [0.075, 0.56], [0.06, 0.64], [0.0, 0.67]], 8, M(0, 0, 0)); for (let i = 0; i < 6; i++) { const an = i / 6 * PI * 2; wb.box(C.PLATE, 0.012, 0.16, 0.05, M(Math.cos(an) * 0.07, 0.56, Math.sin(an) * 0.07, 0, -an, 0)); } }
      else if (w === 'halberd') { wb.box(C.WOOD, 0.035, 2.1, 0.035, M(0, 0.45, 0)); wb.box(C.PLATE, 0.022, 0.26, 0.2, M(0, 1.36, 0.1)); wb.box(C.BLADE, 0.024, 0.3, 0.03, M(0, 1.36, 0.21)); wb.box(C.PLATE, 0.02, 0.12, 0.12, M(0, 1.36, -0.08, 0.6, 0, 0)); bladeGeo(wb, C.BLADE, 0.3, 0.05, 0.02, M(0, 1.48, 0)); }
      else if (w === 'lance') { wb.cyl(C.WOOD, 0.025, 0.05, 2.6, 8, M(0, -0.4, 0)); wb.lathe(o.lanceTile || C.CLOTH_BLUE, [[0.04, 0], [0.12, 0.08], [0.1, 0.25], [0.04, 0.35]], 8, M(0, -0.5, 0)); bladeGeo(wb, C.BLADE, 0.3, 0.06, 0.03, M(0, 2.2, 0)); }
      else if (w === 'crossbow') {
        wb.box(C.WOOD, 0.05, 0.06, 0.72, M(0, 0.0, 0.18)); wb.box(C.LEATHER_DARK, 0.045, 0.12, 0.12, M(0, -0.06, -0.12));
        for (const sx of [-1, 1]) wb.box(C.PLATE, 0.32, 0.03, 0.04, M(sx * 0.16, 0.02, 0.5, 0, sx * 0.25, 0));
        wb.box(C.LINEN, 0.6, 0.008, 0.008, M(0, 0.03, 0.3)); wb.box(C.PLATE, 0.06, 0.06, 0.02, M(0, 0.02, 0.56));
        bladeGeo(wb, C.PLATE, 0.32, 0.02, 0.02, M(0, 0.05, 0.22, PI / 2, 0, 0));
      }
      else if (w === 'warbanner') {
        wb.cyl(C.WOOD, 0.025, 0.025, 2.9, 8, M(0, -0.6, 0)); wb.lathe(C.GOLD, [[0, 2.3], [0.05, 2.32], [0.03, 2.42], [0, 2.5]], 8, M(0, 0, 0));
        wb.box(C.GOLD, 0.03, 0.03, 0.74, M(0, 2.25, 0.36));
        this.flag = makeFlag(o.flag || C.FLAG_SUN, 0.72, 1.0, 8, opts.flagMat || mat);
        this.flag.mesh.rotation.y = -PI / 2; this.flag.mesh.position.set(0, 2.24, 0.0);
        g.add(this.flag.mesh);
      }
      else if (w === 'bow') { g.rotation.x = 0; for (let i = 0; i < 6; i++) { const a = (i - 2.5) / 2.5; wb.box(C.WOOD, 0.03, 0.22, 0.035, M(0, a * 0.55, 0.1 - a * a * 0.12, a * 0.45, 0, 0)); } wb.box(C.LINEN, 0.008, 1.22, 0.008, M(0, 0, -0.04)); }
      g.add(meshOf(wb, mat));
      this.weapon = g;
    }
    if (o.shield) {
      const sb = CB();
      if (o.shield === 'round') { sb.cyl(C.SHIELD_WOOD, 0.3, 0.3, 0.04, 12, M(0, 0, 0, PI / 2, 0, 0), { cap: o.shieldFace || C.TABARD_BANDIT, stretchCap: true }); sb.cyl(o.shieldRim || C.RUST, 0.31, 0.31, 0.05, 12, M(0, 0, 0, PI / 2, 0, 0), { caps: false }); sb.lathe(C.PLATE, [[0.07, 0], [0.06, 0.03], [0, 0.05]], 8, M(0, 0, 0.02, PI / 2, 0, 0)); }
      else if (o.shield === 'kite' || o.shield === 'heater') {
        const shape = o.shield === 'kite' ? kiteShape(0.5, 0.84) : heaterShape(0.52, 0.64);
        sb.push(M(0, 0, 0, 0, 0, 0));
        prismPoly(sb, o.shieldFace || C.TABARD_SUN, o.shieldRim || C.PLATE, shape, 0.045, M(0, 0, 0), C.SHIELD_WOOD);
        sb.pop();
      }
      else { sb.cyl(C.RUST, 0.25, 0.25, 0.03, 10, M(0, 0, 0, PI / 2, 0, 0), { cap: C.RUST }); }
      const sm = meshOf(sb, mat);
      sm.position.set(0.08, -0.12, 0.05); sm.rotation.y = PI / 2;
      foreL.add(sm);
      this.shield = sm;
    }
    this.t = Math.random() * 10;
    this.walkPhase = Math.random() * 6;
    this.cur = {};
  }

  // st: { speed (m/s), action: null|'attack'|'heavy'|'block'|'hit'|'talk'|'hammer'|'shoot'|'cast'|'howl', at: 0..1, dead, deathT, look }
  update(dt, st) {
    this.t += dt;
    const B = this.bones;
    const sp = st.speed || 0;
    this.walkPhase += dt * (2.2 + sp * 1.55);
    const ph = this.walkPhase;
    const moveAmt = clamp(sp / 3.5, 0, 1.4);
    const P = {
      hips: [0, 0, 0], spine: [0.05 * moveAmt, 0, 0], head: [0, 0, 0],
      armR: [Math.sin(ph) * 0.5 * moveAmt, 0, -0.08], foreR: [-0.25 - moveAmt * 0.3, 0, 0],
      armL: [-Math.sin(ph) * 0.5 * moveAmt, 0, 0.08], foreL: [-0.25 - moveAmt * 0.3, 0, 0],
      legR: [-Math.sin(ph) * 0.62 * moveAmt, 0, 0], shinR: [Math.max(0, Math.sin(ph + 1.4)) * 0.9 * moveAmt, 0, 0],
      legL: [Math.sin(ph) * 0.62 * moveAmt, 0, 0], shinL: [Math.max(0, Math.sin(ph + 1.4 + PI)) * 0.9 * moveAmt, 0, 0],
    };
    let bob = Math.abs(Math.cos(ph)) * 0.05 * moveAmt;
    const breathe = Math.sin(this.t * 2.1) * 0.02;
    P.spine[0] += breathe; P.armR[2] -= breathe; P.armL[2] += breathe;
    if (st.combat && !st.action) { P.armR = [-0.5, 0, -0.3]; P.foreR = [-1.0, 0, 0]; P.armL = [-0.6, 0, 0.3]; P.foreL = [-1.2, 0, 0]; P.spine[0] += 0.12; }
    const a = st.action, t = st.at || 0;
    const key = (frames) => {
      // frames: [[t, pose], ...]
      let i = 0; while (i < frames.length - 2 && frames[i + 1][0] <= t) i++;
      const [t0, p0] = frames[i], [t1, p1] = frames[i + 1];
      const f = clamp((t - t0) / (t1 - t0), 0, 1), e = f * f * (3 - 2 * f);
      for (const k in p1) { const v0 = p0[k] || P[k], v1 = p1[k]; P[k] = [lerp(v0[0], v1[0], e), lerp(v0[1], v1[1], e), lerp(v0[2], v1[2], e)]; }
    };
    if (a === 'attack' || a === 'heavy') {
      const big = a === 'heavy' || this.weaponKind === 'greataxe' || this.weaponKind === 'greatsword';
      const R0 = { armR: [-0.4, 0, -0.2], foreR: [-0.6, 0, 0], spine: [0.1, 0, 0], armL: [-0.3, 0, 0.3], foreL: [-0.8, 0, 0] };
      const R1 = big ? { armR: [-2.9, 0, -0.2], foreR: [-0.6, 0, 0], spine: [-0.2, 0.5, 0], armL: [-2.6, 0, 0.3], foreL: [-0.6, 0, 0] } : { armR: [-2.4, 0, -0.6], foreR: [-1.2, 0, 0], spine: [-0.05, 0.45, 0], armL: [-0.6, 0, 0.4], foreL: [-1.0, 0, 0] };
      const R2 = big ? { armR: [-0.6, 0, 0.1], foreR: [-0.2, 0, 0], spine: [0.45, -0.1, 0], armL: [-0.7, 0, -0.2], foreL: [-0.3, 0, 0] } : { armR: [-0.9, 0, 0.5], foreR: [-0.2, 0, 0], spine: [0.25, -0.5, 0], armL: [-0.3, 0, 0.3], foreL: [-0.9, 0, 0] };
      key([[0, R0], [0.45, R1], [0.62, R2], [1, R0]]);
      if (t > 0.45 && t < 0.7) bob -= 0.06;
    } else if (a === 'block') {
      P.armL = [-1.3, 0.2, -0.3]; P.foreL = [-1.2, 0, 0.2]; P.armR = [-0.6, 0, -0.3]; P.foreR = [-0.8, 0, 0]; P.spine[0] += 0.15;
    } else if (a === 'hit') {
      const k = Math.sin(t * PI);
      P.spine[0] -= 0.45 * k; P.head[0] -= 0.4 * k; P.armR[0] += 0.4 * k; P.armL[0] += 0.4 * k;
    } else if (a === 'stagger') {
      const k = Math.sin(t * PI);
      P.spine[0] -= 0.6 * k; P.spine[2] += 0.3 * k; P.head[0] -= 0.5 * k; P.armR = [0.5 * k, 0, -0.8 * k]; P.armL = [0.5 * k, 0, 0.8 * k];
    } else if (a === 'talk') {
      P.armR = [-0.6 + Math.sin(this.t * 3) * 0.3, 0, -0.3]; P.foreR = [-1.0 + Math.sin(this.t * 4) * 0.3, 0, 0]; P.head[0] = Math.sin(this.t * 2.5) * 0.08;
    } else if (a === 'hammer') {
      const k = (Math.sin(this.t * 5) + 1) / 2;
      P.armR = [-1.4 - k * 1.2, 0, -0.2]; P.foreR = [-0.9 + k * 0.4, 0, 0]; P.spine[0] = 0.35; P.armL = [-0.8, 0, 0.2]; P.foreL = [-0.6, 0, 0];
    } else if (a === 'shoot') {
      key([[0, { armL: [-1.5, 0.15, 0], foreL: [0, 0, 0], armR: [-1.5, -0.3, 0], foreR: [-0.3, 0, 0], spine: [0, 0.3, 0] }],
        [0.7, { armL: [-1.57, 0.25, 0], foreL: [0, 0, 0], armR: [-1.4, -0.9, 0], foreR: [-2.0, 0, 0], spine: [0, 0.35, 0] }],
        [0.8, { armL: [-1.57, 0.25, 0], foreL: [0, 0, 0], armR: [-1.2, -0.5, 0], foreR: [-0.4, 0, 0], spine: [0, 0.3, 0] }],
        [1, { armL: [-0.5, 0, 0.2], foreL: [-0.4, 0, 0], armR: [-0.3, 0, -0.1], foreR: [-0.4, 0, 0], spine: [0, 0, 0] }]]);
    } else if (a === 'thrust') {
      key([[0, { armR: [-0.7, 0, -0.2], foreR: [-0.9, 0, 0], spine: [0.1, 0, 0], armL: [-0.9, 0, 0.3], foreL: [-1.0, 0, 0] }],
        [0.42, { armR: [-0.9, 0, -0.3], foreR: [-1.7, 0, 0], spine: [-0.05, 0.45, 0], armL: [-1.0, 0, 0.3], foreL: [-1.2, 0, 0] }],
        [0.56, { armR: [-1.45, 0, -0.1], foreR: [-0.05, 0, 0], spine: [0.3, -0.25, 0], armL: [-1.3, 0, 0.1], foreL: [-0.4, 0, 0] }],
        [1, { armR: [-0.7, 0, -0.2], foreR: [-0.9, 0, 0], spine: [0.1, 0, 0], armL: [-0.9, 0, 0.3], foreL: [-1.0, 0, 0] }]]);
      if (t > 0.42 && t < 0.7) { P.legR[0] = -0.5; P.legL[0] = 0.35; }
    } else if (a === 'aim') {
      P.armR = [-1.45, -0.12, 0]; P.foreR = [-0.1, 0, 0]; P.armL = [-1.3, 0.35, 0]; P.foreL = [-0.55, 0, 0]; P.spine[1] = 0.12; P.head[0] = 0.05;
      if (t > 0.85) { const k = Math.sin((t - 0.85) / 0.15 * PI); P.armR[0] += 0.25 * k; P.armL[0] += 0.25 * k; P.spine[0] -= 0.1 * k; }
    } else if (a === 'reload') {
      const k = Math.sin(t * PI * 3);
      P.armR = [-0.5, 0, -0.1]; P.foreR = [-1.1, 0, 0]; P.armL = [-0.7 - k * 0.3, 0, 0.2]; P.foreL = [-1.4 + k * 0.5, 0, 0]; P.spine[0] = 0.45; P.head[0] = 0.3;
    } else if (a === 'horn') {
      P.armL = [-2.1, 0.5, 0.1]; P.foreL = [-1.9, 0, 0]; P.head[0] = -0.35; P.spine[0] = -0.2;
    } else if (a === 'wave') {
      const k = Math.sin(this.t * 2.4);
      P.armR = [-0.7 + k * 0.1, 0, -0.15]; P.foreR = [-1.0, 0, 0]; P.armL = [-0.9, 0, 0.2]; P.foreL = [-1.2, 0, 0]; P.spine[2] = k * 0.06;
    } else if (a === 'charge') {
      P.armR = [-2.3, 0, -0.45]; P.foreR = [-0.5, 0, 0]; P.spine[0] += 0.28; P.head[0] -= 0.2; P.armL[0] -= 0.4;
    } else if (a === 'brace') {
      P.armR = [-0.9, 0, -0.2]; P.foreR = [-0.6, 0, 0]; P.armL = [-1.2, 0.2, 0.2]; P.foreL = [-1.0, 0, 0];
      P.legR = [-0.9, 0, 0]; P.shinR = [1.3, 0, 0]; P.legL = [0.2, 0, 0]; P.shinL = [0.9, 0, 0]; P.spine[0] = 0.35; bob += 0.28;
    } else if (a === 'cheer') {
      P.armR = [-2.8, 0, -0.3]; P.foreR = [-0.3, 0, 0]; P.armL = [-2.8, 0, 0.3]; P.foreL = [-0.3, 0, 0];
    } else if (a === 'slam') {
      key([[0, { armR: [-0.4, 0, -0.2], armL: [-0.4, 0, 0.2], spine: [0, 0, 0] }], [0.5, { armR: [-3.0, 0, -0.1], armL: [-3.0, 0, 0.1], spine: [-0.3, 0, 0], foreR: [-0.3, 0, 0], foreL: [-0.3, 0, 0] }],
        [0.65, { armR: [-0.4, 0, 0], armL: [-0.4, 0, 0], spine: [0.7, 0, 0], foreR: [0, 0, 0], foreL: [0, 0, 0] }], [1, { armR: [-0.4, 0, -0.2], armL: [-0.4, 0, 0.2], spine: [0.1, 0, 0] }]]);
      if (t > 0.5 && t < 0.8) { P.legR[0] = -0.5; P.shinR[0] = 0.8; P.legL[0] = 0.3; bob -= 0.15; }
    }
    if (st.carry === 'banner' && !a) { P.armR = [-0.35 + moveAmt * 0.1, 0, -0.12]; P.foreR = [-1.45, 0, 0]; }
    if (st.carry === 'xbow' && !a && !st.combat) { P.armR = [-0.5, 0, -0.1]; P.foreR = [-0.9, 0, 0]; P.armL = [-0.6, 0, 0.2]; P.foreL = [-1.1, 0, 0]; }
    if (st.ride) {
      P.legR = [-1.35, 0, -0.42]; P.shinR = [1.25, 0, 0]; P.legL = [-1.35, 0, 0.42]; P.shinL = [1.25, 0, 0];
      if (!a || a === 'charge') { P.armL = [-0.8, 0, 0.15]; P.foreL = [-0.9, 0, 0]; }
      if (!a && this.weaponKind === 'lance') { P.armR = [-0.3, 0, -0.18]; P.foreR = [-1.35, 0, 0]; }
      if (a === 'charge' && this.weaponKind === 'lance') { P.armR = [-0.55, 0, -0.1]; P.foreR = [-1.0, 0, 0]; P.spine[0] = 0.3; }
      bob = 0;
    }
    if (st.look !== undefined) P.head[1] = st.look;
    // apply with smoothing
    const k = 1 - Math.exp(-dt * 18);
    for (const name in P) {
      const bn = B[name]; if (!bn) continue;
      const c = this.cur[name] || (this.cur[name] = [0, 0, 0]);
      for (let i = 0; i < 3; i++) c[i] += (P[name][i] - c[i]) * (a === 'attack' || a === 'heavy' || a === 'slam' ? 1 : k);
      bn.rotation.set(c[0], c[1], c[2]);
    }
    B.hips.position.y = 0.95 - bob;
    // death
    if (st.dead) {
      const T = st.deathT || 0;
      if (st.deathKind === 1) {
        // crumple to the knees, sway, then pitch forward
        const k1 = clamp(T / 0.35, 0, 1), k2 = clamp((T - 0.55) / 0.5, 0, 1), e2 = k2 * k2;
        B.legR.rotation.x = -1.4 * k1; B.legL.rotation.x = -1.2 * k1; B.shinR.rotation.x = 2.2 * k1; B.shinL.rotation.x = 2.0 * k1;
        B.hips.position.y = 0.95 - 0.5 * k1 + e2 * 0.2;
        this.body.rotation.x = e2 * PI / 2 * 0.95; this.body.rotation.z = 0;
        this.body.position.y = 0;
        B.spine.rotation.x = 0.4 * k1 * (1 - e2); B.head.rotation.x = 0.5 * k1;
        B.armR.rotation.x = -0.3 * k1 - 2.6 * e2; B.armL.rotation.x = -0.2 * k1 - 2.6 * e2;
      } else {
        const d = clamp(T / 0.7, 0, 1);
        const e = d * d;
        this.body.rotation.x = -e * PI / 2 * (st.fallDir || 1);
        this.body.rotation.z = e * (st.fallSide || 0) * 0.5;
        this.body.position.y = e * 0.18;
        B.armR.rotation.x = -1.2 * e; B.armL.rotation.x = -1.4 * e; B.armR.rotation.z = -0.8 * e; B.armL.rotation.z = 0.8 * e;
      }
    } else { this.body.rotation.x = 0; this.body.rotation.z = 0; this.body.position.y = 0; }
    if (this.flag && st.flagT !== undefined) this.flag.update(st.flagT, 1 + (st.speed || 0) * 0.15);
  }
}

// --------------------------------------------------------------- quadrupeds
export class Quadruped {
  constructor(kind, mat, opts = {}) {
    this.kind = kind;
    this.root = new THREE.Group();
    this.root.scale.setScalar(opts.scale ?? 1);
    const rig = new Rig();
    const bones = (this.bones = rig.by);
    const mk = (name, parent, x, y, z) => rig.bone(name, parent, x, y, z);
    const add = (bone, b) => rig.part(bone, b);
    this.body = mk('body', null, 0, 0, 0);
    let dims;
    if (kind === 'wolf') dims = { h: 0.62, len: 0.95, w: 0.32, fur: opts.dark ? C.FUR_DARK : C.FUR_GREY, back: C.FUR_DARK, leg: 0.32, face: C.WOLF_FACE };
    else if (kind === 'sheep') dims = { h: 0.55, len: 0.8, w: 0.5, fur: C.WOOL, back: C.WOOL, leg: 0.28, face: C.SHEEP_FACE, legTile: C.FUR_DARK };
    else dims = { h: 0.22, len: 0.26, w: 0.2, fur: C.FEATHER, back: C.FEATHER, leg: 0.12, face: C.CHICKEN_FACE, legTile: C.GOLD };
    this.d = dims;
    const torso = mk('torso', this.body, 0, dims.h, 0);
    let b = CB();
    if (kind === 'wolf') {
      b.box({ side: dims.fur, py: dims.back }, dims.w, 0.3, dims.len, M(0, 0.02, 0));
      b.box(dims.fur, dims.w * 1.15, 0.36, 0.35, M(0, 0.05, dims.len / 2 - 0.12));
      b.box(dims.back, dims.w * 0.7, 0.06, dims.len * 0.9, M(0, 0.18, 0));
    } else if (kind === 'sheep') {
      b.box(C.WOOL, dims.w, 0.45, dims.len, M(0, 0.05, 0));
      b.box(C.WOOL, dims.w * 1.1, 0.3, dims.len * 0.8, M(0, 0.18, 0));
    } else {
      b.box(C.FEATHER, dims.w, 0.2, dims.len, M(0, 0.04, 0));
      b.box(C.FEATHER, 0.1, 0.16, 0.12, M(0, 0.14, -0.15, -0.5, 0, 0));
    }
    add(torso, b);
    const head = mk('head', torso, 0, kind === 'chicken' ? 0.14 : 0.12, dims.len / 2 + (kind === 'chicken' ? 0.02 : 0.05));
    b = CB();
    if (kind === 'wolf') {
      b.box({ pz: C.WOLF_FACE, side: dims.fur }, 0.24, 0.22, 0.22, M(0, 0.05, 0.1), { stretch: true });
      b.box({ side: dims.fur, pz: C.FUR_DARK }, 0.13, 0.11, 0.2, M(0, -0.01, 0.28));
      b.box(C.BLACK, 0.05, 0.04, 0.03, M(0, 0.03, 0.385));
      for (const s of [-1, 1]) b.box(dims.back, 0.06, 0.12, 0.04, M(s * 0.08, 0.21, 0.05, 0, 0, s * -0.15));
      const jaw = mk('jaw', head, 0, -0.06, 0.2);
      const jb = CB(); jb.box(dims.fur, 0.11, 0.04, 0.18, M(0, -0.01, 0.07)); jb.box(C.BONE, 0.09, 0.02, 0.02, M(0, 0.015, 0.14)); add(jaw, jb);
    } else if (kind === 'sheep') {
      b.box({ pz: C.SHEEP_FACE, side: C.FUR_DARK }, 0.18, 0.22, 0.24, M(0, 0.02, 0.08), { stretch: true });
      b.box(C.WOOL, 0.2, 0.08, 0.16, M(0, 0.14, 0.02));
      for (const s of [-1, 1]) b.box(C.FUR_DARK, 0.1, 0.04, 0.06, M(s * 0.13, 0.06, 0.04, 0, 0, s * 0.3));
    } else {
      b.box({ pz: C.CHICKEN_FACE, side: C.FEATHER }, 0.09, 0.11, 0.09, M(0, 0.04, 0.02), { stretch: true });
      b.box(C.GOLD, 0.03, 0.025, 0.05, M(0, 0.03, 0.08));
      b.box(C.CLOTH_RED, 0.02, 0.05, 0.07, M(0, 0.12, 0.02));
    }
    add(head, b);
    const legs = [];
    for (const [nx, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const leg = mk('leg' + legs.length, torso, nx * dims.w * 0.32, -0.05, z * dims.len * 0.36);
      b = CB();
      const lt = dims.legTile || dims.fur;
      const lw = kind === 'chicken' ? 0.02 : 0.08;
      b.box(lt, lw, dims.leg, lw, M(0, -dims.leg / 2, 0));
      if (kind !== 'chicken') b.box(kind === 'wolf' ? C.FUR_DARK : C.BLACK, lw * 1.05, 0.06, lw * 1.3, M(0, -dims.leg + 0.03, 0.01));
      else b.box(C.GOLD, 0.06, 0.01, 0.06, M(0, -dims.leg, 0.02));
      add(leg, b);
      legs.push(leg);
    }
    this.legs = legs;
    const tail = mk('tail', torso, 0, 0.1, -dims.len / 2);
    b = CB();
    if (kind === 'wolf') { b.box(dims.fur, 0.09, 0.09, 0.4, M(0, -0.05, -0.18)); b.box(dims.back, 0.08, 0.08, 0.15, M(0, -0.08, -0.38)); }
    else if (kind === 'sheep') b.box(C.WOOL, 0.1, 0.1, 0.1, M(0, -0.05, -0.04));
    else b.box(C.FEATHER, 0.03, 0.16, 0.1, M(0, 0.06, -0.04, -0.4, 0, 0));
    add(tail, b);
    this.mesh = rig.build(mat, kind === 'chicken' ? 0.4 : 1.1, dims.h);
    this.root.add(this.mesh);
    this.t = Math.random() * 10;
    this.phase = Math.random() * 6;
  }

  update(dt, st) {
    this.t += dt;
    const sp = st.speed || 0;
    const B = this.bones;
    const rate = this.kind === 'chicken' ? 14 : 3 + sp * 2.2;
    this.phase += dt * rate * (sp > 0.05 ? 1 : 0);
    const amp = clamp(sp / 3, 0, 1) * (this.kind === 'wolf' ? 0.8 : 0.5);
    const p = this.phase;
    this.legs[0].rotation.x = Math.sin(p) * amp;
    this.legs[3].rotation.x = Math.sin(p) * amp;
    this.legs[1].rotation.x = Math.sin(p + PI) * amp;
    this.legs[2].rotation.x = Math.sin(p + PI) * amp;
    B.torso.position.y = this.d.h + Math.abs(Math.sin(p)) * 0.04 * amp;
    B.tail.rotation.y = Math.sin(this.t * (this.kind === 'wolf' ? 3 : 6)) * 0.3;
    B.tail.rotation.x = this.kind === 'wolf' ? (st.combat ? -0.1 : 0.5) : 0;
    let headX = 0;
    if (st.action === 'graze' || st.action === 'peck') headX = this.kind === 'chicken' ? (Math.sin(this.t * 12) > 0.3 ? 0.9 : 0.2) : 0.9;
    if (st.action === 'howl') headX = -0.9;
    if (st.action === 'attack') { const k = Math.sin(clamp(st.at, 0, 1) * PI); B.torso.rotation.x = -0.25 * k; headX = -0.3 * k; B.torso.position.z = 0.35 * k; }
    else { B.torso.rotation.x = 0; B.torso.position.z = 0; }
    if (st.combat && st.action !== 'attack') headX = 0.25;
    B.head.rotation.x += (headX - B.head.rotation.x) * Math.min(1, dt * 8);
    if (B.jaw) B.jaw.rotation.x = (st.combat ? 0.25 + Math.max(0, Math.sin(this.t * 10)) * 0.2 : 0.05) + (st.action === 'attack' ? 0.5 : 0) + (st.action === 'howl' ? 0.5 : 0);
    if (st.action === 'hit') B.torso.rotation.z = Math.sin(st.at * PI) * 0.3; else B.torso.rotation.z = 0;
    if (st.dead) {
      const d = clamp((st.deathT || 0) / 0.5, 0, 1);
      this.body.rotation.z = d * PI / 2;
      this.body.position.y = d * this.d.w * 0.4;
    } else { this.body.rotation.z = 0; this.body.position.y = 0; }
  }
}


// --------------------------------------------------------------- cloth
// A waving strip of cloth (banners, standards): built as UV-sliced quads whose
// vertices are displaced every frame by travelling waves from the pole edge.
export function makeFlag(tile, w, h, segs, mat) {
  const b = new Batch(1, 8);
  for (let i = 0; i < segs; i++) {
    const x0 = w * i / segs, x1 = w * (i + 1) / segs, u0 = i / segs * 0.999, u1 = (i + 1) / segs * 0.999;
    b.quadPts(new THREE.Matrix4(), [[x0, -h, 0], [x1, -h, 0], [x1, 0, 0], [x0, 0, 0]], [[u0, 0], [u1, 0], [u1, 0.999], [u0, 0.999]], tile);
  }
  const geo = b.geometry();
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const base = Float32Array.from(pos.array);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(w / 2, -h / 2, 0), Math.max(w, h));
  const seed = Math.random() * 10;
  return {
    mesh,
    update(t, strength = 1) {
      const a = pos.array, n = nrm.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = base[i], y = base[i + 1], f = x / w;
        const ph = x * 5.5 - t * 6.2 + y * 1.3 + seed;
        const z = (Math.sin(ph) * 0.11 + Math.sin(x * 11 - t * 10.5 + seed) * 0.025) * f * strength * w;
        const dz = (Math.cos(ph) * 5.5 * 0.11 * f + Math.sin(ph) * 0.11 / w) * strength * w;
        a[i] = x * (1 - 0.06 * Math.abs(Math.sin(ph)) * f); a[i + 1] = y - f * f * 0.06 * (1.4 - strength * 0.4) * h; a[i + 2] = z;
        const l = Math.hypot(dz, 1);
        n[i] = -dz / l; n[i + 1] = 0; n[i + 2] = 1 / l;
      }
      pos.needsUpdate = true; nrm.needsUpdate = true;
    },
  };
}

// --------------------------------------------------------------- the warhorse
export class Horse {
  constructor(mat, opts = {}) {
    this.root = new THREE.Group();
    const rig = new Rig();
    const B = (this.bones = rig.by);
    const mk = (name, parent, x, y, z) => rig.bone(name, parent, x, y, z);
    const add = (bone, b) => rig.part(bone, b);
    const coat = opts.coat ?? C.HORSE, bard = opts.barding ?? null, mane = opts.mane ?? C.FUR_DARK;
    this.h = 1.22;
    this.body = mk('body', null, 0, 0, 0);
    const torso = mk('torso', this.body, 0, this.h, 0);
    let b = CB();
    b.box(coat, 0.54, 0.6, 1.3, M(0, 0, 0), { off: [0.2, 0.1] });
    b.box(coat, 0.5, 0.58, 0.42, M(0, 0.04, 0.68), { off: [0.4, 0.3] });
    b.box(coat, 0.58, 0.56, 0.46, M(0, 0.05, -0.62), { off: [0.1, 0.5] });
    b.box(coat, 0.44, 0.2, 1.2, M(0, -0.32, 0.0));
    if (bard) {
      b.box({ pz: bard, nz: bard, px: bard, nx: bard, py: null, ny: null }, 0.64, 0.62, 1.66, M(0, -0.2, 0.0), { stretch: true });
      b.box(bard, 0.66, 0.06, 1.68, M(0, 0.12, 0.0), { skip: ['ny'] });
      b.box(C.GOLD_TRIM, 0.665, 0.04, 1.69, M(0, -0.5, 0.0), { skip: ['py', 'ny'] });
    }
    if (opts.armored) { b.box(C.PLATE, 0.56, 0.42, 0.12, M(0, 0.04, 0.9)); b.box(C.GOLD_TRIM, 0.57, 0.04, 0.13, M(0, 0.24, 0.9)); }
    b.box(C.LEATHER_DARK, 0.6, 0.1, 0.52, M(0, 0.33, 0.05));
    b.box(C.LEATHER, 0.22, 0.14, 0.07, M(0, 0.42, 0.3, -0.2, 0, 0)); b.box(C.LEATHER, 0.36, 0.18, 0.07, M(0, 0.44, -0.2, 0.2, 0, 0));
    b.box(opts.saddleCloth ?? C.CLOTH_RED, 0.66, 0.36, 0.6, M(0, 0.16, 0.02), { skip: ['py', 'ny'] });
    for (const sx of [-1, 1]) { b.box(C.LEATHER_DARK, 0.02, 0.5, 0.03, M(sx * 0.33, 0.06, 0.05)); b.box(C.PLATE, 0.08, 0.03, 0.12, M(sx * 0.34, -0.2, 0.05)); }
    b.box(C.LEATHER_DARK, 0.56, 0.05, 0.05, M(0, -0.1, 0.42)); b.box(C.LEATHER_DARK, 0.6, 0.05, 0.05, M(0, 0.05, 0.9));
    add(torso, b);
    const neck = mk('neck', torso, 0, 0.2, 0.8);
    b = CB();
    b.box(coat, 0.28, 0.82, 0.4, M(0, 0.32, 0.12, 0.55, 0, 0), { off: [0.3, 0.6] });
    b.box(mane, 0.09, 0.84, 0.12, M(0, 0.42, -0.1, 0.55, 0, 0));
    for (let i = 0; i < 5; i++) b.box(mane, 0.11, 0.14, 0.06, M(0.06, 0.2 + i * 0.14, -0.04 - i * 0.06, 0.55, 0, 0.25));
    if (opts.armored) b.box(C.MAIL, 0.3, 0.6, 0.06, M(0, 0.3, 0.3, 0.55, 0, 0));
    if (bard) b.box(bard, 0.3, 0.6, 0.42, M(0, 0.28, 0.12, 0.55, 0, 0), { skip: ['py', 'ny'] });
    add(neck, b);
    const head = mk('head', neck, 0, 0.66, 0.4);
    b = CB();
    b.box({ pz: C.HORSE_FACE, side: coat }, 0.24, 0.62, 0.3, M(0, -0.2, 0.2, -PI / 4, 0, 0), { stretch: true });
    b.box(coat, 0.2, 0.2, 0.2, M(0, 0.02, -0.02));
    for (const sx of [-1, 1]) b.box(coat, 0.06, 0.15, 0.05, M(sx * 0.07, 0.14, -0.04, -0.25, 0, sx * -0.25));
    b.box(C.LEATHER_DARK, 0.255, 0.035, 0.315, M(0, -0.16, 0.22, -PI / 4, 0, 0)); b.box(C.LEATHER_DARK, 0.255, 0.035, 0.31, M(0, -0.34, 0.37, -PI / 4, 0, 0));
    b.box(C.PLATE, 0.03, 0.03, 0.03, M(0.13, -0.36, 0.38)); b.box(C.PLATE, 0.03, 0.03, 0.03, M(-0.13, -0.36, 0.38));
    if (opts.armored) { b.box(C.PLATE, 0.2, 0.46, 0.04, M(0, -0.18, 0.37, -PI / 4, 0, 0)); b.box(C.GOLD_TRIM, 0.04, 0.46, 0.045, M(0, -0.18, 0.375, -PI / 4, 0, 0)); }
    b.box(mane, 0.1, 0.14, 0.08, M(0, 0.12, 0.1, 0.4, 0, 0));
    add(head, b);
    this.legs = [];
    for (const [sx, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const up = mk('leg' + this.legs.length, torso, sx * 0.18, -0.18, z * 0.6);
      b = CB();
      b.box(coat, 0.16, 0.5, 0.22, M(0, -0.2, 0));
      add(up, b);
      const lo = mk('low' + this.legs.length, up, 0, -0.46, 0);
      b = CB();
      b.box(coat, 0.09, 0.42, 0.1, M(0, -0.2, 0));
      b.box(opts.socks ? C.LINEN : coat, 0.11, 0.12, 0.12, M(0, -0.4, 0.01));
      b.box(C.BLACK, 0.13, 0.08, 0.15, M(0, -0.49, 0.02));
      if (bard && z > 0) b.box(C.FUR_DARK, 0.12, 0.08, 0.13, M(0, -0.36, 0));
      add(lo, b);
      this.legs.push([up, lo]);
    }
    const tail = mk('tail', torso, 0, 0.2, -0.86);
    b = CB();
    b.box(mane, 0.1, 0.18, 0.12, M(0, 0.0, -0.04, 0.6, 0, 0));
    b.box(mane, 0.13, 0.7, 0.1, M(0, -0.38, -0.12, 0.2, 0, 0));
    add(tail, b);
    this.mesh = rig.build(mat, 2.0, 1.2);
    this.root.add(this.mesh);
    this.phase = Math.random() * 6; this.t = Math.random() * 9;
    this.saddle = B.torso;
  }

  // Seat a rider (Humanoid) so it follows the horse's back.
  mount(rider) {
    this.rider = rider;
    rider.root.position.set(0, 0.41 - 0.95 + 0.05, 0.02);
    this.bones.torso.add(rider.root);
  }

  update(dt, st) {
    this.t += dt;
    const B = this.bones, sp = st.speed || 0;
    const gallop = clamp((sp - 4) / 4, 0, 1), moving = sp > 0.2 ? 1 : 0;
    this.phase += dt * (2.4 + sp * 0.75) * moving;
    const p = this.phase;
    const offs = gallop > 0.5 ? [0, 0.12, 0.52, 0.64] : [0, 0.5, 0.75, 0.25];
    const amp = clamp(sp / 3, 0, 1) * (0.5 + gallop * 0.35);
    for (let i = 0; i < 4; i++) {
      const [up, lo] = this.legs[i], ph = p + offs[i] * PI * 2;
      up.rotation.x = Math.sin(ph) * amp * (i < 2 ? 1 : 0.85);
      lo.rotation.x = (i < 2 ? 1 : -1) * Math.max(0, Math.sin(ph + (i < 2 ? -1.2 : 1.2))) * amp * 1.3;
    }
    let rx = Math.sin(p * 1) * 0.07 * gallop, y = this.h + Math.abs(Math.sin(p)) * (0.03 + gallop * 0.09) * moving;
    if (st.rear) { const k = Math.sin(clamp(st.rear, 0, 1) * PI); rx -= 0.7 * k; y += 0.3 * k; this.legs[0][0].rotation.x = -1.4 * k; this.legs[1][0].rotation.x = -1.2 * k; this.legs[0][1].rotation.x = 1.6 * k; this.legs[1][1].rotation.x = 1.4 * k; }
    B.torso.rotation.x = rx; B.torso.position.y = y;
    B.neck.rotation.x = 0.1 * moving - Math.sin(p) * 0.1 * gallop + (st.graze ? 0.9 : 0) + Math.sin(this.t * 0.7) * 0.04;
    B.head.rotation.x = Math.sin(p + 0.5) * 0.08 * amp + (st.graze ? 0.6 : 0);
    B.tail.rotation.x = 0.3 + gallop * 0.6 + Math.sin(this.t * 3) * 0.1;
    B.tail.rotation.y = Math.sin(this.t * 1.7) * 0.25;
    if (st.dead) {
      const d = clamp((st.deathT || 0) / 0.8, 0, 1), e = d * d;
      this.body.rotation.z = e * PI / 2 * (st.fallSide || 1); this.body.position.y = e * 0.3;
      for (const [up] of this.legs) up.rotation.x = 0.4 * e;
    } else { this.body.rotation.z = 0; this.body.position.y = 0; }
  }
}
