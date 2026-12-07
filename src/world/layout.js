// The hand-designed layout of the Marches of Aurel, where the Sunbanner holds
// the border against the Red Host: battle sites, camps, roads and the river.
export const WORLD = { size: 640, half: 320, play: 268 };

// River from the northern mountains to Mirrormere in the south-east.
export function riverX(z) {
  return 95 + 16 * Math.sin(z * 0.0105 + 0.4) + 7 * Math.sin(z * 0.029 + 2.1) - 10 * Math.sin(z * 0.004);
}
export function riverWidth(z) { return 8 + 2.5 * Math.sin(z * 0.02) + (z > 140 ? (z - 140) * 0.05 : 0); }
export function waterLevel(z) { return 1.2 - z * 0.0028; }
export const RIVER_Z0 = -300, RIVER_Z1 = 172;

const BRIDGE_Z = -40;

export const PLACES = {
  // Ashford Field: the great open battle in the heart of the marches
  field: { x: 0, z: 62, r: 72, name: 'Ashford Field' },
  windmill: { x: 2, z: 50, name: 'Windmill Hill' },
  farm: { x: -60, z: 80, name: 'Ashford Farm' },
  ruins: { x: 64, z: 64, r: 30, name: 'The Old Shrine' },
  spawn: { x: 0, z: 152, name: 'Sunbanner Camp' },
  meadow: { x: 0, z: 168, r: 40 },
  redCamp: { x: 18, z: -22, r: 24, name: 'Red Host Vanguard' },
  // Greywall: the stolen castle on its hill and the Sunbanner siege lines
  castle: { x: -40, z: -212, r: 40, name: 'Greywall Castle' },
  siege: { x: -40, z: -138, r: 30, name: 'The Siege Lines' },
  // Millbrook: the village the Red Host put to the torch
  village: { x: -165, z: 22, r: 46, name: 'Millbrook' },
  plaza: { x: -165, z: 22, r: 12 },
  // Ravenford: the stone bridge over the Aurel and the warband's camp beyond
  bridge: { x: riverX(BRIDGE_Z), z: BRIDGE_Z, name: 'Ravenford Bridge' },
  watchtower: { x: riverX(BRIDGE_Z) - 20, z: BRIDGE_Z + 14, name: 'Ravenford Tower' },
  camp: { x: 168, z: -62, r: 26, name: "Vargoth's Warcamp" },
  // The Hollow Keep: the black fortress where the war began
  darkKeep: { x: -178, z: -168, r: 40, name: 'The Hollow Keep' },
  // scenery
  lake: { x: 122, z: 206, r: 42, name: 'Mirrormere' },
  quarry: { x: -212, z: 118, r: 24, name: 'The Old Quarry' },
};

// Open ground kept clear of forest so armies can fight across it.
export const CLEAR = [
  { x: 0, z: 62, r: 95, k: 0.75 },
  { x: 0, z: 150, r: 50, k: 0.7 },
  { x: 14, z: -18, r: 45, k: 0.6 },
  { x: -40, z: -150, r: 60, k: 0.75 },
  { x: -40, z: -212, r: 50, k: 0.6 },
  { x: -165, z: 22, r: 70, k: 0.6 },
  { x: PLACES.bridge.x, z: BRIDGE_Z, r: 55, k: 0.6 },
  { x: 168, z: -62, r: 36, k: 0.35 },
  { x: -178, z: -168, r: 55, k: 0.6 },
  { x: -170, z: -80, r: 40, k: 0.35 },
];

// Roads: polylines with width.
export const ROADS = [
  { w: 3.8, pts: [[0, 152], [2, 120], [4, 92], [3, 66], [2, 50]] },
  { w: 3.4, pts: [[2, 50], [6, 22], [12, 0], [18, -22]] },
  { w: 3.2, pts: [[2, 50], [-30, 44], [-70, 36], [-112, 28], [-150, 24], [-165, 22]] },
  { w: 2.6, pts: [[-30, 44], [-46, 62], [-58, 76]] },
  { w: 2.8, pts: [[2, 50], [30, 56], [52, 62]] },
  { w: 3.4, pts: [[18, -22], [44, -30], [70, -36], [PLACES.bridge.x - 10, BRIDGE_Z], [PLACES.bridge.x + 12, BRIDGE_Z], [134, -46], [152, -54]] },
  { w: 3.6, pts: [[18, -22], [0, -60], [-22, -100], [-36, -128], [-40, -160], [-40, -186]] },
  { w: 3.0, pts: [[-165, 22], [-168, -20], [-172, -70], [-176, -110], [-178, -144]] },
  { w: 2.8, pts: [[0, 152], [36, 168], [70, 180], [96, 186]] },
  { w: 2.6, pts: [[-165, 22], [-188, 60], [-205, 100]] },
  { w: 2.6, pts: [[-150, 24], [-120, -10], [-80, -60], [-50, -110]] },
];

// Flattened building pads get registered here by world builders before terrain bake.
export const PADS = [];
export function addPad(x, z, rx, rz, rot, height = null, blend = 4) {
  PADS.push({ x, z, rx, rz, rot, height, blend });
}

// Wheat fields (rotated rectangles).
export const FIELDS = [
  { x: -42, z: 108, w: 40, d: 24, rot: 0.15 },
  { x: 44, z: 104, w: 34, d: 22, rot: -0.2 },
  { x: -84, z: 58, w: 30, d: 22, rot: 0.35 },
  { x: -128, z: 62, w: 36, d: 24, rot: 0.2 },
  { x: -206, z: 34, w: 30, d: 40, rot: -0.15 },
  { x: -140, z: -24, w: 30, d: 22, rot: 0.5 },
  { x: 40, z: 8, w: 30, d: 20, rot: -0.3 },
];

export function inRect(px, pz, r, margin = 0) {
  const c = Math.cos(r.rot), s = Math.sin(r.rot);
  const dx = px - r.x, dz = pz - r.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= r.w / 2 + margin && Math.abs(lz) <= r.d / 2 + margin;
}
