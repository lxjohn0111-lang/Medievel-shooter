// The war: five campaign battles across the Marches of Aurel plus the endless
// Last Stand. A Battle owns the capture banners, the tickets, the order of
// battle for both hosts, reinforcements, scripted set-pieces (lancer charges,
// trebuchet barrages, gate breaches, bosses) and the win/loss rules.
import * as THREE from 'three';
import { makeFlag, CB } from '../entities/models.js';
import { M } from '../render/batch.js';
import { C } from '../render/textures.js';
import { clamp, angleDiff } from '../core/math.js';

const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);

const SUN_LINE = ['sunFoot', 'sunSpear', 'sunFoot', 'sunArcher', 'sunSpear', 'sunFoot', 'sunXbow', 'sunKnight', 'sunSpear', 'sunArcher', 'sunFoot', 'sunBanner'];
const RED_LINE = ['redRaider', 'redSword', 'redRaider', 'redArcher', 'redPike', 'redRaider', 'redSword', 'redXbow', 'redKnight', 'redBerserker', 'redRaider', 'redBanner'];
const DEAD_LINE = ['skeleton', 'skeleton', 'skelSpear', 'skelArcher', 'skeleton', 'skelSpear', 'hollowKnight', 'skeleton', 'skelArcher', 'skeleton'];

export const BATTLES = [
  {
    id: 'ashford', site: 'ashford', name: 'The Battle of Ashford Field', sub: 'Seize the banners. Break the Red vanguard.',
    mode: 'conquest', time: 0.36, tickets: { sun: 130, red: 150 }, size: { sun: 20, red: 24 }, sun: SUN_LINE, red: RED_LINE,
    intro: 'Men of the Sun! The Red Host has crossed into Aurel. Take the banners — and let them see what we are made of!',
    events: [{ at: 55, type: 'cavalry', team: 'red', n: 4, title: 'Red Lancers!', sub: 'Cavalry charge from the north' }, { at: 105, type: 'cavalry', team: 'sun', n: 4, title: 'The Sun Lancers Ride', sub: 'Ser Edric sends the horse' }, { at: 170, type: 'cavalry', team: 'red', n: 5, title: 'Red Lancers!', sub: 'They come again' }],
  },
  {
    id: 'greywall', site: 'greywall', name: 'The Siege of Greywall', sub: 'Take the road. Breach the gate. Storm the keep.',
    mode: 'rush', time: 0.47, tickets: { sun: 170 }, size: { sun: 22, red: 20 }, sun: SUN_LINE, red: RED_LINE, gate: 'trebuchet', wallArchers: 9, trebuchets: true,
    intro: 'Greywall was ours before the Red Host took it by treachery. Clear the barbican road and our trebuchets will open that gate!',
    events: [{ at: 80, type: 'cavalry', team: 'red', n: 3, title: 'Sally from the Postern!', sub: 'Red Lancers ride out', fromEnemy: true }],
  },
  {
    id: 'millbrook', site: 'millbrook', name: 'The Burning of Millbrook', sub: 'Hold the village until the dawn.',
    mode: 'defend', time: 0.9, duration: 240, tickets: { sun: 120 }, size: { sun: 18, red: 22 }, sun: SUN_LINE, red: RED_LINE, fires: 'millbrook',
    intro: 'They have put Millbrook to the torch! Every villager we save is a debt repaid. Hold the square, the chapel and the mill until dawn!',
    events: [{ at: 70, type: 'cavalry', team: 'red', n: 4, title: 'Riders in the Night!', sub: 'Red Lancers on the east road' }, { at: 150, type: 'cavalry', team: 'red', n: 5, title: 'Red Lancers!', sub: 'They mean to break the square' }, { at: 200, type: 'surge', team: 'red', n: 10, title: 'The Final Assault', sub: 'Vargoth throws everything at you' }],
  },
  {
    id: 'ravenford', site: 'ravenford', name: 'The Crossing at Ravenford', sub: 'Take the bridge. Slay Vargoth the Red.',
    mode: 'rush', time: 0.265, tickets: { sun: 180 }, size: { sun: 22, red: 22 }, sun: SUN_LINE, red: RED_LINE, boss: { type: 'vargoth', at: 2 },
    intro: 'Vargoth waits beyond the river with the whole of his host. Take the bridge, take the bank, and bring me his head!',
    events: [{ at: 40, type: 'cavalry', team: 'sun', n: 4, title: 'The Sun Lancers Ride', sub: 'Across the ford!' }, { at: 120, type: 'cavalry', team: 'red', n: 4, title: 'Red Lancers!', sub: 'Vargoth\'s own guard' }],
  },
  {
    id: 'hollow', site: 'hollow', name: 'The Hollow Keep', sub: 'Break the Black Gate. Destroy the Hollow King.',
    mode: 'rush', time: 0.8, tickets: { sun: 170 }, size: { sun: 22, red: 22 }, sun: SUN_LINE, red: DEAD_LINE, undead: true, gate: 'sappers', wallArchers: 7, boss: { type: 'hollowKing', at: 'court' },
    intro: 'This is where the war began. Vargoth served a darker master — the Hollow King. Break his gate and end this forever!',
    events: [],
  },
];
export const LAST_STAND = {
  id: 'laststand', site: 'ashford', name: 'The Last Stand', sub: 'Hold Windmill Hill against endless waves.',
  mode: 'waves', time: 0.76, tickets: { sun: 9999 }, size: { sun: 12, red: 14 }, sun: SUN_LINE, red: RED_LINE,
  intro: 'No retreat. No surrender. Hold the hill as long as there is breath in you!', events: [],
};

// ------------------------------------------------------------------ capture banner
class Point {
  constructor(battle, p, idx) {
    const g = battle.g;
    this.b = battle; this.id = p.id; this.name = p.name; this.idx = idx;
    this.x = p.x; this.z = p.z; this.y = p.y ?? g.terrain.getHeight(p.x, p.z);
    this.r = 9; this.prog = 0; this.owner = null; this.locked = false; this.contested = false;
    this.count = { sun: 0, red: 0 };
    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);
    const b = CB();
    b.cyl(C.WOOD, 0.07, 0.09, 8.6, 8, M(0, -0.2, 0));
    b.lathe(C.GOLD, [[0, 8.35], [0.12, 8.42], [0.09, 8.6], [0.03, 8.75], [0.0, 8.95]], 8, M(0, 0, 0));
    b.cyl(C.LEATHER_DARK, 0.1, 0.1, 0.25, 8, M(0, 1.4, 0));
    const pole = new THREE.Mesh(b.geometry(), g.mats.charShiny);
    pole.castShadow = true;
    this.group.add(pole);
    this.flags = {};
    for (const [k, tile] of [['sun', C.FLAG_SUN], ['red', C.FLAG_RED], ['none', C.LINEN]]) {
      const f = makeFlag(tile, 1.7, 1.15, 10, g.mats.charFlag);
      f.mesh.position.set(0.08, 8.3, 0);
      f.mesh.visible = k === 'none';
      this.group.add(f.mesh);
      this.flags[k] = f;
    }
    this.group.rotation.y = 0.6;
    g.scene.add(this.group);
    // glowing ring on the ground marking the banner's reach
    const N = 72, pos = [], idxs = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * PI * 2;
      for (const rr of [this.r - 0.28, this.r + 0.28]) {
        const x = this.x + Math.cos(a) * rr, z = this.z + Math.sin(a) * rr;
        pos.push(x - this.x, g.groundAt(x, z, this.y + 2) + 0.12 - this.y, z - this.z);
      }
      if (i < N) { const k = i * 2; idxs.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idxs);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    this.ring = new THREE.Mesh(rg, this.ringMat);
    this.ring.position.copy(this.group.position);
    this.ring.renderOrder = 5;
    g.scene.add(this.ring);
    this.t = Math.random() * 10;
  }
  setOwner(o) {
    this.owner = o; this.prog = o === 'sun' ? 1 : o === 'red' ? -1 : 0;
  }
  dispose() { this.b.g.scene.remove(this.group); this.b.g.scene.remove(this.ring); }
  update(dt, near) {
    this.t += dt;
    const side = this.prog > 0.001 ? 'sun' : this.prog < -0.001 ? 'red' : 'none';
    for (const k in this.flags) this.flags[k].mesh.visible = k === side;
    const f = this.flags[side];
    f.mesh.position.y = side === 'none' ? 8.3 : 2.2 + 6.1 * Math.abs(this.prog);
    if (near) f.update(this.t, 1.1);
    const col = this.locked ? 0x606060 : this.contested ? (Math.sin(this.t * 8) > 0 ? 0xffffff : 0xffb040) : side === 'sun' ? 0x4a8cff : side === 'red' ? 0xff3a2a : 0xf0e6c8;
    this.ringMat.color.setHex(col);
    this.ringMat.opacity = this.locked ? 0.15 : 0.32 + Math.sin(this.t * 2.5) * 0.08;
  }
}

// ------------------------------------------------------------------ battle
export class Battle {
  constructor(game, def, opts = {}) {
    this.g = game; this.def = def;
    this.tier = opts.tier || 0;
    this.site = game.worldInfo.sites[def.site];
    this.mode = def.mode;
    this.t = 0; this.live = false; this.over = false; this.result = null;
    this.tickets = { sun: def.tickets.sun, red: def.tickets.red ?? Infinity };
    this.maxTickets = { ...this.tickets };
    this.size = { sun: def.size.sun, red: Math.round(def.size.red * (1 + this.tier * 0.15)) };
    this.rosterI = { sun: 0, red: 0 };
    this.spawnT = 0; this.orderT = 0; this.bleedT = 0;
    this.events = def.events.map((e) => ({ ...e, done: false }));
    this.stats = { kills: 0, captures: 0, headshots: 0, deaths: 0, bestStreak: 0, assists: 0, damage: 0, gold: 0, xp: 0, medals: [] };
    this.active = 0; this.wave = 0;
  }

  get name() { return this.def.name; }

  setup() {
    const g = this.g, def = this.def, site = this.site, army = g.army;
    army.clear(); g.proj.clear();
    army.forts = [];
    army.hold = true; army.cheer = null;
    // time of day
    g.day.time = def.time; g.day.daySeconds = 4800;
    // the fires of Millbrook
    for (const f of g.arch.fires) if (f.site) f.lit = f.site === def.fires;
    for (const l of g.arch.lights) if (l.site) l.lit = l.site === def.fires;
    for (const s of g.arch.warSmoke) s.on = s.site === def.fires;
    g.fx.relight?.();
    // fortresses and their gates
    const fort = site.fort;
    if (fort) this.resetGate(fort);
    for (const f of [g.worldInfo.sites.greywall.fort, g.worldInfo.sites.hollow.fort]) if (f !== fort) this.resetGate(f, true);
    if (fort) {
      this.fort = { cx: fort.cx, cz: fort.cz, S: fort.S, gateIn: fort.gateIn, gateOut: fort.gateOut, open: !def.gate, inside: (p) => Math.abs(p.x - fort.cx) < fort.S - 0.6 && Math.abs(p.z - fort.cz) < fort.S - 0.6 };
      army.forts.push(this.fort);
    }
    // banners
    if (this.points) for (const p of this.points) p.dispose();
    const pts = def.mode === 'waves' ? [site.points[1]] : site.points;
    this.points = pts.map((p, i) => new Point(this, p, i));
    if (def.mode === 'rush') { this.points.forEach((p, i) => { p.setOwner('red'); p.locked = i > 0; }); this.active = 0; }
    if (def.mode === 'defend' || def.mode === 'waves') this.points.forEach((p) => p.setOwner('sun'));
    if (def.boss && def.boss.at !== 'court') this.points[def.boss.at].locked = true;
    // arena bounds for the lancers
    const xs = [site.ally.x, site.enemy.x, ...pts.map((p) => p.x)], zs = [site.ally.z, site.enemy.z, ...pts.map((p) => p.z)];
    army.bounds = { x0: Math.min(...xs) - 30, x1: Math.max(...xs) + 30, z0: Math.min(...zs) - 30, z1: Math.max(...zs) + 30 };
    // the hosts draw up in battle lines
    this.formUp('sun', this.size.sun);
    if (def.mode !== 'waves') this.formUp('red', this.size.red);
    if (def.wallArchers && fort) this.manWalls(fort, def.wallArchers);
    if (def.boss && def.boss.at !== 'court') {
      const bp = this.points[def.boss.at];
      this.boss = army.spawn(def.boss.type, bp.x + 2, bp.z - 3, 0, { order: { x: bp.x, z: bp.z, r: 5 } });
    }
    // Ser Edric rides out before the line and turns to address his men
    const a = this.formBase || site.ally;
    const fwd = this.fwd(a.yaw);
    const cx = a.x + fwd.x * 5, cz = a.z + fwd.z * 5;
    this.captain = army.spawn('sunCaptain', cx, cz, a.yaw, { slot: { x: cx, z: cz, yaw: a.yaw } });
    // the knight stands in the second rank, his brothers shoulder to shoulder
    const pp = { x: a.x - fwd.x * 2.4, y: 0, z: a.z - fwd.z * 2.4 };
    g.player.spawn(pp.x, pp.z, a.yaw);
    this.orders(true);
    this.introT = 0;
  }

  fwd(yaw) { return { x: -Math.sin(yaw), z: -Math.cos(yaw) }; }

  formUp(team, n) {
    const g = this.g, site = this.site;
    const base = team === 'sun' ? (this.mode === 'waves' ? this.allyBase() : site.ally) : this.enemyBase();
    if (team === 'sun') this.formBase = base;
    const f = this.fwd(base.yaw), r = { x: -f.z, z: f.x };
    const roster = this.roster(team);
    const cols = 10;
    // melee in front, missile troops behind
    const order = [];
    for (let i = 0; i < n; i++) order.push(roster[(this.rosterI[team]++) % roster.length]);
    // standards on the flank, melee in front, missile troops behind
    const rank = (t) => (t.includes('Banner') ? -1 : t.includes('Archer') || t.includes('Xbow') ? 1 : 0);
    order.sort((a, b) => rank(a) - rank(b));
    order.forEach((type, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const x = base.x + r.x * (col - (cols - 1) / 2) * 1.9 - f.x * row * 2.4 + rnd(-0.3, 0.3);
      const z = base.z + r.z * (col - (cols - 1) / 2) * 1.9 - f.z * row * 2.4 + rnd(-0.3, 0.3);
      const p = { x, y: 0, z };
      // leave room in the second rank for the knight
      if (team === 'sun' && row === 1 && Math.abs(col - (cols - 1) / 2) < 0.6) { const sg = Math.sign(col - (cols - 1) / 2); p.x += r.x * 0.6 * sg; p.z += r.z * 0.6 * sg; }
      g.colliders.resolve(p, 0.5, 1.8);
      g.army.spawn(type, p.x, p.z, base.yaw + PI, { slot: { x: p.x, z: p.z, yaw: base.yaw + PI } });
    });
  }

  roster(team) { return team === 'sun' ? this.def.sun : this.def.red; }

  enemyBase() {
    const site = this.site;
    if (this.mode === 'rush') {
      // the defenders muster behind the banner under attack
      const p = this.points[Math.min(this.active, this.points.length - 1)];
      const nxt = this.points[Math.min(this.active + 1, this.points.length - 1)];
      const e = site.enemy;
      if (this.fort && !this.fort.open && p === this.points[0]) return { x: p.x + rnd(-6, 6), z: p.z - 12, yaw: e.yaw };
      return { x: (nxt.x + e.x) / 2, z: (nxt.z + e.z) / 2, yaw: e.yaw };
    }
    if (this.mode === 'waves') {
      const p = this.points[0], a = rnd(0, PI * 2);
      return { x: p.x + Math.cos(a) * 70, z: p.z + Math.sin(a) * 70, yaw: Math.atan2(Math.cos(a), Math.sin(a)) };
    }
    return site.enemy;
  }
  allyBase() {
    const site = this.site;
    if (this.mode === 'waves') { const p = this.points[0]; return { x: p.x + rnd(-4, 4), z: p.z + 8 + rnd(-3, 3), yaw: site.ally.yaw }; }
    if (this.mode === 'rush' && this.active > 0) {
      const p = this.points[this.active - 1];
      return { x: p.x + rnd(-4, 4), z: p.z + rnd(-4, 4), yaw: site.ally.yaw };
    }
    if (this.mode === 'conquest') {
      // spawn at a held banner that is not under threat, nearest the fight
      let best = null, bd = 1e9;
      for (const p of this.points) if (p.owner === 'sun' && !p.contested && p.count.red === 0) { const d = Math.hypot(p.x - site.enemy.x, p.z - site.enemy.z); if (d < bd) { bd = d; best = p; } }
      if (best && Math.random() < 0.5) return { x: best.x + rnd(-5, 5), z: best.z + rnd(-5, 5), yaw: site.ally.yaw };
    }
    return site.ally;
  }

  manWalls(fort, n) {
    const spots = fort.wallSpots.filter((s) => !s.tower && s.z > fort.cz - 4);
    spots.sort((a, b) => b.z - a.z);
    const types = this.def.undead ? ['skelArcher'] : ['redArcher', 'redXbow'];
    for (let i = 0; i < Math.min(n, spots.length); i++) {
      const s = spots[i];
      const u = this.g.army.spawn(types[i % types.length], s.x, s.z, s.face, { post: { face: s.face }, y: s.y });
      u.pos.y = s.y;
    }
  }

  resetGate(fort, quiet) {
    if (!fort) return;
    const g = this.g;
    fort.gate.visible = true;
    fort.gate.rotation.set(0, 0, 0);
    fort.gate.position.y = fort.gy;
    if (!fort.gateCol || !fort.gateCol._keys || !fort.gateCol._keys.length) fort.gateCol = g.colliders.addBox(fort.cx, fort.gateOut.z - 8 + 0.3, 3.0, 0.9, 0, { tag: 'gate' });
    fort.breachT = undefined;
  }

  breachGate() {
    const g = this.g, fort = this.site.fort;
    if (!fort || this.fort.open) return;
    this.fort.open = true;
    g.colliders.remove(fort.gateCol);
    fort.breachT = 0;
    const x = fort.cx, z = fort.gateOut.z - 8, y = fort.gy + 2;
    g.fx.explosion(x, y, z + 1, 2.2, true);
    g.fx.explosion(x - 2, y + 2, z + 1, 1.2, true);
    g.audio.play('boom', 1.5); g.audio.play('gateBreak', 1.2);
    g.player.trauma = Math.max(g.player.trauma, 0.9);
    g.slowmo = 1.4; g.slowmoScale = 0.3;
    g.hud.showBanner('The Gate is Breached!', 'Into the breach — for the Sun!', true, 4);
    g.audio.play('warhorn', 1);
    // the defenders fall back inside; push on to the next banner
    this.points[0].locked = true;
    this.advance();
    for (const s of g.army.alive.red) if (!s.post && Math.hypot(s.pos.x - x, s.pos.z - z) < 7) s.receiveHit(200, 'boulder', null, { fling: new THREE.Vector3(rnd(-3, 3), 7, -6) });
  }

  // ------------------------------------------------------------------ orders
  orders(force = false) {
    const g = this.g, P = g.player, army = g.army;
    const pts = this.points;
    for (const s of army.list) {
      if (s.dead || s.post || s === this.boss) continue;
      let o = null;
      if (this.mode === 'conquest') {
        let best = null, bs = 1e9;
        for (const p of pts) {
          const mine = p.owner === s.team && p.prog * (s.team === 'sun' ? 1 : -1) > 0.99;
          let score = Math.hypot(p.x - s.pos.x, p.z - s.pos.z) * (mine ? 2.6 : 1) * (p.contested ? 0.6 : 1);
          score *= 1 + ((s.uid * 7 + p.idx * 13) % 10) * 0.06;
          if (score < bs) { bs = score; best = p; }
        }
        o = best;
      } else if (this.mode === 'rush') {
        const p = pts[Math.min(this.active, pts.length - 1)];
        if (s.team === 'sun') o = p;
        else {
          const nxt = pts[Math.min(this.active + 1, pts.length - 1)];
          o = s.uid % 4 === 0 ? nxt : p;
          if (this.fort && !this.fort.open && p === pts[0] && this.fort.inside(s.pos)) o = { x: this.fort.gateIn.x + rnd(-6, 6), z: this.fort.gateIn.z - 6, r: 6 };
        }
        if (this.bossPhase) o = this.bossSpot;
      } else {
        // defend / waves: the Red Host goes for the banners, the Sun holds them
        const held = pts.filter((p) => p.owner === 'sun');
        if (s.team === 'red') {
          let best = null, bd = 1e9;
          for (const p of (held.length ? held : pts)) { const d = Math.hypot(p.x - s.pos.x, p.z - s.pos.z) * (1 + ((s.uid + p.idx) % 3) * 0.25); if (d < bd) { bd = d; best = p; } }
          o = best;
        } else {
          let best = null, bs = 1e9;
          for (const p of (held.length ? held : pts)) { const sc = (5 - p.count.red) * 10 + ((s.uid + p.idx) % 3) * 8; if (sc < bs) { bs = sc; best = p; } }
          o = best;
        }
      }
      // some of the Sunbanner stay close to the knight
      if (s.team === 'sun' && s.uid % 4 === 0 && !P.dead && this.live && Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) < 70) o = { x: P.pos.x, z: P.pos.z, r: 7 };
      if (o && (force || !s.order || s.order.x !== o.x || s.order.z !== o.z)) { s.order = { x: o.x, z: o.z, r: o.r || 7 }; s.offX = undefined; }
    }
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    if (this.over) { for (const p of this.points) p.update(dt, true); return; }
    const g = this.g, army = g.army, P = g.player;
    // the host waits in formation while a newcomer drills behind the lines
    if (!this.live && g.tutorial?.holding) { for (const p of this.points) p.update(dt, Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 120); return; }
    this.t += dt;
    // pre-battle: the lines form, the horns sound, then the charge
    if (!this.live) {
      this.introT += dt;
      const it = this.introT;
      if (it > 0.4 && !this.introBanner) { this.introBanner = true; g.hud.showBanner(this.def.name, this.def.sub, true, 3.0); g.audio.play('drumroll', 1); }
      if (it > 0.9 && !this.introLine && this.captain) { this.introLine = true; g.hud.bubble(this.captain, this.def.intro); }
      if (it > 3.4 && !this.horn1) { this.horn1 = true; g.audio.play('warhorn', 0.9); g.hud.countdown?.(3); }
      if (it > 4.6 && !this.horn2) { this.horn2 = true; g.audio.play('enemyHorn', 0.8); army.cheer = new Set(['sun', 'red']); g.audio.play('crowd', 1); }
      if (it > 6.4) {
        this.live = true; army.hold = false; army.cheer = null;
        { const m = this.def.mode; g.hud.showBanner(m === 'defend' ? 'Hold the Line' : m === 'rush' ? 'Storm the Walls' : m === 'waves' ? 'Survive' : 'Take the Banners', m === 'defend' ? 'Until dawn breaks' : 'For the Sun!', false, 2.4); }
        g.audio.play('battlecry', 1); g.audio.play('crowd', 1.2);
        P.trauma = Math.max(P.trauma, 0.35);
        this.orders(true);
        g.onBattleLive?.();
      }
    }
    for (const p of this.points) p.update(dt, Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 120);
    if (!this.live) return;
    this.capture(dt);
    // reinforcements
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = this.mode === 'waves' ? 1.0 : 1.3;
      for (const team of ['sun', 'red']) {
        const alive = army.count(team);
        let cap = this.size[team];
        if (this.mode === 'defend' && team === 'red') cap = Math.round(cap * (1 + this.t / (this.def.duration || 240) * 0.5));
        if (this.mode === 'waves' && team === 'red') {
          if ((this.waveSpawned || 0) >= (this.waveSize || 0)) continue;
          cap = Math.min(this.waveSize, 16 + this.tier * 2);
          if (alive < cap) { this.reinforce(team); this.waveSpawned++; }
          continue;
        }
        const left = this.tickets[team] - alive;
        if (alive < cap && left > 0 && !(this.bossPhase && team === 'red' && alive > 8)) this.reinforce(team);
      }
    }
    this.orderT -= dt;
    if (this.orderT <= 0) { this.orderT = 2; this.orders(); }
    // ticket bleed in conquest
    if (this.mode === 'conquest') {
      const held = { sun: 0, red: 0 };
      for (const p of this.points) if (p.owner) held[p.owner]++;
      const diff = held.sun - held.red;
      if (diff !== 0) {
        this.bleedT += dt * Math.abs(diff);
        if (this.bleedT > 3.2) { this.bleedT = 0; const loser = diff > 0 ? 'red' : 'sun'; this.tickets[loser] = Math.max(0, this.tickets[loser] - 2); }
      }
    }
    // waves
    if (this.mode === 'waves') this.updateWaves(dt);
    // scripted set-pieces
    for (const e of this.events) if (!e.done && this.t >= e.at) { e.done = true; this.runEvent(e); }
    this.updateSiege(dt);
    // the gate falls
    const fort = this.site.fort;
    if (fort && fort.breachT !== undefined && fort.breachT < 3) {
      fort.breachT += dt;
      const k = clamp(fort.breachT / 1.2, 0, 1);
      fort.gate.rotation.x = k * k * 1.45;
      fort.gate.position.y = fort.gy - k * 0.4;
      if (fort.breachT > 2.8) fort.gate.visible = false;
    }
    this.checkEnd();
  }

  reinforce(team) {
    const g = this.g, base = team === 'sun' ? this.allyBase() : this.enemyBase();
    const roster = this.roster(team);
    const type = roster[(this.rosterI[team]++) % roster.length];
    let x = base.x + rnd(-6, 6), z = base.z + rnd(-6, 6);
    const p = { x, y: g.terrain.getHeight(x, z), z };
    g.colliders.resolve(p, 0.6, 1.8);
    if (Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z) < 12 && team === 'red') return;
    const s = g.army.spawn(type, p.x, p.z, base.yaw + PI);
    s.thinkT = 0;
    this.orders();
    return s;
  }

  capture(dt) {
    const g = this.g, P = g.player, army = g.army;
    for (const p of this.points) {
      p.count.sun = 0; p.count.red = 0;
      for (const team of ['sun', 'red']) for (const s of army.alive[team]) {
        if (s.post) continue;
        const dx = s.pos.x - p.x, dz = s.pos.z - p.z;
        if (dx * dx + dz * dz < p.r * p.r && Math.abs(s.pos.y - p.y) < 6) p.count[team] += s.def.banner ? 2 : 1;
      }
      const pIn = !P.dead && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < p.r && Math.abs(P.pos.y - p.y) < 6;
      if (pIn) p.count.sun += 2;
      p.playerIn = pIn;
      p.contested = p.count.sun > 0 && p.count.red > 0;
      if (p.locked || p.contested) continue;
      // Vargoth guards his own banner: it cannot fall while he lives
      const side = p.count.sun > 0 ? 1 : p.count.red > 0 ? -1 : 0;
      if (!side) continue;
      if (this.mode === 'rush' && side < 0 && p.idx !== this.active) continue;
      const n = side > 0 ? p.count.sun : p.count.red;
      const rate = (0.055 + 0.03 * Math.min(n, 5)) * (this.mode === 'rush' ? 0.9 : 1);
      const before = p.prog;
      p.prog = clamp(p.prog + side * rate * dt, -1, 1);
      if (before > 0 && p.prog <= 0 && p.owner === 'sun') { p.owner = null; this.onLost(p, 'sun'); }
      if (before < 0 && p.prog >= 0 && p.owner === 'red') { p.owner = null; this.onLost(p, 'red'); }
      if (p.prog >= 1 && p.owner !== 'sun') { p.owner = 'sun'; this.onCaptured(p, 'sun'); }
      if (p.prog <= -1 && p.owner !== 'red') { p.owner = 'red'; this.onCaptured(p, 'red'); }
    }
  }

  onLost(p, team) {
    const g = this.g;
    if (team === 'sun') { g.hud.toast(`We are losing ${p.name}!`, 'danger', 2.5); g.audio.play('warn', 0.6); }
  }

  onCaptured(p, team) {
    const g = this.g;
    if (team === 'sun') {
      g.audio.play('capture', 1);
      g.hud.showBanner(`${p.id} · ${p.name}`, 'Banner captured', false, 2.6);
      g.onPointCaptured(p);
      if (this.mode === 'rush' && p.idx === this.active) {
        this.tickets.sun = Math.min(this.maxTickets.sun + 60, this.tickets.sun + 35);
        if (this.def.gate && this.fort && !this.fort.open && p.idx === 0) this.startGateBreach();
        else this.advance();
      }
    } else {
      g.audio.play('enemyHorn', 0.7);
      g.hud.toast(`The Red Host has taken ${p.name}`, 'danger', 3);
      g.hud.killfeed?.(`<span class="red">The Red Host</span> took <b>${p.name}</b>`);
    }
  }

  advance() {
    const g = this.g;
    this.points[this.active].locked = true;
    this.points[this.active].setOwner('sun');
    this.active++;
    if (this.active < this.points.length) {
      const nxt = this.points[this.active];
      if (!(this.def.boss && this.def.boss.at === this.active && this.boss && !this.boss.dead)) nxt.locked = false;
      g.hud.toast(`Advance on ${nxt.id} · ${nxt.name}`, 'good', 3);
      g.audio.play('warhorn', 0.7);
      // the defenders fall back to the next line
      for (const s of g.army.alive.red) s.target = null;
      this.orders(true);
    } else if (this.def.boss && this.def.boss.at === 'court' && !this.bossPhase) this.startBoss();
    else this.finish(true);
  }

  startGateBreach() {
    const g = this.g;
    this.points[0].locked = true;
    if (this.def.gate === 'trebuchet') {
      g.hud.showBanner('Trebuchets — Loose!', 'Hold the road while the engines work', false, 3);
      this.barrage = { n: 0, t: 0.5 };
    } else {
      g.hud.showBanner('Sappers to the Gate!', 'Hold the road while they lay the powder', false, 3);
      this.sapT = 6;
      g.audio.play('fuse', 1);
    }
  }

  updateSiege(dt) {
    const g = this.g, site = this.site;
    // trebuchets: in a siege they keep hammering the walls; a barrage takes the gate
    if (this.def.trebuchets && site.trebs) {
      for (const tr of site.trebs) {
        tr.cool = (tr.cool ?? rnd(4, 12)) - dt;
        if (tr.cool <= 0 && !tr.firing && (this.barrage || this.t > 8)) { tr.firing = 0; tr.cool = this.barrage ? rnd(2.5, 3.5) : rnd(10, 16); }
      }
    }
    if (this.barrage) {
      this.barrage.t -= dt;
      if (this.barrage.t <= 0 && this.barrage.n < 3) {
        this.barrage.t = 2.3;
        const fort = site.fort, n = this.barrage.n++;
        const tr = site.trebs[n % site.trebs.length];
        const from = new THREE.Vector3(tr.x, tr.y + 6, tr.z);
        const to = new THREE.Vector3(fort.cx + rnd(-1.5, 1.5), fort.gy + 2.5, fort.gateOut.z - 7.2);
        tr.firing = 0;
        g.proj.stone(from, to, 3.2, { team: 'sun', dmg: 220, r: 6, onHit: () => { if (n >= 2) this.breachGate(); else { g.hud.toast(n === 0 ? 'The gate shudders!' : 'The gate splinters!', 'good', 2); } } });
      }
    }
    if (this.sapT !== undefined) {
      this.sapT -= dt;
      const fort = site.fort;
      if (Math.random() < dt * 30) g.fx.sparks(fort.cx + rnd(-1, 1), fort.gy + 0.6, fort.gateOut.z - 7, 3, [1.4, 0.9, 0.3]);
      if (this.sapT <= 0) { this.sapT = undefined; this.breachGate(); }
    }
    // the arms of the engines
    for (const a of this.g.arch.anim) {
      if (a.type !== 'treb') continue;
      if (a.firing === undefined || a.firing === false) { a.obj.rotation.x += (-0.55 - a.obj.rotation.x) * Math.min(1, dt * 0.8); continue; }
      a.firing += dt;
      const f = a.firing;
      if (f < 0.7) a.obj.rotation.x = -0.55 + (f / 0.7) ** 2 * 2.2;
      else if (f < 1.3) a.obj.rotation.x = 1.65 - Math.sin((f - 0.7) / 0.6 * PI) * 0.25;
      else { a.firing = false; }
      if (f >= 0.55 && !a.loosed && !this.barrage) {
        a.loosed = true;
        if (this.def.trebuchets && site.fort) {
          const fort = site.fort;
          const wx = fort.cx + rnd(-fort.S, fort.S), wz = fort.cz + fort.S + rnd(-1, 1);
          g.proj.stone(new THREE.Vector3(a.x, a.y + 7, a.z), new THREE.Vector3(wx, fort.gy + rnd(4, 9), wz), 3.4, { team: 'sun', dmg: 160, r: 5 });
          if (Math.hypot(g.player.pos.x - a.x, g.player.pos.z - a.z) < 60) g.audio.play('trebuchet', 1, a);
        }
      }
      if (f < 0.1) a.loosed = false;
    }
  }

  startBoss() {
    const g = this.g, fort = this.site.fort;
    this.bossPhase = true;
    const bp = this.site.boss;
    this.bossSpot = { x: bp.x, z: bp.z, r: 8 };
    this.boss = g.army.spawn(this.def.boss.type, bp.x, bp.z - 4, 0, { order: { x: bp.x, z: bp.z, r: 6 } });
    g.onBossIntro(this.boss);
    this.orders(true);
  }

  onBossDown() {
    if (this.over) return;
    const g = this.g;
    if (this.def.boss && this.def.boss.at !== 'court') {
      const p = this.points[this.def.boss.at];
      p.locked = false;
      g.hud.toast(`Take ${p.name}!`, 'good', 3);
      if (this.active >= this.def.boss.at) { p.setOwner('sun'); this.onCaptured(p, 'sun'); }
    } else this.finish(true);
  }

  runEvent(e) {
    const g = this.g, army = g.army, site = this.site;
    if (e.type === 'cavalry') {
      const base = e.team === 'sun' ? site.ally : this.enemyBase();
      const f = this.fwd(base.yaw), r = { x: -f.z, z: f.x };
      const back = e.team === 'sun' ? 18 : 26;
      const type = e.team === 'sun' ? 'sunRider' : 'redRider';
      for (let i = 0; i < e.n; i++) {
        const x = base.x - f.x * back + r.x * (i - (e.n - 1) / 2) * 4, z = base.z - f.z * back + r.z * (i - (e.n - 1) / 2) * 4;
        const s = army.spawn(type, x, z, base.yaw + PI);
        s.rear = 1;
      }
      g.hud.showBanner(e.title, e.sub, false, 2.8);
      g.audio.play(e.team === 'sun' ? 'warhorn' : 'enemyHorn', 1);
      g.audio.play('gallop', 1);
      if (e.team === 'red') g.hud.hint('cavalry', 'Lancers trample anything in their path — <b>sidestep</b> or <b>dodge</b>, then strike them as they wheel about!');
    } else if (e.type === 'surge') {
      this.size.red += e.n;
      g.hud.showBanner(e.title, e.sub, true, 3);
      g.audio.play('enemyHorn', 1); g.audio.play('drumroll', 1);
    }
  }

  updateWaves(dt) {
    const g = this.g, army = g.army;
    if (this.waveT === undefined) { this.waveT = 2; this.waveSize = 0; }
    if (this.waveLeft > 0) return;
    if (army.count('red') === 0) {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.wave++;
        this.waveSize = 6 + this.wave * 2;
        this.waveLeft = this.waveSize; this.waveSpawned = 0;
        this.size.red = this.waveSize;
        this.tickets.red = Infinity;
        g.onWave(this.wave);
        this.waveT = 6;
        if (this.wave % 3 === 0) this.runEvent({ type: 'cavalry', team: 'red', n: Math.min(6, 2 + Math.floor(this.wave / 3)), title: `Wave ${this.wave}`, sub: 'Lancers in the vanguard!' });
        if (this.wave % 5 === 0) { const b = this.enemyBase(); const boss = army.spawn('vargoth', b.x, b.z, b.yaw + PI, { hpMul: 0.5 + this.wave * 0.05 }); boss.name = 'Red Champion'; this.boss = boss; this.waveLeft++; g.onBossIntro(boss, 'A Red Champion takes the field'); }
      }
    }
  }

  onSoldierDeath(s) {
    if (this.over) return;
    if (this.tickets[s.team] !== Infinity) this.tickets[s.team] = Math.max(0, this.tickets[s.team] - 1);
    if (this.mode === 'waves' && s.team === 'red') { this.waveLeft = Math.max(0, (this.waveLeft || 0) - 1); if (this.waveLeft === 0) this.size.red = 0; }
    if (s === this.boss) { this.boss = null; if (this.mode !== 'waves') this.onBossDown(); }
    if (s === this.captain) { this.captain = null; this.g.hud.toast('Ser Edric is down!', 'danger', 3); setTimeout(() => { if (!this.over && this.g.battle === this) { const a = this.allyBase(); this.captain = this.g.army.spawn('sunCaptain', a.x, a.z, a.yaw + PI); this.g.hud.toast('Ser Edric rejoins the fight!', 'good', 2.5); } }, 20000); }
  }

  onPlayerDeath() {
    if (this.tickets.sun !== Infinity) this.tickets.sun = Math.max(0, this.tickets.sun - 3);
    this.stats.deaths++;
  }

  respawnPoint() {
    const b = this.allyBase();
    const f = this.fwd(b.yaw);
    return { x: b.x + f.x * 2, z: b.z + f.z * 2, yaw: b.yaw };
  }

  checkEnd() {
    if (this.over) return;
    const pts = this.points;
    if (this.tickets.sun <= 0 && this.mode !== 'waves') return this.finish(false);
    if (this.mode === 'conquest') {
      if (this.tickets.red <= 0) return this.finish(true);
    } else if (this.mode === 'defend') {
      if (pts.every((p) => p.owner === 'red')) return this.finish(false);
      if (this.t >= this.def.duration) return this.finish(true);
    } else if (this.mode === 'waves') {
      if (pts[0].owner === 'red') return this.finish(false);
    }
  }

  timeLeft() { return this.mode === 'defend' ? Math.max(0, this.def.duration - this.t) : null; }

  finish(win) {
    if (this.over) return;
    this.over = true; this.result = win;
    const g = this.g;
    // the victors raise their arms; the beaten host breaks and runs for home
    g.army.cheer = new Set([win ? 'sun' : 'red']);
    g.army.hold = true;
    const loser = win ? 'red' : 'sun', home = win ? this.site.enemy : this.site.ally;
    for (const s of g.army.list) {
      if (s.dead) continue;
      if (s.team === loser && !s.post) {
        const dx = home.x - s.pos.x, dz = home.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
        s.slot = { x: s.pos.x + dx / d * 45, z: s.pos.z + dz / d * 45, yaw: Math.atan2(dx, dz) };
      } else s.slot = { x: s.pos.x, z: s.pos.z, yaw: s.yaw };
      s.target = null; s.move = null;
    }
    g.onBattleEnd(win);
  }

  dispose() {
    for (const p of this.points || []) p.dispose();
    this.points = [];
  }
}
