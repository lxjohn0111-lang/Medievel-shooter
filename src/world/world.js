// Plans the marches (registers flattening pads before the terrain bake) and
// then raises every battle site: the camps on Ashford Field, the siege of
// Greywall, burning Millbrook, Ravenford Bridge and the Hollow Keep.
import * as THREE from 'three';
import { RNG, distToSegment } from '../core/math.js';
import { PLACES, ROADS, FIELDS, PADS, riverX, riverWidth } from './layout.js';
import { T } from '../render/textures.js';
import { M } from '../render/batch.js';

const PI = Math.PI;

function pad(x, z, rx, rz, rot, opts = {}) {
  const p = { x, z, rx, rz, rot, height: opts.height ?? null, blend: opts.blend ?? 4, yard: opts.yard ?? 0, yardAmt: opts.yardAmt, clear: opts.clear };
  PADS.push(p);
  return p;
}

function nearRoad(x, z, margin) {
  for (const r of ROADS) for (let k = 0; k < r.pts.length - 1; k++) {
    const { d } = distToSegment(x, z, ...r.pts[k], ...r.pts[k + 1]);
    if (d < r.w / 2 + margin) return true;
  }
  return false;
}

const facing = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

export function planWorld() {
  const r = new RNG(1337);
  const plan = { houses: [], specials: [], tents: [], fields: FIELDS };
  const taken = [];
  const free = (x, z, rad) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + rad);
  const P = PLACES.plaza;

  // ---------------------------------------------------------------- Millbrook
  const around = (ang, dist, D) => [P.x + Math.cos(ang) * (dist + D / 2), P.z + Math.sin(ang) * (dist + D / 2)];
  const [tx, tz] = around(-PI / 4, P.r + 3, 7);
  plan.specials.push({ type: 'tavern', x: tx, z: tz, rot: facing(tx, tz, P.x, P.z) });
  pad(tx, tz, 6, 4.5, facing(tx, tz, P.x, P.z), { yard: 3 });
  taken.push({ x: tx, z: tz, r: 8 });
  const [sx, sz] = around(PI * 0.78, P.r + 3, 7);
  plan.specials.push({ type: 'smithy', x: sx, z: sz, rot: facing(sx, sz, P.x, P.z) });
  pad(sx, sz, 6.5, 3.8, facing(sx, sz, P.x, P.z), { yard: 2 });
  taken.push({ x: sx, z: sz, r: 8.5 });
  const chx = P.x - 26, chz = P.z - 22;
  plan.specials.push({ type: 'chapel', x: chx, z: chz, rot: PI / 2 });
  pad(chx + 1.8, chz, 5, 9.2, PI / 2, { yard: 1.5 });
  taken.push({ x: chx, z: chz, r: 12 });
  plan.specials.push({ type: 'graveyard', x: chx + 1, z: chz - 16, rot: PI / 2 });
  pad(chx + 1, chz - 16, 7, 7, PI / 2, { yard: 0, blend: 6 });
  taken.push({ x: chx + 1, z: chz - 16, r: 9 });
  taken.push({ x: P.x, z: P.z, r: P.r + 2 });
  plan.chapel = { x: chx + 7, z: chz };
  const villageRoads = [ROADS[2], ROADS[7], ROADS[9], ROADS[10]];
  for (const road of villageRoads) {
    const pts = road.pts;
    let along = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      for (let t = 0; t < len; t += 1) {
        const px = ax + dx * t, pz = az + dz * t;
        const dv = Math.hypot(px - PLACES.village.x, pz - PLACES.village.z);
        if (dv > PLACES.village.r + 4 || dv < P.r + 4) continue;
        if ((along + t) % 9 > 1) continue;
        for (const side of [-1, 1]) {
          if (!r.chance(0.85)) continue;
          const W = r.range(5.5, 8), D = r.range(4.6, 6.2);
          const nx = -dz * side, nz = dx * side;
          const off = road.w / 2 + 2.2 + D / 2;
          const x = px + nx * off, z = pz + nz * off;
          const rad = Math.max(W, D) / 2 + 1.6;
          if (!free(x, z, rad)) continue;
          let bad = false;
          const rot = Math.atan2(-nx, -nz);
          for (const [cx, cz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2], [0, 0]]) {
            const c = Math.cos(rot), s = Math.sin(rot);
            if (nearRoad(x + cx * c + cz * s, z - cx * s + cz * c, 0.6)) bad = true;
          }
          if (bad) continue;
          taken.push({ x, z, r: rad });
          plan.houses.push({ x, z, rot, w: W, d: D, floors: r.chance(0.5) ? 2 : 1, seed: r.int(1, 99999), burning: r.chance(0.5) });
          pad(x, z, W / 2 + 0.4, D / 2 + 0.4, rot, { yard: 1.8 });
        }
      }
      along += len;
    }
  }
  plan.mill2 = { x: -204, z: -8 };
  pad(plan.mill2.x, plan.mill2.z, 4, 4, 0, { yard: 2, blend: 6 });

  // ---------------------------------------------------------------- Ashford
  pad(PLACES.windmill.x, PLACES.windmill.z, 4, 4, 0, { yard: 2, blend: 6 });
  plan.specials.push({ type: 'barn', x: -64, z: 74, rot: 0.35 });
  pad(-64, 74, 5.5, 4.5, 0.35, { yard: 4 });
  plan.houses.push({ x: -50, z: 92, rot: 0.35 + PI, w: 6.5, d: 5, floors: 1, roof: T.THATCH, seed: 811 });
  pad(-50, 92, 3.6, 3, 0.35 + PI, { yard: 2.5 });
  pad(PLACES.ruins.x, PLACES.ruins.z, 9, 9, 0, { blend: 10 });
  // Sunbanner camp: a ring of pavilions on the ridge
  const SC = PLACES.spawn;
  for (let i = 0; i < 9; i++) {
    const a = -PI / 2 + (i - 4) * 0.36 + PI, d = 19 + (i % 2) * 4;
    const x = SC.x + Math.sin(a) * d, z = SC.z + Math.cos(a) * d + 6;
    plan.tents.push({ kind: 'pav', x, z, rot: facing(x, z, SC.x, SC.z), team: 'sun', big: i === 4 });
    pad(x, z, 3.4, 3.4, 0, { blend: 3 });
  }
  pad(SC.x, SC.z + 4, 4.5, 4.5, 0, { blend: 4 });
  // Red Host vanguard camp
  const RC = PLACES.redCamp;
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * PI * 2 + 0.3, d = 13 + (i % 2) * 3;
    const x = RC.x + Math.cos(a) * d, z = RC.z + Math.sin(a) * d - 4;
    plan.tents.push({ kind: 'tent', x, z, rot: -a + PI / 2, team: 'red', big: i % 3 === 0 });
    pad(x, z, 2.8, 2.8, 0, { blend: 3 });
  }
  // ---------------------------------------------------------------- Greywall
  const CA = PLACES.castle;
  pad(CA.x, CA.z, 27, 27, 0, { blend: 12, clear: 6 });
  const SG = PLACES.siege;
  for (let i = 0; i < 8; i++) {
    const x = SG.x - 26 + (i % 4) * 17 + (i > 3 ? 8 : 0), z = SG.z + 14 + (i > 3 ? 10 : 0);
    plan.tents.push({ kind: 'pav', x, z, rot: PI, team: 'sun', big: i === 5 });
    pad(x, z, 3.2, 3.2, 0, { blend: 3 });
  }
  plan.trebs = [[-62, -150], [-40, -154], [-18, -150]].map(([x, z]) => { pad(x, z, 3, 5, 0, { blend: 4 }); return { x, z }; });
  // ---------------------------------------------------------------- Ravenford
  pad(PLACES.watchtower.x, PLACES.watchtower.z, 3, 3, 0, { yard: 2 });
  pad(PLACES.camp.x, PLACES.camp.z, 20, 20, 0, { blend: 8, clear: 3 });
  // ---------------------------------------------------------------- Hollow Keep
  const DK = PLACES.darkKeep;
  pad(DK.x, DK.z, 25, 25, 0, { blend: 12, clear: 6 });
  pad(DK.x + 26, DK.z + 46, 7, 7, 0.3, { blend: 6 });
  pad(PLACES.meadow.x, PLACES.meadow.z, 8, 8, 0, { blend: 6, clear: 1 });
  plan.taken = taken;
  return plan;
}

// ------------------------------------------------------------------ build
export function buildWorld(plan, A, terrain, colliders) {
  const r = new RNG(77);
  const sites = {};
  const plinth = (id, name, x, z, y = null) => ({ id, name, x, z, y: y ?? A.plinth(x, z) });

  // ================================================= Ashford Field
  A.begin('ashford');
  A.windmill(PLACES.windmill.x, PLACES.windmill.z);
  for (const s of plan.specials) if (s.type === 'barn' && s.x > -100) A.barn(s.x, s.z, s.rot);
  for (const h of plan.houses) if (!('burning' in h)) A.house(h);
  A.haystack(-70, 90, r); A.haystack(-44, 70, r); A.cart(-58, 66, 1.1, r);
  A.ruins(PLACES.ruins.x, PLACES.ruins.z);
  const ruinY = A.spots.ruins.y;
  // Sunbanner camp
  A.begin('suncamp');
  for (const t of plan.tents) if (t.team === 'sun' && t.z > 100) A.pavilion(t.x, t.z, t.rot, T.CLOTH_BLUE, t.big ? T.AWNING_BLUE : (r.chance(0.5) ? T.AWNING_BLUE : T.CLOTH_CREAM), T.BANNER_SUN, t.big);
  const SC = PLACES.spawn;
  A.campfire(SC.x - 6, SC.z + 10, true); A.campfire(SC.x + 8, SC.z + 12);
  A.weaponRack(SC.x + 4, SC.z + 2, 0); A.weaponRack(SC.x - 5, SC.z + 1, 0.2);
  for (const s of [-1, 1]) A.banner(SC.x + s * 4.2, SC.z - 6, terrain.getHeight(SC.x + s * 4.2, SC.z - 6), 0, T.BANNER_SUN, 3.2);
  for (let i = 0; i < 6; i++) A.crate(SC.x + 12 + (i % 3) * 1.1, SC.z + 18 + Math.floor(i / 3) * 1.1, 0, 0.9);
  for (let i = -3; i <= 3; i++) if (Math.abs(i) > 0) A.stakes(SC.x + i * 9, SC.z - 30 + Math.abs(i) * 1.5, 0.05 * i, 7);
  // Red vanguard camp
  A.begin('redcamp');
  const RC = PLACES.redCamp;
  for (const t of plan.tents) if (t.team === 'red') A.tent(t.x, t.z, t.rot, t.big);
  A.campfire(RC.x, RC.z - 4, true);
  for (const s of [-1, 1]) A.banner(RC.x + s * 6, RC.z + 14, terrain.getHeight(RC.x + s * 6, RC.z + 14), PI, T.BANNER_BANDIT, 3.2);
  A.weaponRack(RC.x + 8, RC.z - 8, 0.8);
  for (let i = -2; i <= 2; i++) A.barricade(RC.x + i * 7, RC.z + 22, PI + i * 0.08, 4.5);
  // battlefield wreckage
  A.begin('fieldwreck');
  const b = A.cur;
  for (let i = 0; i < 26; i++) {
    const x = r.range(-70, 80), z = r.range(20, 110);
    if (nearRoad(x, z, 1) || Math.hypot(x - PLACES.ruins.x, z - PLACES.ruins.z) < 16 || Math.hypot(x - PLACES.windmill.x, z - PLACES.windmill.z) < 10) continue;
    const y = terrain.getHeight(x, z), k = r.next();
    if (k < 0.45) for (let j = 0; j < 3; j++) b.box(T.TIMBER, 0.05, 2.2, 0.05, M(x + r.range(-1, 1), y + 0.7, z + r.range(-1, 1), r.range(-0.6, 0.6), 0, r.range(-0.6, 0.6)));
    else if (k < 0.65) { b.cyl(T.WHEEL, 0.55, 0.55, 0.12, 10, M(x, y + 0.1, z, PI / 2, r.next() * 3, 0), { cap: T.WHEEL, stretchCap: true }); b.box(T.PLANKS, 1.6, 0.1, 0.9, M(x + 0.8, y + 0.15, z, 0, r.next() * 3, 0.2)); }
    else if (k < 0.8) A.barricade(x, z, r.next() * 6, r.range(2.5, 4));
    else A.stakes(x, z, r.next() * 6, r.range(3, 6));
  }
  sites.ashford = {
    points: [plinth('A', 'Ashford Farm', -52, 84), plinth('B', 'Windmill Hill', 9, 57), plinth('C', 'The Old Shrine', PLACES.ruins.x, PLACES.ruins.z, ruinY + 0.05)],
    ally: { x: SC.x - 2, z: SC.z - 21, yaw: 0 }, enemy: { x: RC.x, z: RC.z + 4, yaw: PI },
  };

  // ================================================= Greywall
  const CA = PLACES.castle;
  const gw = A.fortress(CA.x, CA.z, { id: 'greywall', S: 24, WH: 9.5, banner: T.BANNER_BANDIT, seed: 31, broken: 0.05 });
  A.begin('siege');
  const SG = PLACES.siege;
  for (const t of plan.tents) if (t.team === 'sun' && t.z < -100) A.pavilion(t.x, t.z, t.rot, T.CLOTH_BLUE, t.big ? T.AWNING_BLUE : T.CLOTH_CREAM, T.BANNER_SUN, t.big);
  const trebs = plan.trebs.map((t) => A.trebuchet(t.x, t.z, facing(t.x, t.z, CA.x, CA.z + 20), { target: { x: CA.x + (t.x - CA.x) * 0.6, z: CA.z + 22 } }));
  for (let i = 0; i < 7; i++) A.barricade(CA.x - 30 + i * 10, -166 + (i % 2) * 2, PI + (i - 3) * 0.05, 4.5);
  A.siegeTower(CA.x - 16, CA.z + 31, PI);
  A.campfire(SG.x - 8, SG.z + 2, true); A.campfire(SG.x + 12, SG.z + 4);
  for (const s of [-1, 1]) A.brazier(CA.x + s * 7, -164);
  for (const s of [-1, 1]) A.banner(SG.x + s * 10, SG.z - 6, terrain.getHeight(SG.x + s * 10, SG.z - 6), PI, T.BANNER_SUN, 3.2);
  for (let i = 0; i < 5; i++) A.crate(SG.x + 20 + (i % 2), SG.z + 2 + i * 1.1, 0.3, 0.9);
  A.weaponRack(SG.x - 18, SG.z, PI / 2);
  // ladders leaning against the curtain wall
  for (const lx of [-14, 12]) {
    const x = CA.x + lx, z = CA.z + 24 + 3.6, y = terrain.getHeight(x, z);
    for (const s of [-0.3, 0.3]) A.cur.box(T.TIMBER, 0.09, 10.5, 0.09, M(x + s, y + 4.9, z, -0.34, 0, 0));
    for (let k = 0; k < 18; k++) A.cur.box(T.TIMBER, 0.6, 0.05, 0.06, M(x, y + 0.4 + k * 0.55, z - k * 0.55 * 0.35));
  }
  sites.greywall = {
    fort: gw, trebs,
    points: [plinth('A', 'The Barbican Road', gw.gateOut.x, gw.gateOut.z + 4), plinth('B', 'The Gatehouse', gw.gateIn.x - 4, gw.gateIn.z), plinth('C', 'Greywall Keep', gw.keep.x + 5, gw.keep.z)],
    ally: { x: SG.x, z: SG.z - 6, yaw: 0 }, enemy: { x: gw.court.x, z: gw.court.z, yaw: PI },
  };

  // ================================================= Millbrook
  A.begin('village');
  const VP = PLACES.plaza;
  for (const s of plan.specials) {
    if (s.type === 'tavern') A.tavern(s.x, s.z, s.rot);
    if (s.type === 'smithy') A.smithy(s.x, s.z, s.rot);
    if (s.type === 'chapel') A.chapel(s.x, s.z, s.rot);
    if (s.type === 'graveyard') A.graveyard(s.x, s.z, s.rot, r);
  }
  for (const h of plan.houses) if ('burning' in h) { if (h.burning) A.burningHouse(h, 'millbrook'); else A.house(h); }
  A.well(VP.x, VP.z);
  for (const a of [0.85, 2.18, 3.9]) { const x = VP.x + Math.cos(a) * 9, z = VP.z + Math.sin(a) * 9; A.stall(x, z, Math.atan2(VP.x - x, VP.z - z), r, a > 2 ? T.AWNING_BLUE : T.AWNING_RED); }
  for (const deg of [30, 125, 230, 330]) { const a = deg * PI / 180; A.lamppost(VP.x + Math.cos(a) * (VP.r + 0.8), VP.z + Math.sin(a) * (VP.r + 0.8)); }
  A.windmill(plan.mill2.x, plan.mill2.z);
  for (let i = 0; i < 4; i++) A.barricade(VP.x + 30 + (i % 2) * 3, VP.z - 10 + i * 6, PI / 2 + r.range(-0.2, 0.2), 4);
  for (let i = 0; i < 3; i++) A.barricade(VP.x - 8 + i * 6, VP.z - 30, r.range(-0.2, 0.2), 4);
  for (let i = 0; i < 12; i++) {
    const a = r.next() * PI * 2, d = r.range(VP.r + 2, 34), x = VP.x + Math.cos(a) * d, z = VP.z + Math.sin(a) * d;
    if (nearRoad(x, z, 0.5) || plan.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r)) continue;
    const k = r.next();
    if (k < 0.4) A.barrel(x, z, r.next() * 6, r); else if (k < 0.7) A.crate(x, z, r.next() * 6, r.range(0.6, 0.9)); else A.cart(x, z, r.next() * 6, r);
  }
  // farms around the village
  A.begin('farms');
  for (const f of FIELDS) {
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    const corner = (lx, lz) => [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
    const hw = f.w / 2 + 1, hd = f.d / 2 + 1;
    const pts = [corner(-hw, -hd), corner(hw, -hd), corner(hw, hd), corner(-hw, hd), corner(-hw, -hd)];
    for (let k = 0; k < 4; k++) {
      const [ax, az] = pts[k], [bx2, bz2] = pts[k + 1];
      const segs = []; let cur = null;
      const n = Math.ceil(Math.hypot(bx2 - ax, bz2 - az) / 2.2);
      for (let i = 0; i <= n; i++) {
        const x = ax + (bx2 - ax) * i / n, z = az + (bz2 - az) * i / n;
        if (nearRoad(x, z, 1.2) || (k === 0 && Math.abs(i - n / 2) < 1)) { if (cur && cur.length > 1) segs.push(cur); cur = null; continue; }
        if (!cur) cur = [];
        cur.push([x, z]);
      }
      if (cur && cur.length > 1) segs.push(cur);
      for (const sg of segs) A.fence(sg);
    }
    if (r.chance(0.6)) A.scarecrow(...corner(r.range(-f.w / 4, f.w / 4), r.range(-f.d / 4, f.d / 4)), r.next() * 6);
  }
  sites.millbrook = {
    points: [plinth('A', 'Millbrook Square', VP.x + 3, VP.z + 4), plinth('B', 'The Chapel', plan.chapel.x + 2, plan.chapel.z + 3), plinth('C', 'The Old Mill', plan.mill2.x + 6, plan.mill2.z + 6)],
    ally: { x: VP.x, z: VP.z, yaw: -PI / 2 }, enemy: { x: VP.x + 70, z: VP.z - 10, yaw: -PI / 2 },
  };

  // ================================================= Ravenford
  A.begin('ravenford');
  const BR = PLACES.bridge;
  const blen = riverWidth(BR.z) + 18;
  const btop = A.stoneBridge(BR.x, BR.z, blen, 0, 5.2);
  A.watchtower(PLACES.watchtower.x, PLACES.watchtower.z);
  for (const s of [-1, 1]) A.barricade(BR.x - blen / 2 - 6, BR.z + s * 5, PI / 2, 4);
  for (let i = 0; i < 3; i++) A.stakes(BR.x - blen / 2 - 14, BR.z - 12 + i * 12, PI / 2 + 0.05 * (i - 1), 6);
  for (const s of [-1, 1]) A.banner(BR.x - blen / 2 - 3, BR.z + s * 3.6, terrain.getHeight(BR.x - blen / 2 - 3, BR.z + s * 3.6), PI / 2, T.BANNER_SUN, 2.8);
  for (const s of [-1, 1]) A.banner(BR.x + blen / 2 + 3, BR.z + s * 3.6, terrain.getHeight(BR.x + blen / 2 + 3, BR.z + s * 3.6), -PI / 2, T.BANNER_BANDIT, 2.8);
  for (let i = 0; i < 4; i++) A.barricade(BR.x + blen / 2 + 12 + (i % 2) * 4, BR.z - 9 + i * 6, -PI / 2, 4);
  A.camp(PLACES.camp.x, PLACES.camp.z);
  A.begin('ravencamp2');
  for (let i = 0; i < 4; i++) A.tent(PLACES.camp.x - 34 + i * 5, PLACES.camp.z + 24 + (i % 2) * 4, 0.4, false);
  A.campfire(PLACES.watchtower.x + 6, PLACES.watchtower.z + 4);
  const westX = BR.x - blen / 2 - 1, eastX = BR.x + blen / 2 + 1;
  sites.ravenford = {
    bridge: { x: BR.x, z: BR.z, len: blen, top: btop, westX, eastX },
    points: [plinth('A', 'Ravenford Bridge', eastX + 5, BR.z + 4), plinth('B', 'The East Bank', 136, -50), plinth('C', "Vargoth's Warcamp", PLACES.camp.x + 2, PLACES.camp.z + 4)],
    ally: { x: westX - 22, z: BR.z, yaw: -PI / 2 }, enemy: { x: PLACES.camp.x - 6, z: PLACES.camp.z + 6, yaw: PI / 2 },
  };

  // ================================================= The Hollow Keep
  const DK = PLACES.darkKeep;
  const hk = A.fortress(DK.x, DK.z, { id: 'hollow', S: 23, WH: 10, dark: true, banner: T.BANNER_HOLLOW, seed: 66, broken: 0.12, keepW: 18, keepH: 24 });
  A.begin('hollowroad');
  A.graveyard(DK.x + 26, DK.z + 46, 0.3, r);
  for (let i = 0; i < 8; i++) { const x = DK.x + r.range(-30, 30), z = DK.z + r.range(30, 60); if (!nearRoad(x, z, 1)) A.brazier(x, z); }
  for (let i = 0; i < 10; i++) {
    const x = DK.x + r.range(-34, 34), z = DK.z + r.range(30, 75), y = terrain.getHeight(x, z);
    if (nearRoad(x, z, 1)) continue;
    A.cur.box(T.BONES, 1.2, 0.3, 1.0, M(x, y + 0.1, z, 0, r.next() * 3, 0), { stretch: true });
    if (r.chance(0.5)) A.cur.box(T.TIMBER, 0.12, 3.2, 0.12, M(x + 0.6, y + 1.5, z, 0.1, 0, 0.08));
  }
  for (const s of [-1, 1]) A.banner(DK.x + s * 8, DK.z + 40, terrain.getHeight(DK.x + s * 8, DK.z + 40), PI, T.BANNER_HOLLOW, 3.4);
  sites.hollow = {
    fort: hk,
    points: [plinth('A', 'The Road of Bones', hk.gateOut.x, hk.gateOut.z + 8), plinth('B', 'The Black Gate', hk.gateIn.x + 4, hk.gateIn.z)],
    boss: { x: hk.court.x, z: hk.court.z - 2 },
    ally: { x: DK.x + 6, z: DK.z + 70, yaw: 0 }, enemy: { x: hk.court.x, z: hk.court.z, yaw: PI },
  };

  // ================================================= scenery
  A.begin('quarry');
  const Q = PLACES.quarry;
  for (let i = 0; i < 8; i++) {
    const x = Q.x + r.range(-12, 12), z = Q.z + r.range(-10, 10);
    const y = terrain.getHeight(x, z), s = r.range(0.6, 1.3);
    A.cur.box(T.CASTLE, 1.4 * s, 0.9 * s, 1.0 * s, M(x, y + 0.45 * s, z, 0, r.next() * 3, 0));
    colliders.addBox(x, z, 0.7 * s, 0.6 * s, 0, { tag: 'block', y1: y + 0.9 * s });
  }
  A.tent(Q.x - 12, Q.z + 4, 0.6);
  return { sites };
}
