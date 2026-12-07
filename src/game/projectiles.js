// Arrows, crossbow bolts and trebuchet stones. Arrows and bolts are drawn as
// one instanced mesh; they fly ballistically, strike soldiers (with
// headshots), the knight, walls and the ground, and stay stuck where they land.
import * as THREE from 'three';
import { CB } from '../entities/models.js';
import { Batch, M } from '../render/batch.js';
import { C, T } from '../render/textures.js';
import { clamp } from '../core/math.js';

const MAX = 260;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _d = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const SPEC = {
  arrow: { speed: 40, grav: 9.8, len: 1, life: 6 },
  bolt: { speed: 62, grav: 5, len: 0.62, life: 5 },
  pbolt: { speed: 92, grav: 3.2, len: 0.62, life: 4 },
  volley: { speed: 46, grav: 9.8, len: 1, life: 7 },
};

export class Projectiles {
  constructor(game) {
    this.g = game;
    const b = CB();
    b.box(C.WOOD, 0.016, 0.016, 0.78, M(0, 0, -0.05));
    b.box(C.PLATE, 0.032, 0.026, 0.08, M(0, 0, 0.36));
    b.box(C.LINEN, 0.002, 0.055, 0.13, M(0, 0.012, -0.36));
    b.box(C.CLOTH_RED, 0.055, 0.002, 0.13, M(0, 0, -0.36));
    this.im = new THREE.InstancedMesh(b.geometry(), game.mats.char, MAX);
    this.im.count = 0; this.im.frustumCulled = false; this.im.castShadow = false;
    this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    game.scene.add(this.im);
    this.list = [];
    // trebuchet stones
    const rb = new Batch(2, 8);
    rb.box(T.ROCK, 0.9, 0.8, 0.85, M(0, 0, 0, 0.3, 0.2, 0.1)); rb.box(T.ROCK, 0.7, 0.85, 0.75, M(0.1, 0.05, -0.05, 0.9, 0.6, 0.4));
    rb.glow(1.0, 0.5, 0.15, 3); rb.box(T.ROCK, 0.5, 0.5, 0.5, M(0, 0.32, 0, 0.6, 0.6, 0.6)); rb.noGlow();
    this.rockGeo = rb.geometry();
    this.stones = [];
  }

  // ballistic launch from `from` to land on `to`
  shoot(kind, from, to, team, dmg, shooter, opts = {}) {
    const sp = SPEC[kind];
    const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y;
    const d = Math.hypot(dx, dz) || 0.01, s = opts.speed || sp.speed, G = sp.grav;
    const s2 = s * s, disc = s2 * s2 - G * (G * d * d + 2 * dy * s2);
    let ang = disc > 0 ? Math.atan((s2 - Math.sqrt(disc)) / (G * d)) : Math.PI / 4;
    if (opts.lob) ang = disc > 0 ? Math.atan((s2 + Math.sqrt(disc)) / (G * d)) : Math.PI / 4;
    const v = new THREE.Vector3(dx / d * Math.cos(ang) * s, Math.sin(ang) * s, dz / d * Math.cos(ang) * s);
    return this.add(kind, from, v, team, dmg, shooter, opts);
  }

  // the knight's crossbow: fired straight down the sights
  fireBolt(from, dir, dmg) {
    const v = dir.clone().multiplyScalar(SPEC.pbolt.speed);
    return this.add('pbolt', from, v, 'sun', dmg, this.g.player, {});
  }

  add(kind, from, v, team, dmg, shooter, opts) {
    if (this.list.length >= MAX) {
      // recycle the oldest stuck arrow
      const i = this.list.findIndex((p) => p.stuck);
      if (i >= 0) this.list.splice(i, 1); else return null;
    }
    const p = { kind, p: from.clone(), v, team, dmg, shooter, t: 0, stuck: false, life: SPEC[kind].life, follow: null, off: null, q: new THREE.Quaternion(), scale: SPEC[kind].len, head: opts.head ?? 2.2 };
    this.list.push(p);
    return p;
  }

  // a heavy stone from a trebuchet: lands on `to` after `tof` seconds
  stone(from, to, tof = 3, opts = {}) {
    const G = 14;
    const v = new THREE.Vector3((to.x - from.x) / tof, (to.y - from.y) / tof + 0.5 * G * tof, (to.z - from.z) / tof);
    const mesh = new THREE.Mesh(this.rockGeo, this.g.mats.atlas);
    mesh.castShadow = true;
    mesh.position.copy(from);
    this.g.scene.add(mesh);
    const st = { mesh, p: from.clone(), v, G, t: 0, tof, team: opts.team || 'sun', dmg: opts.dmg ?? 170, r: opts.r ?? 7, onHit: opts.onHit, spin: new THREE.Vector3(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), whistled: false };
    this.stones.push(st);
    return st;
  }

  clear() {
    this.list = [];
    for (const s of this.stones) this.g.scene.remove(s.mesh);
    this.stones = [];
    this.im.count = 0;
  }

  update(dt) {
    const g = this.g, P = g.player, army = g.army;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      if (p.stuck) {
        if (p.follow) {
          if (p.follow.removed || (p.follow.dead && p.follow.deathT > 0.3)) { p.follow = null; p.life = Math.min(p.life, p.t + 0.1); }
          else p.p.set(p.follow.pos.x + p.off.x, p.follow.pos.y + p.off.y, p.follow.pos.z + p.off.z);
        }
        if (p.t > p.life + 10) { this.list.splice(i, 1); continue; }
      } else {
        const a = p.p.clone();
        p.v.y -= SPEC[p.kind].grav * dt;
        p.p.addScaledVector(p.v, dt);
        const hit = this._collide(p, a, p.p);
        if (hit === 'gone') { this.list.splice(i, 1); continue; }
        if (p.t > p.life) { this.list.splice(i, 1); continue; }
        _d.copy(p.v).normalize();
        p.q.setFromUnitVectors(_z, _d);
      }
    }
    // draw
    for (const p of this.list) {
      if (n >= MAX) break;
      _s.setScalar(p.scale);
      _m.compose(p.p, p.q, _s);
      this.im.setMatrixAt(n++, _m);
    }
    this.im.count = n;
    this.im.instanceMatrix.needsUpdate = true;
    // stones
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      s.t += dt;
      s.v.y -= s.G * dt;
      s.p.addScaledVector(s.v, dt);
      s.mesh.position.copy(s.p);
      s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt;
      if (Math.random() < 0.7) g.fx.trail(s.p.x, s.p.y, s.p.z, true);
      if (!s.whistled && s.tof - s.t < 1.3) { s.whistled = true; g.audio.play('whistle', 1, s.p); }
      const gy = g.groundAt(s.p.x, s.p.z, s.p.y + 0.5);
      if (s.p.y <= gy + 0.3 || g.colliders.solidAt(s.p.x, s.p.z, s.p.y)) {
        this._impact(s, gy);
        g.scene.remove(s.mesh);
        this.stones.splice(i, 1);
      }
    }
  }

  _impact(s, gy) {
    const g = this.g, P = g.player, army = g.army;
    const x = s.p.x, y = Math.max(gy, s.p.y - 0.3), z = s.p.z;
    g.fx.explosion(x, y, z, 1.3, true);
    g.audio.play('boom', 1.2, s.p);
    const pd = Math.hypot(P.pos.x - x, P.pos.z - z);
    P.trauma = Math.max(P.trauma, clamp(1.2 - pd / 40, 0, 1));
    if (pd < s.r && !P.dead && s.team !== 'sun') { const k = 1 - pd / s.r; P.takeHit(70 * k, { x, y, z }, 'unblockable'); P.vel.y = 6 * k; P.grounded = false; }
    for (const team of ['sun', 'red']) {
      if (team === s.team) continue;
      for (const o of army.alive[team].slice()) {
        const dx = o.pos.x - x, dz = o.pos.z - z, d = Math.hypot(dx, dz);
        if (d > s.r) continue;
        const k = 1 - d / s.r;
        const fling = new THREE.Vector3(dx / (d || 1) * 9 * k + rnd(-1, 1), 6 + 8 * k, dz / (d || 1) * 9 * k + rnd(-1, 1));
        o.receiveHit(s.dmg * (0.35 + 0.65 * k) * (o.isBoss ? 0.25 : 1), 'boulder', s.from || null, { fling, byPlayer: s.byPlayer });
      }
    }
    s.onHit?.(x, y, z);
  }

  _collide(p, a, b) {
    const g = this.g, P = g.player;
    const foes = p.team === 'sun' ? g.army.alive.red : g.army.alive.sun;
    const abx = b.x - a.x, abz = b.z - a.z, aby = b.y - a.y;
    const L2 = abx * abx + abz * abz || 1e-6;
    // soldiers
    for (const o of foes) {
      const ox = o.pos.x - a.x, oz = o.pos.z - a.z;
      if (Math.abs(ox) > 6 + Math.abs(abx) || Math.abs(oz) > 6 + Math.abs(abz)) continue;
      const t = clamp((ox * abx + oz * abz) / L2, 0, 1);
      const cx = a.x + abx * t - o.pos.x, cz = a.z + abz * t - o.pos.z;
      const r = o.radius * (o.def.rider ? 1 : 1.1);
      if (cx * cx + cz * cz > r * r) continue;
      const cy = a.y + aby * t - o.pos.y;
      if (cy < 0.05 || cy > o.height) continue;
      const head = !o.def.rider && cy > 1.5 * o.scale;
      const res = this._hitSoldier(p, o, head, cy);
      if (res === 'pass') continue;
      return res;
    }
    // the knight
    if (p.team !== 'sun' && !P.dead) {
      const ox = P.pos.x - a.x, oz = P.pos.z - a.z;
      const t = clamp((ox * abx + oz * abz) / L2, 0, 1);
      const cx = a.x + abx * t - P.pos.x, cz = a.z + abz * t - P.pos.z, cy = a.y + aby * t - P.pos.y;
      if (cx * cx + cz * cz < 0.45 * 0.45 && cy > 0 && cy < 1.9) {
        const r = P.takeHit(p.dmg, p.shooter ? p.shooter.pos : a, 'arrow', p.shooter);
        if (r === 'hit') { g.audio.play('arrowHit', 1); g.fx.blood(P.pos.x, P.pos.y + 1.3, P.pos.z, 5); g.hud.arrowHit?.(a); }
        else if (r === 'blocked') g.audio.play('arrowHit', 0.7);
        return 'gone';
      }
    }
    // the training dummy
    if (p.kind === 'pbolt' && g.tutorial?.dummy) { const r = g.tutorial.boltTest(p, a, b); if (r) return r; }
    // terrain, walls
    const gy = g.terrain.getHeight(b.x, b.z);
    if (b.y <= gy || g.colliders.solidAt(b.x, b.z, b.y)) {
      if (b.y <= gy) b.y = gy + 0.05;
      p.stuck = true; p.t = 0; p.life = 10;
      if (p.kind === 'pbolt' || Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 20) { g.fx.dust(b.x, b.y, b.z, 3, 0.25); g.audio.play('arrowHit', 0.35, b); }
      return 'stuck';
    }
    return null;
  }

  _hitSoldier(p, o, head, cy) {
    const g = this.g;
    const byPlayer = p.shooter === g.player;
    let dmg = p.dmg;
    if (head) dmg *= p.kind === 'pbolt' ? p.head : 1.6;
    const kind = p.kind === 'pbolt' ? 'bolt' : p.kind === 'volley' ? 'volley' : 'arrow';
    const res = o.receiveHit(dmg, kind, p.shooter && !p.shooter.dead ? p.shooter : null, { byPlayer, headshot: head && byPlayer });
    if (!res) return 'pass';
    const near = Math.hypot(o.pos.x - g.player.pos.x, o.pos.z - g.player.pos.z) < 40;
    if (res.blocked) {
      if (near) { g.fx.sparks(o.pos.x, o.pos.y + 1.3, o.pos.z, 6); g.audio.play('block', 0.5, o.pos); }
    } else {
      if (near) {
        if (o.def.undead) g.fx.bone(p.p.x, o.pos.y + cy, p.p.z, head ? 14 : 6);
        else { g.fx.blood(p.p.x, o.pos.y + cy, p.p.z, head ? 14 : 6); if (head) g.fx.bloodBurst(p.p.x, o.pos.y + cy, p.p.z, _d.copy(p.v).normalize(), 18); }
        g.audio.play(o.def.undead ? 'hitBone' : 'arrowHit', 0.8, o.pos);
      }
      // the arrow stays in the body
      p.stuck = true; p.t = 0; p.life = 12; p.follow = o;
      p.off = new THREE.Vector3(p.p.x - o.pos.x, clamp(cy, 0.6, o.height - 0.2), p.p.z - o.pos.z);
    }
    if (byPlayer) g.onPlayerShot(o, res, head);
    return res.blocked ? 'gone' : 'stuck';
  }
}
