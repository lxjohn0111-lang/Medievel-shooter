// The armies: every soldier on the field is a full Humanoid with its own
// AI (targeting, routing through fortress gates, melee duels, archery,
// crossbows, lancer charges), and the Army keeps them, their dead and the
// order of battle.
import * as THREE from 'three';
import { Humanoid, Horse, OUTFITS } from '../entities/models.js';
import { C } from '../render/textures.js';
import { clamp, angleDiff } from '../core/math.js';

const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const FACES_SUN = [C.FACE, C.FACE_BEARD, C.FACE_YOUNG, C.FACE_KNIGHT, C.FACE_OLD, C.FACE_SMITH];
const FACES_RED = [C.FACE_RAIDER, C.FACE_BANDIT, C.FACE_RAIDER, C.FACE_BEARD];
const HAIRS = [C.HAIR_BROWN, C.HAIR_BLOND, C.HAIR_RED, C.HAIR_BROWN];

// team: 'sun' fights for the player, 'red' is every foe (the Red Host and the Hollow dead)
export const UNITS = {
  sunFoot: { team: 'sun', outfit: 'sunFoot', name: 'Footman', hp: 95, dmg: 11, speed: 4.3, reach: 2.3, block: 0.32, poise: 20 },
  sunSpear: { team: 'sun', outfit: 'sunSpear', name: 'Spearman', hp: 90, dmg: 12, speed: 4.2, reach: 2.9, block: 0.22, poise: 16, thrust: true },
  sunArcher: { team: 'sun', outfit: 'sunArcher', name: 'Archer', hp: 60, dmg: 9, speed: 4.2, ranged: 'arrow', range: 50, rof: [2.4, 3.6], keep: 16, poise: 8 },
  sunXbow: { team: 'sun', outfit: 'sunXbow', name: 'Crossbowman', hp: 70, dmg: 16, speed: 3.9, ranged: 'bolt', range: 55, rof: [3.6, 4.8], keep: 14, poise: 10 },
  sunKnight: { team: 'sun', outfit: 'sunKnight', name: 'Knight', hp: 190, dmg: 16, speed: 4.4, reach: 2.5, block: 0.45, poise: 55, shiny: true },
  sunBanner: { team: 'sun', outfit: 'sunBanner', name: 'Standard-bearer', hp: 130, dmg: 7, speed: 4.1, reach: 2.2, banner: true, poise: 30 },
  sunCaptain: { team: 'sun', outfit: 'sunCaptain', name: 'Ser Edric', hp: 480, dmg: 20, speed: 4.5, reach: 2.5, block: 0.5, poise: 140, shiny: true, hero: true, scale: 1.06 },
  sunRider: { team: 'sun', outfit: 'sunRider', name: 'Sun Lancer', hp: 260, dmg: 55, speed: 10.5, rider: true, barding: C.TABARD_SUN, cloth: C.CLOTH_BLUE, shiny: true, poise: 999 },
  redRaider: { team: 'red', outfit: 'redRaider', name: 'Red Raider', hp: 80, dmg: 12, speed: 4.5, reach: 2.3, block: 0.25, poise: 14, xp: 12, gold: 3 },
  redSword: { team: 'red', outfit: 'redSword', name: 'Red Swordsman', hp: 95, dmg: 12, speed: 4.3, reach: 2.3, block: 0.35, poise: 20, xp: 14, gold: 4 },
  redPike: { team: 'red', outfit: 'redPike', name: 'Halberdier', hp: 100, dmg: 15, speed: 4.0, reach: 3.0, poise: 24, thrust: true, xp: 16, gold: 4 },
  redArcher: { team: 'red', outfit: 'redArcher', name: 'Red Archer', hp: 58, dmg: 8, speed: 4.2, ranged: 'arrow', range: 46, rof: [2.8, 4.0], keep: 16, poise: 8, xp: 14, gold: 4 },
  redXbow: { team: 'red', outfit: 'redXbow', name: 'Arbalester', hp: 70, dmg: 13, speed: 3.9, ranged: 'bolt', range: 52, rof: [4.2, 5.6], keep: 14, poise: 10, xp: 16, gold: 5 },
  redKnight: { team: 'red', outfit: 'redKnight', name: 'Blood Knight', hp: 220, dmg: 17, speed: 4.3, reach: 2.5, block: 0.45, poise: 60, shiny: true, xp: 40, gold: 12, elite: true },
  redBerserker: { team: 'red', outfit: 'redBerserker', name: 'Berserker', hp: 160, dmg: 21, speed: 5.3, reach: 2.8, poise: 40, xp: 30, gold: 9, heavy: true, elite: true },
  redBanner: { team: 'red', outfit: 'redBanner', name: 'Red Standard-bearer', hp: 130, dmg: 7, speed: 4.1, reach: 2.2, banner: true, poise: 30, xp: 30, gold: 10 },
  redRider: { team: 'red', outfit: 'redRider', name: 'Red Lancer', hp: 260, dmg: 45, speed: 10, rider: true, barding: C.TABARD_RED, cloth: C.CLOTH_CRIMSON, shiny: true, poise: 999, xp: 50, gold: 14, elite: true },
  vargoth: { team: 'red', outfit: 'vargoth', name: 'Vargoth the Red', hp: 1700, dmg: 26, speed: 4.9, reach: 3.2, poise: 320, boss: true, heavy: true, scale: 1.25, shiny: true, xp: 700, gold: 300,
    moves: [{ anim: 'attack', dur: 1.15, hit: 0.56, mult: 1, chain: 1 }, { anim: 'heavy', dur: 1.25, hit: 0.56, mult: 1.4, kind: 'unblockable', w: 0.6 }, { anim: 'slam', dur: 1.5, hit: 0.6, mult: 1.2, kind: 'aoe', reach: 5, w: 0.5 }] },
  skeleton: { team: 'red', outfit: 'skeleton', name: 'Risen Dead', hp: 70, dmg: 12, speed: 4.1, reach: 2.2, block: 0.25, poise: 12, undead: true, xp: 12, gold: 3 },
  skelSpear: { team: 'red', outfit: 'skelSpear', name: 'Bone Spearman', hp: 70, dmg: 13, speed: 4.0, reach: 2.9, thrust: true, poise: 12, undead: true, xp: 13, gold: 3 },
  skelArcher: { team: 'red', outfit: 'skelArcher', name: 'Bone Archer', hp: 50, dmg: 8, speed: 4.0, ranged: 'arrow', range: 44, rof: [2.8, 4.0], keep: 16, poise: 6, undead: true, xp: 14, gold: 4 },
  hollowKnight: { team: 'red', outfit: 'hollowKnight', name: 'Hollow Knight', hp: 280, dmg: 19, speed: 4.3, reach: 2.9, block: 0.4, poise: 80, undead: true, shiny: true, heavy: true, xp: 55, gold: 14, elite: true },
  hollowKing: { team: 'red', outfit: 'warlord', name: 'The Hollow King', hp: 2800, dmg: 30, speed: 4.7, reach: 3.7, poise: 420, boss: true, undead: true, heavy: true, scale: 1.42, shiny: true, xp: 1400, gold: 600,
    moves: [{ anim: 'attack', dur: 1.15, hit: 0.56, mult: 1, chain: 2 }, { anim: 'heavy', dur: 1.35, hit: 0.56, mult: 1.4, kind: 'unblockable', w: 0.7 }, { anim: 'slam', dur: 1.6, hit: 0.62, mult: 1.2, kind: 'aoe', reach: 6.5, w: 0.8 }] },
};

const SUN_LINES = ['For the Sun!', 'Hold the line!', 'Shields up!', 'Push them back!', 'With me, brothers!', 'Aurel stands!', 'Forward!'];
const RED_LINES = ['Blood for Vargoth!', 'Burn them all!', 'Cut them down!', 'No quarter!', 'The Red Host comes!', 'Kill the knight!'];
const DEAD_LINES = ['…the King… calls…', 'Join us…', 'Your oath… is dust…'];

let UID = 0;

// ------------------------------------------------------------------ Soldier
export class Soldier {
  constructor(army, type, x, z, yaw = 0, opts = {}) {
    const g = (this.g = army.g);
    this.army = army; this.type = type; this.uid = ++UID;
    const def = (this.def = UNITS[type]);
    this.team = def.team;
    let outfit = OUTFITS[def.outfit];
    if (!def.boss && !def.hero && !outfit.skeleton && outfit.face !== C.HOLLOW_HELM) {
      outfit = { ...outfit };
      if (!outfit.helmet || outfit.helmet === 'kettle' || outfit.helmet === 'nasal' || outfit.helmet === 'sallet' || outfit.helmet === 'hood' || outfit.helmet === 'horned') {
        outfit.face = def.team === 'sun' ? pick(FACES_SUN) : pick(FACES_RED);
        if (outfit.hair) outfit.hair = pick(HAIRS);
      }
    }
    const mat = def.shiny ? g.mats.charShiny : g.mats.char;
    const tier = g.battle ? g.battle.tier : 0;
    const scale = (def.scale || 1) * (def.boss || def.hero ? 1 : rnd(0.95, 1.06));
    this.model = new Humanoid(outfit, mat, { scale, flagMat: g.mats.charFlag });
    this.root = new THREE.Group();
    if (def.rider) {
      this.horse = new Horse(mat, { barding: def.barding, armored: true, saddleCloth: def.cloth, coat: C.HORSE, socks: Math.random() < 0.5 });
      this.horse.mount(this.model);
      this.root.add(this.horse.root);
    } else this.root.add(this.model.root);
    g.scene.add(this.root);
    this.scale = scale;
    this.radius = def.rider ? 0.95 : 0.42 * scale;
    this.height = def.rider ? 3.0 : 1.85 * scale;
    this.pos = new THREE.Vector3(x, g.groundAt(x, z, 999), z);
    if (opts.y !== undefined) this.pos.y = opts.y;
    this.vel = new THREE.Vector3();
    this.yaw = yaw;
    const enemyMul = def.team === 'red' ? 1 + tier * 0.25 : 1 + tier * 0.12;
    this.maxHp = Math.round(def.hp * (opts.hpMul || 1) * (def.boss ? 1 + tier * 0.3 : enemyMul));
    this.hp = this.maxHp;
    this.dmg = def.dmg * (def.team === 'red' ? 1 + tier * 0.15 : 1);
    this.cd = rnd(0.4, 1.8); this.thinkT = rnd(0, 0.4);
    this.target = null; this.los = true;
    this.order = opts.order || null; this.slot = opts.slot || null;
    this.post = opts.post || null;
    this.move = null; this.at = 0; this.hitDone = false; this.chain = 0;
    this.flinch = 0; this.stagger = 0; this.poise = 0; this.flash = 0;
    this.dead = false; this.deathT = 0; this.removed = false;
    this.anim = { speed: 0, action: null, at: 0, combat: false, flagT: 0, carry: def.banner ? 'banner' : (def.ranged === 'bolt' ? 'xbow' : undefined) };
    this.reload = 0; this.stuckT = 0; this.sideT = 0; this.sideDir = 1;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0;
    this.barkT = rnd(4, 20);
    this.buffT = 0; this.name = def.name;
    this.isBoss = !!def.boss; this.phase = 1;
    this.hitBy = new Set();
    // cavalry
    if (def.rider) { this.chargeTo = null; this.trampled = new Set(); this.rear = 0; }
    this.root.position.copy(this.pos);
    this.root.rotation.y = yaw;
  }

  get alive() { return !this.dead; }
  distTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }

  // ---------------------------------------------------------------- think
  think() {
    const a = this.army, g = this.g, def = this.def, P = g.player;
    const range = def.ranged ? def.range : (this.post ? 3 : (a.hold ? 6 : 26));
    let best = null, bd = range * range;
    const cur = this.target;
    if (cur && !cur.dead && cur !== P) {
      const d2 = (cur.pos.x - this.pos.x) ** 2 + (cur.pos.z - this.pos.z) ** 2;
      if (d2 < bd * 1.7 && this.reachable(cur.pos)) { best = cur; bd = d2 * 0.6; }
    }
    for (const o of a.alive[this.team === 'sun' ? 'red' : 'sun']) {
      const d2 = (o.pos.x - this.pos.x) ** 2 + (o.pos.z - this.pos.z) ** 2;
      if (d2 >= bd) continue;
      if (!def.ranged && !this.reachable(o.pos)) continue;
      // spread out: avoid piling onto one foe
      const crowd = a.engaged.get(o) || 0;
      const w = d2 * (1 + crowd * 0.5);
      if (w < bd) { best = o; bd = w; }
    }
    if (this.team === 'red' && !P.dead && g.battle && g.battle.live) {
      const d2 = (P.pos.x - this.pos.x) ** 2 + (P.pos.z - this.pos.z) ** 2;
      // the knight is the prize: foes prefer him at similar distances
      if (d2 * 0.55 < bd && d2 < range * range * 1.2 && (def.ranged || this.reachable(P.pos))) { best = P; bd = d2 * 0.55; }
    }
    this.target = best;
    if (best && def.ranged) {
      const d = this.distTo(best.pos);
      this.los = d < 8 || !g.colliders.blocked(this.pos.x, this.pos.z, best.pos.x, best.pos.z, Math.max(this.pos.y, best.pos.y) + 1.4);
    }
  }

  // can I walk to p? (fortress walls with a shut gate cannot be crossed)
  reachable(p) {
    for (const f of this.army.forts) {
      if (f.open) continue;
      if (f.inside(this.pos) !== f.inside(p)) return false;
    }
    if (this.post) return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 3.5;
    return true;
  }

  // next waypoint toward (tx, tz) through any fortress gates
  route(tx, tz) {
    for (const f of this.army.forts) {
      const inA = f.inside(this.pos), inB = f.inside({ x: tx, z: tz });
      if (inA === inB) continue;
      if (!f.open) return inA ? null : { x: f.gateOut.x + (this.uid % 7 - 3) * 1.4, z: f.gateOut.z + 4 + (this.uid % 3) };
      const inPassage = Math.abs(this.pos.x - f.cx) < 3.2 && this.pos.z > f.gateIn.z - 1 && this.pos.z < f.gateOut.z + 1;
      const near = inA ? f.gateIn : f.gateOut, far = inA ? f.gateOut : f.gateIn;
      if (inPassage || Math.hypot(this.pos.x - near.x, this.pos.z - near.z) < 3.5) return far;
      return near;
    }
    return { x: tx, z: tz };
  }

  // ---------------------------------------------------------------- update
  update(dt, lod) {
    const g = this.g, def = this.def;
    if (this.dead) return this.updateDead(dt, lod);
    if (def.rider) return this.updateRider(dt, lod);
    const P = g.player;
    this.cd -= dt; this.thinkT -= dt; this.flash = Math.max(0, this.flash - dt * 4);
    this.poise = Math.max(0, this.poise - dt * ((def.poise || 10) * 0.25 + 5));
    this.buffT = Math.max(0, this.buffT - dt);
    if (this.thinkT <= 0) { this.thinkT = rnd(0.25, 0.45) * (lod > 1 ? 2 : 1); this.think(); }
    let moveDir = null, wantSpeed = 0, wantYaw = null;
    const t = this.target;
    const tdx = t ? t.pos.x - this.pos.x : 0, tdz = t ? t.pos.z - this.pos.z : 0, tdist = t ? Math.hypot(tdx, tdz) : 1e9;
    const toT = t ? Math.atan2(tdx, tdz) : 0;
    this.anim.action = null; this.anim.combat = !!t && tdist < 12;
    if (this.stagger > 0) {
      this.stagger -= dt; this.move = null;
      this.anim.action = 'stagger'; this.anim.at = 1 - clamp(this.stagger / 1.1, 0, 1);
      this.army.releaseToken(this);
    } else if (this.flinch > 0) {
      this.flinch -= dt;
      this.anim.action = this.blockAnim ? 'block' : 'hit'; this.anim.at = 1 - this.flinch / 0.3;
      if (this.flinch <= 0) this.blockAnim = false;
    } else if (this.move) {
      const mv = this.move;
      this.at += dt / mv.dur;
      this.anim.action = mv.anim; this.anim.at = this.at;
      if (t && this.at < mv.hit - 0.12) wantYaw = toT;
      if (!def.ranged && this.at > 0.25 && this.at < 0.5 && tdist > (def.reach || 2) * 0.7) { moveDir = [Math.sin(this.yaw), Math.cos(this.yaw)]; wantSpeed = 2.4; }
      if (!this.glinted && mv.kind && this.at > mv.hit - 0.3 && t === P) {
        this.glinted = true;
        g.fx.glint(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 1.6 * this.scale, this.pos.z + Math.cos(this.yaw) * 0.5, mv.kind === 'unblockable' ? 0xff3020 : 0x60c0ff);
        g.audio.play(mv.kind === 'unblockable' ? 'warn' : 'telegraph', 0.8, this.pos);
        if (mv.kind === 'unblockable') g.hud.toast('Unblockable — dodge!', 'danger', 1.2);
      }
      if (!this.hitDone && this.at >= mv.hit) {
        this.hitDone = true;
        if (def.ranged) this.loose(t);
        else this.strike(mv, t, tdist, toT);
      }
      if (this.at >= 1) {
        this.move = null;
        this.army.releaseToken(this);
        if (mv.chain && this.chain < mv.chain && t && tdist < (def.reach || 2) + 1.4) { this.chain++; this.startMove(this.def.moves ? this.def.moves[0] : mv, true); }
        else {
          this.chain = 0;
          this.cd = def.ranged ? rnd(def.rof[0], def.rof[1]) : (this.isBoss ? rnd(0.5, 1.2) / (this.phase > 1 ? 1.35 : 1) : rnd(0.9, 2.2) * (t === P ? 1.15 : 1));
          if (def.ranged === 'bolt') this.reload = 2.2;
        }
      }
    } else if (this.reload > 0) {
      this.reload -= dt;
      this.anim.action = 'reload'; this.anim.at = 1 - this.reload / 2.2;
      if (t) wantYaw = toT;
    } else if (this.army.hold && this.slot) {
      // formation before the battle: dress the line, then stand ready
      const sx = this.slot.x - this.pos.x, sz = this.slot.z - this.pos.z, sd = Math.hypot(sx, sz);
      if (sd > 0.6) { moveDir = [sx / sd, sz / sd]; wantSpeed = Math.min(3, sd * 2); }
      else wantYaw = this.slot.yaw;
      if (this.army.cheer && this.army.cheer.has(this.team)) { this.anim.action = def.banner ? 'wave' : 'cheer'; }
    } else if (t) {
      if (def.ranged) {
        const keep = def.keep;
        if (this.post) { wantYaw = toT; }
        else if (tdist < keep * 0.55) { moveDir = [-tdx / tdist, -tdz / tdist]; wantSpeed = def.speed * 0.9; }
        else if (tdist > def.range * 0.85 || !this.los) { const w = this.route(t.pos.x, t.pos.z); if (w) { const wx = w.x - this.pos.x, wz = w.z - this.pos.z, wd = Math.hypot(wx, wz) || 1; moveDir = [wx / wd, wz / wd]; wantSpeed = def.speed; } }
        else {
          wantYaw = toT;
          this.strafeT -= dt; if (this.strafeT < 0) { this.strafeT = rnd(1.5, 3); this.strafeDir = Math.random() < 0.5 ? -1 : (Math.random() < 0.5 ? 1 : 0); }
          if (this.strafeDir) { moveDir = [-tdz / tdist * this.strafeDir, tdx / tdist * this.strafeDir]; wantSpeed = 1.1; }
        }
        if (this.cd <= 0 && this.los && tdist < def.range && !(t === P && P.dead)) this.startMove({ anim: def.ranged === 'bolt' ? 'aim' : 'shoot', dur: def.ranged === 'bolt' ? 1.1 : 1.4, hit: def.ranged === 'bolt' ? 0.88 : 0.78 });
        if (t !== P && tdist < 2.5 && this.cd <= 0) this.startMove({ anim: 'attack', dur: 0.9, hit: 0.55, melee: true });
      } else {
        const reach = def.reach || 2.3;
        const isP = t === P;
        let mayStrike = this.cd <= 0;
        if (isP && mayStrike) mayStrike = this.army.requestToken(this);
        if (mayStrike && tdist < reach + (t.radius || 0.4) * 0.5) this.startMove(this.pickMove(tdist));
        else if (mayStrike || tdist > (isP ? 5.5 : 3.0)) {
          const w = this.route(t.pos.x, t.pos.z);
          if (w) { const wx = w.x - this.pos.x, wz = w.z - this.pos.z, wd = Math.hypot(wx, wz) || 1; moveDir = [wx / wd, wz / wd]; wantSpeed = def.speed * (tdist > 9 ? 1.05 : 0.85) * (this.buffT > 0 ? 1.15 : 1); }
          if (tdist > 7 && def.speed > 4) this.anim.action = !def.ranged && tdist < 22 && !def.banner ? 'charge' : null;
        } else {
          // circle and feint while waiting for an opening
          this.strafeT -= dt;
          if (this.strafeT < 0) { this.strafeT = rnd(0.8, 2.2); this.strafeDir *= -1; }
          const ring = isP ? 3.2 : 2.2;
          const inward = tdist > ring + 0.5 ? 0.7 : (tdist < ring - 0.6 ? -0.6 : 0);
          moveDir = [-tdz / tdist * this.strafeDir + tdx / tdist * inward, tdx / tdist * this.strafeDir + tdz / tdist * inward];
          const l = Math.hypot(moveDir[0], moveDir[1]) || 1; moveDir[0] /= l; moveDir[1] /= l;
          wantSpeed = 1.5; wantYaw = toT;
          if (def.block && !isP && Math.random() < dt * 0.5) { this.blockAnim = true; this.flinch = 0.5; }
        }
        if (tdist < 6) wantYaw = toT;
        if (def.boss) this.bossLogic();
      }
    } else if (this.post) {
      wantYaw = this.post.face;
    } else if (this.order) {
      // march to the objective, then hold ground within it
      const o = this.order;
      const ox = o.x + (this.offX ?? (this.offX = rnd(-1, 1) * (o.r || 6) * 0.7)), oz = o.z + (this.offZ ?? (this.offZ = rnd(-1, 1) * (o.r || 6) * 0.7));
      const dx = ox - this.pos.x, dz = oz - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.2) {
        const w = this.route(ox, oz);
        if (w) { const wx = w.x - this.pos.x, wz = w.z - this.pos.z, wd = Math.hypot(wx, wz) || 1; moveDir = [wx / wd, wz / wd]; wantSpeed = def.speed * (d > 20 ? 1 : 0.7); }
        if (d > 18 && def.speed > 4 && !def.ranged && !def.banner) this.anim.action = 'charge';
      } else { this.offX = undefined; this.offZ = undefined; if (Math.random() < 0.3) { this.offX = rnd(-1, 1) * (o.r || 6) * 0.7; this.offZ = rnd(-1, 1) * (o.r || 6) * 0.7; } }
      if (def.banner) this.anim.action = d < 6 ? 'wave' : null;
    }
    if (this.anim.action === 'charge' && this.model.weaponKind === 'bow') this.anim.action = null;

    // stuck: sidestep around whatever blocks the way
    if (this.sideT > 0) { this.sideT -= dt; if (moveDir) { const s = this.sideDir; moveDir = [moveDir[0] * 0.3 - moveDir[1] * s, moveDir[1] * 0.3 + moveDir[0] * s]; const l = Math.hypot(moveDir[0], moveDir[1]); moveDir[0] /= l; moveDir[1] /= l; } }
    // steering
    if (wantYaw !== null || moveDir) {
      const target = wantYaw ?? Math.atan2(moveDir[0], moveDir[1]);
      this.yaw += angleDiff(this.yaw, target) * Math.min(1, dt * (this.move ? 5 : 7));
    }
    const tvx = moveDir ? moveDir[0] * wantSpeed : 0, tvz = moveDir ? moveDir[1] * wantSpeed : 0;
    const k = 1 - Math.exp(-dt * 7);
    this.vel.x += (tvx - this.vel.x) * k; this.vel.z += (tvz - this.vel.z) * k;
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (!this.post) {
      // keep off the knight
      const pdx = this.pos.x - P.pos.x, pdz = this.pos.z - P.pos.z, pd = Math.hypot(pdx, pdz), m = this.radius + P.radius;
      if (pd < m && pd > 1e-3 && !P.dead && Math.abs(P.pos.y - this.pos.y) < 1.6) { this.pos.x += pdx / pd * (m - pd); this.pos.z += pdz / pd * (m - pd); }
      // brothers-in-arms give the knight elbow room
      else if (this.team === 'sun' && pd < 1.6 && pd > 1e-3 && !P.dead) { const k = Math.min(1, dt * 6) * (1.6 - pd); this.pos.x += pdx / pd * k; this.pos.z += pdz / pd * k; }
      g.colliders.resolve(this.pos, this.radius, 1.8);
      const gy = g.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.4);
      const wl = g.terrain.waterAt(this.pos.x, this.pos.z);
      this.pos.y = wl > -1e9 ? Math.max(gy, wl - 1.15) : gy;
      if (moveDir && wantSpeed > 1) {
        const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
        if (moved < wantSpeed * dt * 0.25) { this.stuckT += dt; if (this.stuckT > 0.8) { this.stuckT = 0; this.sideT = rnd(0.6, 1.4); this.sideDir = Math.random() < 0.5 ? -1 : 1; } }
        else this.stuckT = Math.max(0, this.stuckT - dt);
      }
    }
    this.anim.speed = Math.hypot(this.vel.x, this.vel.z);
    // battle cries
    this.barkT -= dt;
    if (this.barkT < 0) {
      this.barkT = rnd(10, 30);
      const d = this.distTo(P.pos);
      if (d < 14 && this.anim.combat && !g.hud.modal) {
        const lines = this.team === 'sun' ? SUN_LINES : def.undead ? DEAD_LINES : RED_LINES;
        g.hud.bubble(this, pick(lines));
        if (d < 18) g.audio.play(def.undead ? 'rattle' : 'shout', 0.5, this.pos);
      }
    }
    this.place(dt, lod);
    return true;
  }

  place(dt, lod) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.anim.flagT += dt;
    if (lod === 0 || (lod === 1 && (this.army.frame + this.uid) % 2 === 0) || (lod === 2 && (this.army.frame + this.uid) % 4 === 0)) {
      const mdt = lod === 0 ? dt : lod === 1 ? dt * 2 : dt * 4;
      this.model.update(mdt, this.anim);
      if (this.horse) this.horse.update(mdt, { speed: this.anim.speed, rear: this.rear, dead: this.dead, deathT: this.deathT, fallSide: this.fallSide });
    }
    const pop = 1 + this.flash * 0.05;
    this.model.mesh.scale.setScalar(pop);
  }

  pickMove(dist) {
    const def = this.def;
    if (def.moves) {
      let total = 0; const opts = [];
      for (const m of def.moves) { if ((m.reach || def.reach) + 0.4 < dist) continue; const w = m.w ?? 1; total += w; opts.push([m, w]); }
      if (!opts.length) return def.moves[0];
      let r = Math.random() * total;
      for (const [m, w] of opts) { r -= w; if (r <= 0) return m; }
      return opts[0][0];
    }
    if (def.thrust) return { anim: 'thrust', dur: 0.95, hit: 0.55, mult: 1 };
    if (def.heavy && Math.random() < 0.4) return { anim: 'heavy', dur: 1.15, hit: 0.56, mult: 1.35 };
    return { anim: 'attack', dur: rnd(0.85, 1.05), hit: 0.56, mult: 1, chain: def.elite && Math.random() < 0.4 ? 1 : 0 };
  }

  startMove(mv, chained = false) {
    this.move = mv; this.at = chained ? 0.15 : 0; this.hitDone = false; this.glinted = false;
    if (!chained) this.chain = 0;
  }

  // a ranged unit lets fly at its target, leading a moving one
  loose(t) {
    if (!t || t.dead) return;
    const g = this.g, def = this.def, P = g.player;
    const from = new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 1.45 * this.scale, this.pos.z + Math.cos(this.yaw) * 0.5);
    const v = t === P ? P.vel : t.vel;
    const d = this.distTo(t.pos), tof = d / (def.ranged === 'bolt' ? 60 : 38);
    const aim = new THREE.Vector3(t.pos.x + v.x * tof * 0.8, t.pos.y + (t === P ? 1.2 : 1.1 * (t.scale || 1)), t.pos.z + v.z * tof * 0.8);
    const spread = (t === P ? 0.045 : 0.03) * d * (g.battle ? Math.max(0.6, 1 - g.battle.tier * 0.1) : 1);
    aim.x += rnd(-1, 1) * spread; aim.y += rnd(-0.6, 0.8) * spread; aim.z += rnd(-1, 1) * spread;
    g.proj.shoot(def.ranged, from, aim, this.team, this.dmg * (t === P ? 0.85 : 1), this);
    if (this.distTo(P.pos) < 45) g.audio.play(def.ranged === 'bolt' ? 'crossbowFire' : 'arrow', 0.5, this.pos);
  }

  strike(mv, t, dist, toT) {
    const g = this.g, P = g.player, def = this.def;
    if (!t || t.dead) return;
    const reach = mv.reach || def.reach || 2.3;
    const near = this.distTo(P.pos) < 32;
    if (mv.kind === 'aoe') {
      g.fx.shockwave(this.pos.x + Math.sin(this.yaw) * 1.5, this.pos.y + 0.1, this.pos.z + Math.cos(this.yaw) * 1.5, reach, def.undead ? 0x60c0ff : 0xffa040);
      g.audio.play('slam', 1, this.pos);
      const pd = this.distTo(P.pos);
      P.trauma = Math.max(P.trauma, clamp(1 - pd / 16, 0.15, 0.9));
      if (pd < reach && P.grounded) { const r = P.takeHit(this.dmg * mv.mult, this.pos, 'unblockable', this); if (r === 'hit') P.vel.y = 4; }
      for (const o of this.army.alive.sun) if (o.distTo(this.pos) < reach) o.receiveHit(this.dmg * 1.5, 'heavy', this);
      return;
    }
    if (t === P) {
      const off = Math.abs(angleDiff(this.yaw, toT));
      if (dist < reach + P.radius + 0.35 && off < 1.2 && Math.abs(P.pos.y - this.pos.y) < 2.2) {
        const r = P.takeHit(this.dmg * (mv.mult || 1), this.pos, mv.kind || 'melee', this);
        if (r === 'hit') { g.audio.play('hitPlayer', 1); g.fx.blood(P.pos.x, P.pos.y + 1.2, P.pos.z, 6); }
        if (r === 'parried') this.staggerFor(1.3);
      } else g.audio.play('whiff', 0.6, this.pos);
      return;
    }
    if (dist < reach + t.radius + 0.5) {
      const mul = (this.team === 'sun' ? 0.75 : 0.62) * (this.buffT > 0 ? 1.5 : 1);
      const r = t.receiveHit(this.dmg * (mv.mult || 1) * mul, mv.anim === 'heavy' ? 'heavy' : 'npc', this);
      if (!r) return;
      const hy = t.pos.y + 1.2 * (t.scale || 1);
      if (r.blocked) { if (near) { g.fx.sparks(t.pos.x, hy, t.pos.z, 6); g.audio.play('clang', 0.45, t.pos); } }
      else if (near) {
        if (t.def.undead) { g.fx.bone(t.pos.x, hy, t.pos.z, 6); g.audio.play('hitBone', 0.5, t.pos); }
        else { g.fx.blood(t.pos.x, hy, t.pos.z, 7); g.audio.play('hitFlesh', 0.5, t.pos); }
      }
    } else if (near) g.audio.play('whiff', 0.35, this.pos);
  }

  staggerFor(t) {
    if (this.dead) return;
    this.stagger = this.isBoss ? t * 0.55 : t;
    this.move = null;
    this.army.releaseToken(this);
  }

  // Returns {dmg, blocked, killed}
  receiveHit(dmg, kind, from, opts = {}) {
    if (this.dead) return null;
    const def = this.def;
    const fp = from ? from.pos : this.pos;
    const toF = Math.atan2(fp.x - this.pos.x, fp.z - this.pos.z);
    const facing = Math.abs(angleDiff(this.yaw, toF)) < 1.0;
    if (from && from !== this.g.player && !from.dead && from.team !== this.team && !this.target) this.target = from;
    const unblockable = kind === 'heavy' || kind === 'bash' || kind === 'boulder' || kind === 'trample' || kind === 'volley' || kind === 'bolt';
    if (def.block && facing && !this.move && this.stagger <= 0 && !unblockable && Math.random() < def.block * (kind === 'npc' ? 1.15 : 1) * (kind === 'arrow' ? 0.8 : 1)) {
      this.blockAnim = true; this.flinch = 0.28;
      return { dmg: 0, blocked: true };
    }
    if (kind === 'bash') { if (!this.isBoss) this.staggerFor(1.0); else this.poise += 30; }
    const d = dmg * (this.stagger > 0 ? 1.5 : 1);
    this.hp -= d; this.flash = 1;
    this.poise += d * (kind === 'heavy' ? 2.2 : 1);
    if (this.poise > (def.poise || 10) && !this.move) { this.flinch = 0.3; this.poise = 0; this.blockAnim = false; }
    else if (this.poise > (def.poise || 10) * 2) { this.move = null; this.flinch = 0.35; this.poise = 0; this.blockAnim = false; }
    if (kind === 'heavy' && !this.isBoss && !def.rider) this.staggerFor(0.9);
    if (!def.rider) {
      const kx = this.pos.x - fp.x, kz = this.pos.z - fp.z, kl = Math.hypot(kx, kz) || 1;
      const kb = (kind === 'heavy' ? 6 : kind === 'npc' ? 1.2 : 2.5) * (this.isBoss ? 0.2 : 1);
      this.vel.x += kx / kl * kb; this.vel.z += kz / kl * kb;
    }
    if (this.hp <= 0) this.die(from, kind, opts);
    return { dmg: d, blocked: false, killed: this.dead };
  }

  die(killer, kind, opts = {}) {
    if (this.dead) return;
    this.dead = true; this.hp = 0; this.deathT = 0; this.move = null;
    this.army.releaseToken(this);
    const fp = killer ? killer.pos : this.pos;
    const toK = Math.atan2(fp.x - this.pos.x, fp.z - this.pos.z);
    const facing = Math.abs(angleDiff(this.yaw, toK)) < PI / 2;
    this.anim.fallDir = facing ? 1 : -1;
    this.anim.fallSide = rnd(-1, 1);
    this.fallSide = Math.random() < 0.5 ? -1 : 1;
    this.anim.deathKind = kind === 'boulder' || kind === 'trample' || kind === 'heavy' ? 0 : (Math.random() < 0.4 ? 1 : 0);
    this.anim.action = null;
    if (opts.fling) this.fling = opts.fling.clone();
    this.army.onDeath(this, killer, kind, opts);
  }

  bossLogic() {
    const f = this.hp / this.maxHp;
    if (this.phase === 1 && f < 0.5) { this.phase = 2; this.staggerFor(1.2); this.g.onBossPhase(this); }
  }

  updateDead(dt, lod) {
    this.deathT += dt;
    this.anim.dead = true; this.anim.deathT = this.deathT;
    if (this.fling) {
      this.pos.addScaledVector(this.fling, dt);
      this.fling.y -= 20 * dt;
      const gy = this.g.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
      if (this.pos.y <= gy && this.fling.y < 0) { this.pos.y = gy; this.fling = null; }
      this.root.rotation.x += dt * 4;
    } else this.root.rotation.x *= Math.exp(-dt * 6);
    if (this.deathT > (this.sinkAt || 30)) this.pos.y -= dt * 0.5;
    this.root.position.copy(this.pos);
    if (this.deathT < 3 && lod < 2) {
      this.model.update(dt, this.anim);
      if (this.horse) this.horse.update(dt, { speed: 0, dead: true, deathT: this.deathT, fallSide: this.fallSide });
    }
    return this.deathT < (this.sinkAt || 30) + 3;
  }

  // ---------------------------------------------------------------- lancers
  updateRider(dt, lod) {
    const g = this.g, def = this.def, P = g.player, a = this.army;
    this.thinkT -= dt; this.flash = Math.max(0, this.flash - dt * 4);
    this.rear = Math.max(0, this.rear - dt * 0.8);
    const foes = a.alive[this.team === 'sun' ? 'red' : 'sun'];
    if (a.hold && this.slot) {
      const sx = this.slot.x - this.pos.x, sz = this.slot.z - this.pos.z, sd = Math.hypot(sx, sz);
      this.chargeTo = sd > 1 ? { x: this.slot.x, z: this.slot.z, slow: true } : null;
      if (!this.chargeTo) this.yaw += angleDiff(this.yaw, this.slot.yaw) * Math.min(1, dt * 3);
    } else if (this.thinkT <= 0) {
      this.thinkT = rnd(0.4, 0.7);
      const done = !this.chargeTo || this.distTo(this.chargeTo) < 7;
      if (done) {
        // aim the next pass through the thickest knot of foes
        let cx = 0, cz = 0, n = 0;
        for (const o of foes) if (o.distTo(this.pos) < 90) { cx += o.pos.x; cz += o.pos.z; n++; }
        if (this.team === 'red' && !P.dead && this.distTo(P.pos) < 90) { cx += P.pos.x * 3; cz += P.pos.z * 3; n += 3; }
        if (n) {
          cx /= n; cz /= n;
          const dx = cx - this.pos.x, dz = cz - this.pos.z, d = Math.hypot(dx, dz) || 1;
          this.chargeTo = { x: cx + dx / d * 24, z: cz + dz / d * 24 };
          this.trampled.clear();
          if (this.distTo(P.pos) < 70) { g.audio.play('gallop', 0.8, this.pos); if (Math.random() < 0.4) g.audio.play('horse', 0.8, this.pos); }
        } else if (this.order) this.chargeTo = { x: this.order.x + rnd(-6, 6), z: this.order.z + rnd(-6, 6), slow: true };
        const B = a.bounds;
        if (this.chargeTo && B) { this.chargeTo.x = clamp(this.chargeTo.x, B.x0, B.x1); this.chargeTo.z = clamp(this.chargeTo.z, B.z0, B.z1); }
      }
    }
    let want = 0;
    if (this.chargeTo) {
      const dx = this.chargeTo.x - this.pos.x, dz = this.chargeTo.z - this.pos.z;
      const ty = Math.atan2(dx, dz), diff = angleDiff(this.yaw, ty);
      const sp = Math.hypot(this.vel.x, this.vel.z);
      this.yaw += clamp(diff, -1, 1) * dt * (sp > 6 ? 1.1 : 2.4);
      want = this.chargeTo.slow ? 3.2 : (Math.abs(diff) > 1.2 ? 5 : def.speed * (this.buffT > 0 ? 1.1 : 1));
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const sp0 = Math.hypot(this.vel.x, this.vel.z);
    const nsp = sp0 + clamp(want - sp0, -dt * 8, dt * 4.5);
    this.vel.set(fx * nsp, 0, fz * nsp);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (g.colliders.resolve(this.pos, 0.9, 2.4)) { this.vel.multiplyScalar(0.5); if (this.chargeTo && !this.chargeTo.slow && Math.random() < dt * 2) this.chargeTo = null; }
    this.pos.y = g.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
    // the charge: anything in the lancers' path is ridden down
    if (nsp > 5.5) {
      for (const o of foes) {
        if (this.trampled.has(o)) continue;
        const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < 2.3 && dx * fx + dz * fz > -0.3) {
          this.trampled.add(o);
          const fling = new THREE.Vector3(fx * 7 + dx / (d || 1) * 3, 5, fz * 7 + dz / (d || 1) * 3);
          o.receiveHit(this.dmg * (o.def.rider ? 0.5 : 1.5), 'trample', this, { fling });
          if (this.distTo(P.pos) < 35) { g.audio.play('hitFlesh', 0.8, o.pos); g.fx.blood(o.pos.x, o.pos.y + 1.2, o.pos.z, 10); }
        }
      }
      if (this.team === 'red' && !P.dead && !this.trampled.has(P)) {
        const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < 2.4 && dx * fx + dz * fz > -0.3 && Math.abs(P.pos.y - this.pos.y) < 2) {
          this.trampled.add(P);
          const r = P.takeHit(this.dmg * 0.6, this.pos, 'melee', this);
          if (r === 'hit' || r === 'blocked') { P.vel.x += fx * 9; P.vel.z += fz * 9; P.vel.y = 4; P.grounded = false; P.trauma = Math.max(P.trauma, 0.8); g.audio.play('hitPlayer', 1); }
        }
      }
      this.anim.action = 'charge';
    } else this.anim.action = null;
    this.anim.ride = true; this.anim.speed = nsp;
    this.place(dt, lod);
    return true;
  }

  dispose() { this.g.scene.remove(this.root); this.removed = true; }
}

// ------------------------------------------------------------------ Army
export class Army {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.alive = { sun: [], red: [] };
    this.forts = [];
    this.hold = false; this.cheer = null;
    this.tokens = new Set();
    this.engaged = new Map();
    this.frame = 0;
    this.bounds = null;
  }

  spawn(type, x, z, yaw, opts) {
    const s = new Soldier(this, type, x, z, yaw, opts);
    this.list.push(s);
    this.alive[s.team].push(s);
    return s;
  }

  count(team) { return this.alive[team].length; }

  clear() {
    for (const s of this.list) s.dispose();
    this.list = []; this.alive = { sun: [], red: [] };
    this.tokens.clear(); this.engaged.clear();
  }

  requestToken(s) {
    if (s.hasToken) return true;
    if (s.isBoss) { s.hasToken = true; return true; }
    for (const t of this.tokens) if (t.dead || t.removed || !t.hasToken || t.target !== this.g.player) { t.hasToken = false; this.tokens.delete(t); }
    const max = 2 + Math.min(2, this.g.battle ? this.g.battle.tier : 0);
    if (this.tokens.size < max) { this.tokens.add(s); s.hasToken = true; return true; }
    return false;
  }
  releaseToken(s) { if (s.hasToken) { s.hasToken = false; this.tokens.delete(s); } }
  releaseAll() { for (const t of this.tokens) t.hasToken = false; this.tokens.clear(); }

  onDeath(s, killer, kind, opts) {
    const arr = this.alive[s.team], i = arr.indexOf(s);
    if (i >= 0) arr.splice(i, 1);
    // the field can only hold so many dead before the oldest fade
    const dead = this.list.filter((o) => o.dead && !o.sinkAt);
    s.sinkAt = 26;
    if (dead.length > 42) dead[0].sinkAt = Math.min(dead[0].deathT + 0.5, 26);
    this.g.onSoldierKilled(s, killer, kind, opts);
  }

  nearestFoe(team, p, maxD = 1e9) {
    let best = null, bd = maxD;
    for (const o of this.alive[team === 'sun' ? 'red' : 'sun']) { const d = o.distTo(p); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  update(dt, camPos) {
    this.frame++;
    // who is fighting whom (to spread attackers out)
    this.engaged.clear();
    for (const s of this.list) if (!s.dead && s.target && s.target !== this.g.player) this.engaged.set(s.target, (this.engaged.get(s.target) || 0) + 1);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (s.removed) { this.list.splice(i, 1); continue; }
      const d = Math.hypot(s.pos.x - camPos.x, s.pos.z - camPos.z);
      const lod = d < 55 ? 0 : d < 110 ? 1 : 2;
      s.root.visible = d < 190;
      const castS = d < 42;
      if (s.model.mesh.castShadow !== castS) { s.model.mesh.castShadow = castS; if (s.horse) s.horse.mesh.castShadow = castS; }
      const keep = s.update(dt, lod);
      if (!keep) { s.dispose(); this.list.splice(i, 1); }
    }
    // shoulder room: soldiers push each other apart
    const L = this.list, n = L.length;
    for (let i = 0; i < n; i++) {
      const a = L[i]; if (a.dead || a.post) continue;
      for (let j = i + 1; j < n; j++) {
        const b = L[j]; if (b.dead || b.post) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const m = a.radius + b.radius;
        if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz);
        if (d < m && d > 1e-4 && Math.abs(a.pos.y - b.pos.y) < 1.6) {
          const push = (m - d) * 0.5, ux = dx / d, uz = dz / d;
          const wa = a.def.rider ? 0.1 : 1, wb = b.def.rider ? 0.1 : 1;
          a.pos.x -= ux * push * wa; a.pos.z -= uz * push * wa;
          b.pos.x += ux * push * wb; b.pos.z += uz * push * wb;
        }
      }
    }
  }
}
