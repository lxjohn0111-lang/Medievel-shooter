// Game orchestrator for Bannerfall: builds the Marches of Aurel, runs the
// simulation loop, resolves the knight's blows and bolts, drives the battles,
// rewards (XP, gold, medals, kill-streak horn calls), saves, ads and music.
import * as THREE from 'three';
import { buildTextures } from '../render/textures.js';
import { makeMaterials } from '../render/materials.js';
import { PixelPipeline } from '../render/pipeline.js';
import { DayNight } from '../render/sky.js';
import { U } from '../render/shared.js';
import { Terrain } from '../world/terrain.js';
import { buildWater } from '../world/water.js';
import { Vegetation, GrassField } from '../world/vegetation.js';
import { Colliders } from '../world/colliders.js';
import { planWorld, buildWorld } from '../world/world.js';
import { Architect } from '../world/buildings.js';
import { Viewmodel } from '../entities/viewmodel.js';
import { SWORDS } from '../entities/models.js';
import { Player } from './player.js';
import { Army } from './army.js';
import { Projectiles } from './projectiles.js';
import { Tutorial } from './tutorial.js';
import { Battle, BATTLES, LAST_STAND } from './battle.js';
import { rankName, xpFor, STREAKS, MEDALS } from './progression.js';
import { Input } from './input.js';
import { FX } from '../fx/particles.js';
import { Audio } from '../audio/audio.js';
import { HUD } from '../ui/hud.js';
import { openPause, openResults, openPerks, openEnding } from '../ui/menus.js';
import { clamp, angleDiff } from '../core/math.js';

const PI = Math.PI;
const SAVE_KEY = 'bannerfall_save_v1', SET_KEY = 'bannerfall_settings_v1';
const rnd = (a, b) => a + Math.random() * (b - a);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const _v = new THREE.Vector3();

function defaultState() {
  return {
    v: 1, level: 1, xp: 0, gold: 0, potions: 3, maxPotions: 3, sword: 0, shield: 0, armor: 0, xbow: 0,
    perks: {}, pendingPerks: 0, battle: 0, tier: 0, stars: {}, kills: 0, deaths: 0, wins: 0, battles: 0,
    hints: [], lastStand: false, bestWave: 0, endingSeen: false, medals: {}, tutorialDone: false,
  };
}

export class Game {
  constructor(platform) {
    this.platform = platform;
    platform.migrateLocal?.([SAVE_KEY, SET_KEY]);
    this.U = U;
    this.time = 0;
    this.paused = false; this.adPause = false; this.started = false;
    this.hitstop = 0; this.slowmo = 0; this.slowmoScale = 1;
    this.inCombat = false; this.combatT = 0;
    this.streak = 0; this.ready = []; this.multi = 0; this.lastKillT = -99;
    this.rallyT = 0; this.dmgTakenMul = 1; this.fovPunch = 0;
    const savedSet = this._load(SET_KEY) || {};
    if (!(savedSet.v >= 2)) delete savedSet.pixel; // Fine became the default pixel size: settings saved before that take it once
    this.settings = Object.assign({ master: 0.8, music: 0.55, sfx: 0.9, sens: 1, pixel: 2, quality: 'high', invertY: false }, savedSet, { v: 2 });
  }

  _load(key) { try { const s = this.platform.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

  async load(progress) {
    const container = document.getElementById('game');
    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    container.appendChild(renderer.domElement);
    this.scene = new THREE.Scene();
    this.vmScene = new THREE.Scene();
    this._qInv = new THREE.Quaternion();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.1, 2400);
    this.vmCamera = new THREE.PerspectiveCamera(66, 1, 0.01, 10);
    this.pipeline = new PixelPipeline(renderer);
    this.pipeline.params.fade = 1;
    this.day = new DayNight(this.scene, this.vmScene);
    const saved = this._load(SAVE_KEY);
    this.state = Object.assign(defaultState(), saved || {});
    this.isNew = !saved;
    progress(0.08, 'Painting the banners…'); await nextFrame();
    this.tex = buildTextures();
    this.mats = makeMaterials(this.tex);
    progress(0.22, 'Raising the Marches…'); await nextFrame();
    this.plan = planWorld();
    this.terrain = new Terrain();
    this.terrain.generate();
    this.terrain.buildMeshes(this.scene, this.tex);
    buildWater(this.scene, this.terrain);
    progress(0.42, 'Building castles and siege lines…'); await nextFrame();
    this.colliders = new Colliders();
    this.arch = new Architect(this.terrain, this.colliders);
    this.worldInfo = buildWorld(this.plan, this.arch, this.terrain, this.colliders);
    this.arch.finalize(this.scene, this.mats);
    progress(0.6, 'Planting the forests…'); await nextFrame();
    this.veg = new Vegetation(this.scene, this.terrain, this.colliders, this.mats);
    this.veg.plant();
    this.grass = new GrassField(this.scene, this.terrain, this.tex);
    progress(0.74, 'Mustering the hosts…'); await nextFrame();
    const device = this.platform.deviceType();
    this.input = new Input(renderer.domElement, document.getElementById('ui'), device ? device !== 'desktop' : null);
    if (this.input.touch) document.body.classList.add('touchmode');
    this.audio = new Audio();
    this.fx = new FX(this);
    this.hud = new HUD(this, document.getElementById('ui'));
    this.player = new Player(this);
    this.vm = new Viewmodel(this.vmScene, this.mats);
    this.army = new Army(this);
    this.proj = new Projectiles(this);
    this.windmills = this.arch.anim.filter((a) => a.type === 'spin');
    this.hud.shownHints = new Set(this.state.hints || []);
    progress(0.86, 'Sounding the horns…'); await nextFrame();
    // the war begins at once: draw up the current battle (a newcomer first
    // drills on a straw dummy behind the lines while the host waits)
    this.tutorial = new Tutorial(this);
    this.startBattle(this.campaignDef(), { quiet: true, tutorial: !this.state.tutorialDone });
    this.equipChanged();
    this.applySettings();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    // compile shaders up front with a first render
    this.player.updateCamera(this.camera, 0.016);
    this.day.update(0, this.player.pos, this.pipeline);
    this.veg.updateLOD(this.camera.position, true);
    this.grass.update(this.camera.position);
    this.army.update(0.016, this.camera.position);
    this.pipeline.render(this.scene, this.camera, this.vmScene, this.vmCamera);
    this.input.onLockChange = (locked) => {
      if (!locked && this.started && !this.hud.modal && !this.player.dead && !this.input.touch && !this.battle?.over) openPause(this);
      if (locked) this.audio.init();
    };
    progress(1, 'To battle!');
  }

  // ------------------------------------------------------------------ battles
  campaignDef() { return BATTLES[this.state.battle % BATTLES.length]; }
  get tier() { return this.state.tier || 0; }

  startBattle(def, opts = {}) {
    const S = this.state, P = this.player;
    this.tutorial?.cleanup();
    if (this.battle) this.battle.dispose();
    this.battle = new Battle(this, def, { tier: def.mode === 'waves' ? 0 : S.tier });
    this.battle.setup();
    this.battleIndex = BATTLES.indexOf(def);
    // a fresh knight for a fresh field
    P.dead = false; P.action = null; P.invuln = 0;
    P.hp = P.stats.maxHp; P.stamina = P.stats.maxSt;
    P.ammo = P.stats.maxAmmo; P.loaded = true;
    P.setWeapon('sword', true);
    S.potions = S.maxPotions + (S.perks.alchemy || 0);
    this.streak = 0; this.ready = []; this.multi = 0; this.lastKillT = -99; this.rallyT = 0;
    this.respawnT = 0; this.resultsT = undefined;
    this.pipeline.params.fade = 1;
    this.pipeline.params.saturation = 1.18;
    this.hud.onBattleStart(this.battle);
    this.hud.updateStats(); this.hud.updateAmmo(); this.hud.setStreak(this.streak, this.ready);
    if (opts.tutorial) this.tutorial.begin();
    if (!opts.quiet) { this.platform.gameplayStart(); if (!this.input.touch) this.input.requestLock(); }
  }

  nextBattle() {
    const S = this.state;
    this.startBattle(this.campaignDef());
    this.save();
    S.battles++;
  }
  replayBattle() { this.startBattle(this.battle.def); }
  // the training drill again, before the next campaign battle (pause menu)
  startTutorial() { this.startBattle(this.campaignDef(), { tutorial: true }); }
  playBattle(i) { this.startBattle(i === 'last' ? LAST_STAND : BATTLES[i]); }

  // ------------------------------------------------------------------ helpers
  groundAt(x, z, y) {
    let h = this.terrain.getHeight(x, z);
    const p = this.colliders.platformAt(x, z, y, 0.65);
    if (p.y > h) h = p.y;
    return h;
  }
  surfaceAt(x, z) {
    const s = this.terrain.splatAt(x, z);
    if (s.cobble > 0.45) return 'stone';
    if (s.dirt > 0.45 || s.field > 0.5 || s.sand > 0.5) return 'dirt';
    return 'grass';
  }
  blockers(pos, r) {
    // the knight cannot walk through soldiers or horses
    for (const s of this.army.list) {
      if (s.dead) continue;
      const dx = pos.x - s.pos.x, dz = pos.z - s.pos.z, m = r + s.radius * 0.9;
      if (Math.abs(dx) > m || Math.abs(dz) > m || Math.abs(pos.y - s.pos.y) > 1.6) continue;
      const d = Math.hypot(dx, dz);
      if (d < m && d > 1e-4) { const k = (m - d) * (s.def.rider ? 1 : 0.6); pos.x += dx / d * k; pos.z += dz / d * k; }
    }
  }
  boundPlayer(pos) {
    const b = this.army.bounds;
    if (!b) return;
    const m = 40;
    pos.x = clamp(pos.x, b.x0 - m, b.x1 + m);
    pos.z = clamp(pos.z, b.z0 - m, b.z1 + m);
  }
  // nearest living foe in front of the knight between min and max distance (for attack lunges)
  nearestFoe(min, max) {
    const P = this.player;
    for (const e of this.army.alive.red) {
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) - e.radius;
      if (d > min && d < max && Math.abs(angleDiff(P.yaw, Math.atan2(-dx, -dz))) < 0.7) return e;
    }
    return null;
  }
  // where the knight is looking, on the ground (for horn calls)
  aimPoint(maxD = 110) {
    const cam = this.camera, dir = _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const p = new THREE.Vector3();
    let d = 4;
    for (; d < maxD; d += 1.5) { p.copy(cam.position).addScaledVector(dir, d); if (p.y <= this.terrain.getHeight(p.x, p.z) + 0.2) break; }
    if (d >= maxD) p.copy(cam.position).addScaledVector(dir, Math.min(60, maxD));
    const P = this.player.pos, dd = Math.hypot(p.x - P.x, p.z - P.z);
    if (dd < 18) { const f = this.player.forward(); p.x = P.x + f.x * 22; p.z = P.z + f.z * 22; }
    p.y = this.groundAt(p.x, p.z, p.y + 3);
    return p;
  }
  xpFor(l) { return xpFor(l); }

  // the objective the knight should head for
  questTarget() {
    const B = this.battle;
    if (!B || !B.points || B.over || !B.live) return null;
    const P = this.player.pos;
    if (B.bossPhase && B.boss && !B.boss.dead) return { x: B.boss.pos.x, y: B.boss.pos.y + 1.5, z: B.boss.pos.z, label: B.boss.name };
    let best = null;
    if (B.mode === 'rush') best = B.points[Math.min(B.active, B.points.length - 1)];
    else if (B.mode === 'conquest') {
      let bs = 1e9;
      for (const p of B.points) { if (p.owner === 'sun' && !p.contested) continue; const d = Math.hypot(p.x - P.x, p.z - P.z) * (p.contested ? 0.6 : 1); if (d < bs) { bs = d; best = p; } }
    } else {
      let bs = -1e9;
      for (const p of B.points) { const sc = p.count.red * 10 - Math.hypot(p.x - P.x, p.z - P.z) * 0.1 + (p.contested ? 20 : 0); if (sc > bs) { bs = sc; best = p; } }
    }
    if (!best) return null;
    if (best.playerIn) return null;
    return { x: best.x, y: best.y + 5.5, z: best.z, label: best.id };
  }

  compassMarkers() {
    const out = [], B = this.battle;
    if (!B || !B.points) return out;
    for (const p of B.points) {
      const col = p.locked ? '#8a8078' : p.owner === 'sun' ? '#6aa8ff' : p.owner === 'red' ? '#ff5a48' : '#f4e6c4';
      out.push({ id: 'pt' + p.idx, x: p.x, z: p.z, icon: `<b style="color:${col}">${p.id}</b>`, showDist: true });
    }
    if (B.boss && !B.boss.dead) out.push({ id: 'boss', x: B.boss.pos.x, z: B.boss.pos.z, icon: '☠', cls: 'enemy', showDist: true });
    if (B.captain && !B.captain.dead) out.push({ id: 'cap', x: B.captain.pos.x, z: B.captain.pos.z, icon: '<span style="color:#ffd040">♛</span>' });
    const P = this.player.pos;
    let n = 0;
    for (const e of this.army.alive.red) {
      if (!e.def.rider || n > 5) continue;
      if (Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 90) { out.push({ id: 'r' + e.uid, x: e.pos.x, z: e.pos.z, icon: '♞', cls: 'enemy' }); n++; }
    }
    return out;
  }

  // ------------------------------------------------------------------ combat
  playerStrike(kind) {
    const P = this.player, st = P.stats, S = this.state;
    let reach = 2.75 + (SWORDS[S.sword].len - 0.78) * 0.9, arc = 1.15, mult = 1, maxHits = 2;
    if (kind === 'a3') mult = 1.35;
    if (kind === 'heavy') { mult = st.heavyMul * (0.6 + 0.4 * (P.heavyPower ?? 1)); arc = 1.45; maxHits = 4 + 2 * (S.perks.cleave || 0); reach += 0.35; }
    if (kind === 'bash') { mult = 0.25; reach = 1.95; arc = 0.95; }
    if (this.rallyT > 0) mult *= 1.25;
    const targets = [];
    for (const e of this.army.alive.red) {
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z;
      const d = Math.hypot(dx, dz) - e.radius;
      if (d > reach || Math.abs(e.pos.y - P.pos.y) > 2.4) continue;
      const ang = Math.abs(angleDiff(P.yaw, Math.atan2(-dx, -dz)));
      if (ang > arc && d > 0.6) continue;
      targets.push([d, e]);
    }
    targets.sort((a, b) => a[0] - b[0]);
    // the straw dummy of the training drill takes blows too
    let hits = this.tutorial?.strike(kind, reach, arc) ? 1 : 0;
    const B = this.battle;
    for (const [, e] of targets.slice(0, maxHits)) {
      const crit = Math.random() < st.crit + (kind === 'heavy' ? 0.12 : 0);
      let dmg = st.dmg * mult * (crit ? 1.85 : 1) * rnd(0.92, 1.08);
      if (S.sword >= 4 && e.def.undead) dmg *= 1.4;
      const staggered = e.stagger > 0;
      if (staggered) dmg *= 1 + 0.5 * (S.perks.riposte || 0);
      e.riposted = staggered;
      const r = e.receiveHit(dmg, kind, P);
      if (!r) continue;
      const hy = e.pos.y + (e.def.rider ? 2.2 : 1.2 * e.scale);
      if (r.blocked) {
        this.audio.play('clang', 1, e.pos); this.fx.sparks(e.pos.x, hy + 0.2, e.pos.z, 14);
        this.hud.floatText('BLOCKED', e.pos.x, hy + 0.6, e.pos.z, 'weak');
        P.trauma = Math.max(P.trauma, 0.25); this.hitstop = Math.max(this.hitstop, 0.06);
        if (kind !== 'heavy') { P.action = null; }
        this.hud.hint('guardbreak', this.input.touch ? 'Shielded foes: <b>hold ⚔</b> for a heavy blow or <b>bash</b> while blocking to break their guard' : 'Shielded foes: <b>hold left click</b> for a heavy blow, or <b>left click while blocking</b> to shield-bash');
        hits++;
        continue;
      }
      hits++;
      if (B) B.stats.damage += r.dmg;
      const und = e.def.undead;
      if (und) { this.fx.bone(e.pos.x, hy, e.pos.z, crit ? 18 : 10); this.audio.play('hitBone', 1, e.pos); }
      else {
        this.fx.blood(e.pos.x, hy, e.pos.z, crit ? 18 : 10); this.audio.play('hitFlesh', 1, e.pos);
        if (r.killed || crit) this.fx.bloodBurst(e.pos.x, hy, e.pos.z, _v.set(e.pos.x - P.pos.x, 0.4, e.pos.z - P.pos.z).normalize(), r.killed ? 22 : 12);
      }
      if (S.sword >= 4) this.fx.sparks(e.pos.x, hy, e.pos.z, 8, [1.2, 0.6, 0.15]);
      if (crit) this.audio.play('crit', 0.8);
      this.hud.floatText(Math.round(r.dmg) + (crit ? '!' : ''), e.pos.x, hy + 0.7, e.pos.z, crit ? 'crit' : 'dmg');
      this.hud.hitMarker(crit || r.killed);
      this.hitstop = Math.max(this.hitstop, kind === 'heavy' ? 0.1 : crit ? 0.08 : 0.055);
      P.trauma = Math.max(P.trauma, kind === 'heavy' ? 0.42 : 0.18);
      if (st.lifesteal) P.hp = Math.min(st.maxHp, P.hp + r.dmg * st.lifesteal);
    }
    if (!hits && kind !== 'bash') this.audio.play('whiff', 0.5);
    return hits;
  }

  firePlayerBolt() {
    const P = this.player, st = P.stats, cam = this.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const spread = (1 - P.aimK) * 0.032 + Math.min(0.02, (P.hspeed || 0) * 0.003) * (1 - P.aimK * 0.7);
    dir.x += rnd(-spread, spread); dir.y += rnd(-spread, spread) * 0.7; dir.z += rnd(-spread, spread);
    dir.normalize();
    const from = cam.position.clone().addScaledVector(dir, 0.5); from.y -= 0.06;
    const p = this.proj.fireBolt(from, dir, st.boltDmg * (this.rallyT > 0 ? 1.25 : 1) * rnd(0.95, 1.05));
    if (p) p.head = st.headMul;
    this.vm.recoil(1);
    P.trauma = Math.max(P.trauma, 0.14);
    P.pitch += 0.012;
    this.audio.play('crossbowFire', 1);
    this.hud.updateAmmo();
    this.hud.hint('xbow', this.input.touch ? 'Hold <b>🛡</b> to aim down the sights. <b>Headshots</b> deal double damage!' : 'Hold <b>right click</b> to aim down the sights. <b>Headshots</b> deal double damage! <b>R</b> spans the crossbow.');
  }

  onPlayerShot(o, res, head) {
    const B = this.battle;
    const y = o.pos.y + (head ? 1.75 * o.scale : 1.2 * o.scale);
    if (res.blocked) { this.hud.floatText('BLOCKED', o.pos.x, y + 0.5, o.pos.z, 'weak'); return; }
    if (B) B.stats.damage += res.dmg;
    this.hud.hitMarker(head || res.killed);
    this.hud.floatText(Math.round(res.dmg) + (head ? '!' : ''), o.pos.x, y + 0.5, o.pos.z, head ? 'crit' : 'dmg');
    if (head) { this.audio.play('headshot', 1); this.hud.floatText('HEADSHOT', o.pos.x, y + 1.0, o.pos.z, 'parry'); }
    const st = this.player.stats;
    if (st.lifesteal) this.player.hp = Math.min(st.maxHp, this.player.hp + res.dmg * st.lifesteal);
  }

  onParry(attacker) {
    const P = this.player;
    this.audio.play('parry');
    const fx = P.pos.x - Math.sin(P.yaw) * 0.8, fz = P.pos.z - Math.cos(P.yaw) * 0.8;
    this.fx.sparks(fx, P.pos.y + 1.4, fz, 26, [1.3, 1.1, 0.7]);
    this.fx.flash(fx, P.pos.y + 1.5, fz, 0xfff0c0, 12, 0.25);
    this.hud.floatText('PARRY!', fx, P.pos.y + 1.9, fz, 'parry');
    this.slowmo = 0.38; this.slowmoScale = 0.22;
    P.trauma = Math.max(P.trauma, 0.3);
    P.stamina = Math.min(P.stats.maxSt, P.stamina + 18);
    this.pipeline.params.heal = 0.35;
    this.hud.hint('riposte', 'Parried foes are <b>staggered</b>: strike now for bonus damage!');
  }

  onPlayerDamaged(d, from, kind) {
    if (from && kind !== 'fall') this.hud.damageDir?.(from);
  }

  // ------------------------------------------------------------------ deaths and rewards
  onSoldierKilled(s, killer, kind, opts = {}) {
    const B = this.battle, P = this.player;
    B?.onSoldierDeath(s);
    const near = Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z) < 45;
    if (near) this.audio.play(s.def.undead ? 'rattle' : 'grunt', 0.8, s.pos);
    if (s.def.rider && near) this.audio.play('horse', 1, s.pos);
    const byPlayer = killer === P || opts.byPlayer;
    if (s.team === 'red' && byPlayer) this.playerKill(s, kind, opts);
    else if (s.def.hero || s.isBoss || (s.def.elite && near)) {
      const kn = killer ? (killer === P ? 'You' : killer.name) : 'The field';
      const kc = killer && killer.team === 'red' ? 'red' : 'sun';
      this.hud.killfeed(`<span class="${kc}">${kn}</span> ${this.killIcon(kind)} <span class="${s.team}">${s.name}</span>`);
    }
    // a Sun soldier falling near the knight hurts morale; avenge them
    if (s.team === 'sun' && killer && killer.team === 'red' && near) killer.avengeT = this.time;
  }

  killIcon(kind) {
    return { bolt: '➹', arrow: '➶', volley: '➶', boulder: '☄', trample: '♞', heavy: '⚒', bash: '⛨' }[kind] || '⚔';
  }

  playerKill(s, kind, opts) {
    const S = this.state, B = this.battle, P = this.player, tier = this.tier;
    S.kills++;
    if (B) B.stats.kills++;
    this.streak++;
    if (B) B.stats.bestStreak = Math.max(B.stats.bestStreak, this.streak);
    // multi-kills
    if (this.time - this.lastKillT < 4.5) this.multi++; else this.multi = 1;
    this.lastKillT = this.time;
    const medals = [];
    if (this.multi === 2) medals.push('double'); else if (this.multi === 3) medals.push('triple'); else if (this.multi >= 4) medals.push('multi');
    if (opts.headshot) { medals.push('headshot'); if (B) B.stats.headshots++; }
    if (kind === 'heavy') medals.push('heavyKill');
    if (s.riposted) medals.push('parryKill');
    if (s.def.elite && !s.def.rider) medals.push('knight');
    if (s.def.rider) medals.push('lancer');
    if (s.def.banner) medals.push('standard');
    if (s.isBoss) medals.push('boss');
    if (s.avengeT && this.time - s.avengeT < 8) medals.push('avenger');
    if ((kind === 'bolt' || kind === 'pbolt') && Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z) > 38) medals.push('longshot');
    if (this.streak === 5) medals.push('streak5'); else if (this.streak === 10) medals.push('streak10'); else if (this.streak === 20) medals.push('streak20');
    // rewards
    const xpMul = 1 + tier * 0.3, gMul = (1 + 0.2 * (S.perks.fortune || 0)) * (1 + tier * 0.25);
    let xp = Math.round((s.def.xp || 10) * xpMul);
    const gold = Math.max(1, Math.round((s.def.gold || 2) * gMul * rnd(0.8, 1.25)));
    for (const m of medals) { xp += MEDALS[m].xp; S.medals[m] = (S.medals[m] || 0) + 1; if (B) B.stats.medals.push(m); }
    this.hud.killConfirm(s.name, xp, gold, opts.headshot);
    for (const m of medals) this.hud.medal(MEDALS[m].name, MEDALS[m].xp);
    this.hud.killfeed(`<span class="sun">You</span> ${this.killIcon(kind)} <span class="red">${s.name}</span>${opts.headshot ? ' <i>☠</i>' : ''}`);
    this.addGold(gold);
    this.addXP(xp);
    if (medals.length) this.audio.play('medal', 0.7);
    this.audio.play('killConfirm', 0.7);
    this.hitstop = Math.max(this.hitstop, 0.07);
    // a bolt from the crossbow is recovered from the fallen now and then
    if ((kind === 'bolt' || kind === 'pbolt') && Math.random() < 0.5 && P.ammo < P.stats.maxAmmo) { P.ammo++; this.hud.updateAmmo(); }
    // horn calls earned by the streak
    const warcry = S.perks.warcry || 0;
    for (const k of STREAKS) if (this.streak === Math.max(1, k.kills - warcry)) {
      this.ready.push(k.id);
      this.hud.streakReady(k);
      this.audio.play('levelup', 0.5);
    }
    this.hud.setStreak(this.streak, this.ready);
  }

  addXP(n) {
    const S = this.state, B = this.battle;
    S.xp += n;
    if (B) B.stats.xp += n;
    while (S.xp >= xpFor(S.level)) {
      S.xp -= xpFor(S.level); S.level++; S.pendingPerks++;
      this.fx.levelUp(); this.audio.play('levelup');
      this.hud.levelUp(S.level, rankName(S.level));
      this.player.hp = this.player.stats.maxHp;
      this.platform.happytime();
    }
    this.hud.updateStats();
  }
  addGold(n) {
    const S = this.state, B = this.battle;
    S.gold += n;
    if (B) B.stats.gold += n;
    this.hud.updateStats();
    return n;
  }

  onBossPhase(e) {
    const army = this.army;
    this.audio.play('bossRoar');
    this.player.trauma = Math.max(this.player.trauma, 0.5);
    const undead = e.def.undead;
    this.hud.bubble(e, undead ? 'RISE, my sworn dead! RISE!' : 'To me, my Blood Knights! Gut this whelp!');
    const types = undead ? ['hollowKnight', 'skeleton', 'skeleton', 'skelSpear'] : ['redKnight', 'redBerserker', 'redKnight'];
    types.forEach((t, i) => {
      const a = i / types.length * PI * 2;
      const s = army.spawn(t, e.pos.x + Math.cos(a) * 7, e.pos.z + Math.sin(a) * 7, a);
      s.target = this.player;
      if (undead) this.fx.magic(s.pos.x, s.pos.y + 1, s.pos.z, [0.4, 0.8, 1.3], 30);
    });
    e.dmg *= 1.2;
    this.hud.toast(`${e.name} is enraged!`, 'danger');
  }

  onBossIntro(boss, sub) {
    const undead = boss.def.undead;
    this.hud.showBanner(boss.name, sub || (undead ? 'Master of the Hollow Dead' : 'Warlord of the Red Host'), true, 4.5);
    this.audio.play('bossRoar');
    this.player.trauma = Math.max(this.player.trauma, 0.6);
    this.slowmo = 0.8; this.slowmoScale = 0.4;
    setTimeout(() => { if (!boss.dead) this.hud.bubble(boss, undead ? 'Kneel, little knight. Your sun has set.' : 'So the Sun sends a lamb to the butcher!'); }, 1200);
  }

  onPointCaptured(p) {
    const B = this.battle;
    if (p.playerIn) {
      if (B) B.stats.captures++;
      this.hud.medal(MEDALS.capture.name, MEDALS.capture.xp);
      this.addXP(MEDALS.capture.xp);
      this.addGold(Math.round(25 * (1 + this.tier * 0.25)));
      this.platform.happytime();
    }
  }

  onBattleLive() {
    const touch = this.input.touch;
    this.hud.hint('controls', touch ? 'Tap <b>⚔</b> to strike, hold for a heavy blow. <b>🛡</b> blocks, block on time to PARRY. <b>⇄</b> takes up the crossbow.' : '<b>Left click</b> strike (hold for heavy) · <b>Right click</b> block, on time to PARRY · <b>2</b> crossbow · <b>F</b> draught');
    this.hud.hint('objective', 'Stand inside a <b>banner ring</b> to capture it. The yellow arrow shows the way.');
    this.hud.hint('streaks', 'Every <b>3, 6 and 10 kills</b> without falling earn a <b>horn call</b>: press <b>G</b> to sound it.');
  }

  onWave(n) {
    const S = this.state;
    this.hud.showBanner(`Wave ${n}`, n % 5 === 0 ? 'A champion leads them' : 'They come up the hill', n % 5 === 0, 2.8);
    this.audio.play('enemyHorn', 1);
    if (n > 1) { this.addXP(20 * (n - 1)); this.addGold(10 * (n - 1)); const P = this.player; P.ammo = Math.min(P.stats.maxAmmo, P.ammo + 6); this.hud.updateAmmo(); }
    if (n > S.bestWave) S.bestWave = n;
  }

  onBattleEnd(win) {
    const S = this.state, B = this.battle, P = this.player;
    this.slowmo = 2.2; this.slowmoScale = 0.3;
    const waves = B.mode === 'waves';
    this.audio.play(win ? 'victory' : 'defeat', 1);
    this.audio.setMode(win ? 'explore' : 'night');
    this.hud.showBanner(waves ? 'The Hill Has Fallen' : win ? 'Victory!' : 'Defeat', waves ? `You held for ${B.wave} waves` : win ? 'The field belongs to the Sun' : 'The Sunbanner falls back… but the war is not over', true, 5);
    // rewards
    let bonusXp = 0, bonusGold = 0, stars = 0;
    if (waves) { bonusXp = 40 * B.wave; bonusGold = 15 * B.wave; stars = B.wave >= 15 ? 3 : B.wave >= 10 ? 2 : B.wave >= 5 ? 1 : 0; }
    else if (win) {
      stars = 1 + (B.stats.kills >= 20 ? 1 : 0) + (B.stats.deaths <= 1 ? 1 : 0);
      bonusXp = Math.round((250 + 100 * this.battleIndex) * (1 + this.tier * 0.3));
      bonusGold = Math.round((120 + 40 * this.battleIndex) * (1 + this.tier * 0.25));
    } else { bonusXp = 60; bonusGold = 25; }
    B.result = { win, stars, bonusXp, bonusGold };
    const key = waves ? 'last' : B.def.id + (this.tier ? '_' + this.tier : '');
    S.stars[key] = Math.max(S.stars[key] || 0, stars);
    if (win) S.wins++;
    // campaign progress
    let ending = false;
    if (win && !waves && this.battleIndex === S.battle % BATTLES.length) {
      S.battle++;
      if (S.battle >= BATTLES.length) { S.battle = 0; S.tier++; S.lastStand = true; ending = true; }
    }
    if (win && !waves && this.battleIndex >= 1) S.lastStand = S.lastStand || this.battleIndex >= 2;
    B.result.ending = ending;
    if (win || waves) this.platform.happytime();
    // results after the moment sinks in
    this.resultsT = 5.5;
    this.pendingRewards = { xp: bonusXp, gold: bonusGold };
    this.save();
  }

  showResults() {
    const R = this.pendingRewards;
    if (R) { this.addXP(R.xp); this.addGold(R.gold); this.pendingRewards = null; }
    this.save();
    const S = this.state;
    const go = () => openResults(this, this.battle);
    if (this.battle.result.ending && !this._endingShown) { this._endingShown = true; S.endingSeen = true; openEnding(this, go); }
    else go();
    if (S.pendingPerks > 0) { /* boons are chosen from the results screen */ }
  }

  onPlayerDeath() {
    const S = this.state, B = this.battle, P = this.player;
    this.audio.play('death');
    S.deaths++;
    B?.onPlayerDeath();
    this.army.releaseAll();
    this.streak = 0; this.multi = 0;
    this.hud.setStreak(this.streak, this.ready);
    const k = P.lastAttacker;
    const lines = ['Even the bravest fall. Rise, and fight on.', 'Block just before the blow lands to PARRY.', 'Heavy blows break shields. Hold the attack button.', 'Lancers trample all before them: dodge aside!', 'Hold right click with the crossbow to aim: headshots kill.', 'Fight beside your brothers: alone you are surrounded.'];
    this.respawnT = 6;
    this.hud.showDeath({ killer: k && k.name ? k.name : null, line: lines[Math.floor(Math.random() * lines.length)], ad: this.platform.available });
  }

  respawn(inPlace) {
    const P = this.player, S = this.state, B = this.battle;
    if (!inPlace) {
      const r = B.respawnPoint();
      P.spawn(r.x, r.z, r.yaw);
      P.ammo = Math.max(P.ammo, Math.round(P.stats.maxAmmo * 0.75)); P.loaded = true;
    } else { P.dead = false; P.action = null; }
    P.hp = P.stats.maxHp; P.stamina = P.stats.maxSt;
    P.invuln = 2.5;
    S.potions = Math.max(S.potions, 2);
    this.pipeline.params.fade = inPlace ? 0.3 : 0.9;
    this.hud.hideDeath();
    this.hud.updateStats(); this.hud.updateAmmo();
    if (inPlace) { this.fx.magic(P.pos.x, P.pos.y + 1, P.pos.z, [1.4, 1.1, 0.5], 60); this.audio.play('relic', 0.6); }
    if (!this.hud.modal) this.platform.gameplayStart();
  }

  async reviveAd() {
    if (this.reviving) return;
    this.reviving = true;
    const r = await this.rewardedAd();
    this.reviving = false;
    if (r === 'ok' && this.player.dead && !this.battle.over) this.respawn(true);
    else if (r !== 'ok') this.hud.toast('The ad could not be shown right now.', 'warn');
  }

  // ------------------------------------------------------------------ horn calls
  tryHorn() {
    const P = this.player;
    if (!this.ready.length) {
      const warcry = this.state.perks.warcry || 0;
      const nxt = STREAKS.find((k) => Math.max(1, k.kills - warcry) > this.streak);
      this.hud.toast(nxt ? `${nxt.name} in ${Math.max(1, nxt.kills - warcry) - this.streak} more kills without falling` : 'Keep fighting to earn horn calls', '', 1.8);
      this.audio.play('denied');
      return;
    }
    if ((!this.battle.live && !this.tutorial?.active) || this.battle.over) return;
    P.startAction('horn');
    this.hornCall = this.ready.shift();
    this.hornAim = this.aimPoint();
    this.hud.setStreak(this.streak, this.ready);
  }

  blowHorn() {
    const P = this.player, id = this.hornCall, army = this.army;
    this.audio.play('warhorn', 1);
    this.fx.hornBlast(P.pos.x, P.pos.y + 1.5, P.pos.z);
    P.trauma = Math.max(P.trauma, 0.35);
    this.fovPunch = 6;
    if (id === 'rally') {
      const st = P.stats;
      P.hp = Math.min(st.maxHp, P.hp + st.maxHp * 0.5);
      this.rallyT = 12;
      for (const s of army.alive.sun) if (s.distTo(P.pos) < 26) { s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.5); s.buffT = 14; this.fx.magic(s.pos.x, s.pos.y + 1.2, s.pos.z, [1.4, 1.1, 0.5], 8); }
      for (const s of army.alive.red) if (s.distTo(P.pos) < 15 && !s.def.rider) { s.staggerFor(1.6); if (!s.isBoss) { const dx = s.pos.x - P.pos.x, dz = s.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; s.vel.x += dx / d * 6; s.vel.z += dz / d * 6; } }
      this.fx.shockwave(P.pos.x, P.pos.y + 0.2, P.pos.z, 15, [1.4, 1.1, 0.5]);
      this.hud.showBanner('Rally to the Sun!', 'Your brothers fight with renewed fury', false, 2.4);
      this.army.cheer = null;
      this.audio.play('crowd', 1);
    } else if (id === 'volley') {
      const t = this.hornAim, al = this.battle.site.ally;
      this.hud.showBanner('Archers — Loose!', 'The sky darkens with arrows', false, 2.4);
      for (let i = 0; i < 64; i++) {
        setTimeout(() => {
          if (!this.battle || this.battle.over) return;
          const from = new THREE.Vector3(al.x + rnd(-14, 14), this.terrain.getHeight(al.x, al.z) + 3, al.z + rnd(-14, 14));
          const a = rnd(0, PI * 2), r = Math.sqrt(Math.random()) * 10;
          const to = new THREE.Vector3(t.x + Math.cos(a) * r, t.y, t.z + Math.sin(a) * r);
          this.proj.shoot('volley', from, to, 'sun', 75 * (1 + this.tier * 0.2), P, { lob: true, speed: 62 });
        }, 700 + i * 28 + Math.random() * 300);
      }
      setTimeout(() => this.audio.play('arrow', 1), 700);
      setTimeout(() => this.audio.play('whistle', 0.8), 1600);
    } else if (id === 'treb') {
      const t = this.hornAim, al = this.battle.site.ally;
      this.hud.showBanner('Trebuchets — Loose!', 'Stand clear of the stones', true, 2.6);
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          if (!this.battle || this.battle.over) return;
          const from = new THREE.Vector3(al.x + rnd(-10, 10), this.terrain.getHeight(al.x, al.z) + 20, al.z + rnd(-10, 10));
          const to = new THREE.Vector3(t.x + rnd(-5, 5), t.y, t.z + rnd(-5, 5));
          const st = this.proj.stone(from, to, 3.2, { team: 'sun', dmg: 320 * (1 + this.tier * 0.2), r: 8 });
          st.from = P; st.byPlayer = true;
          this.audio.play('trebuchet', 0.8);
        }, 600 + i * 900);
      }
    }
    this.platform.happytime();
  }

  equipChanged() {
    const S = this.state;
    this.vm.setGear(S.sword, S.shield, S.armor, S.sword >= 4);
    this.vm.setWeapon(this.player.weapon);
    this.hud.updateStats();
  }

  // ------------------------------------------------------------------ save & settings
  // a new campaign keeps only the fact that the drill was done. It resets in
  // place rather than reloading the page: the SDK data module writes about a
  // second later, and a reload could cut that write off.
  restart() {
    this.state = Object.assign(defaultState(), { tutorialDone: true, hints: [...this.hud.shownHints] });
    this._endingShown = false;
    this.save();
    this.hud.closeModal(true); this.setPaused(false);
    this.equipChanged();
    this.startBattle(this.campaignDef());
  }
  save() {
    this.state.hints = [...this.hud.shownHints];
    try { this.platform.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch (e) { /* ignore */ }
  }
  saveSettings() { try { this.platform.setItem(SET_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignore */ } }
  applySettings() {
    const s = this.settings;
    this.audio.vol.master = s.master; this.audio.vol.music = s.music; this.audio.vol.sfx = s.sfx;
    this.audio.applyVolume();
    this.input.sens = s.sens; this.input.invertY = s.invertY;
    const hi = s.quality === 'high';
    this.day.sun.castShadow = true;
    const size = hi ? 2048 : 1024;
    if (this.day.sun.shadow.mapSize.x !== size) { this.day.sun.shadow.mapSize.set(size, size); this.day.sun.shadow.map?.dispose(); this.day.sun.shadow.map = null; }
    this.grass.setQuality?.(hi ? 1 : 0.5);
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.pipeline.setSize(w, h, 1, this.settings.pixel * (h > 1200 ? 1.3 : 1) * (dpr > 1.5 && w < 900 ? 0.8 : 1));
    this.camera.aspect = this.pipeline.aspect; this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = this.pipeline.aspect; this.vmCamera.updateProjectionMatrix();
  }

  setPaused(p) {
    this.paused = p;
    if (p) { this.platform.gameplayStop(); this.audio.suspend?.(); }
    else { this.platform.gameplayStart(); this.audio.resume?.(); }
  }
  async midgameAd() {
    if (!this.platform.available || !this.platform.canMidgame()) return;
    this.platform.gameplayStop();
    await this.platform.midgame();
  }
  async rewardedAd() { return this.platform.rewarded(); }

  // ------------------------------------------------------------------ loop
  start() {
    this.started = true;
    this.platform.gameplayStart();
    this.platform.onAdStart = () => { this.adPause = true; this.audio.setMuted(true); this.audio.suspend(); };
    this.platform.onAdEnd = () => { this.adPause = false; this.audio.setMuted(this.sdkMuted || false); this.audio.resume(); };
    this.platform.onMuteChange = (m) => { this.sdkMuted = m; this.audio.setMuted(m); };
    this.hud.updateStats();
    this.last = performance.now();
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    window.addEventListener('beforeunload', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); this.audio.suspend(); } else if (!this.paused && !this.adPause) this.audio.resume(); });
  }

  frame(now) {
    const realDt = Math.max(0, Math.min(0.05, (now - this.last) / 1000 || 0));
    this.last = now;
    if (this.debugHold) return;
    this.tick(realDt);
  }

  // deterministic stepping for automated checks
  debugStep(n, dt = 1 / 60) {
    this.debugHold = true;
    for (let i = 0; i < n; i++) this.tick(dt, i < n - 1);
  }

  tick(realDt, skipRender = false) {
    const inp = this.input;
    this.handleUIKeys();
    // the War Camp opened mid-battle (a retreat) freezes the field behind it
    const campFreeze = this.hud.modal?.kind === 'camp' && this.battle && !this.battle.over;
    if (this.paused || this.adPause || campFreeze) {
      if (!skipRender) this.pipeline.render(this.scene, this.camera, this.vmScene, this.vmCamera);
      inp.endFrame();
      return;
    }
    let ts = 1;
    if (this.hitstop > 0) { this.hitstop -= realDt; ts = 0.04; }
    else if (this.slowmo > 0) { this.slowmo -= realDt; ts = this.slowmoScale; }
    const dt = realDt * ts;
    this.time += dt;
    U.uTime.value += dt;
    const P = this.player, B = this.battle;
    // pipeline fades
    const pp = this.pipeline.params;
    pp.fade = Math.max(0, pp.fade - realDt * 0.6);
    pp.damage = Math.max(0, pp.damage - realDt * 1.5);
    pp.heal = Math.max(0, pp.heal - realDt * 1.2);
    if (P.dead) pp.saturation = Math.max(0.2, pp.saturation - realDt * 0.5); else pp.saturation = Math.min(1.18, pp.saturation + realDt);
    const lowHp = P.hp / P.stats.maxHp;
    if (lowHp < 0.3 && !P.dead) pp.damage = Math.max(pp.damage, 0.25 + Math.sin(this.time * 6) * 0.1);
    if (lowHp < 0.4 && !P.dead && P.hp > 0) this.hud.hint('potion', this.input.touch ? 'Tap <b>♥</b> to drink a healing draught' : 'Press <b>F</b> to drink a healing draught');
    this.rallyT = Math.max(0, this.rallyT - dt);
    // rank, gold and medals earned mid-battle are kept even if the tab closes
    this.saveT = (this.saveT ?? 20) - realDt;
    if (this.saveT <= 0) { this.saveT = 20; this.save(); }
    this.dmgTakenMul = this.rallyT > 0 ? 0.7 : 1;
    this.fovPunch *= Math.exp(-realDt * 4);

    const modal = !!this.hud.modal;
    inp.enabled = !modal;
    P.update(dt);
    this.tutorial.update(dt);
    if (!P.dead) this.blockers(P.pos, P.radius);
    // the hosts, their missiles and the battle itself
    this.army.update(dt, this.camera.position);
    this.proj.update(dt);
    if (B) B.update(dt);
    // death & redeploy
    if (P.dead && B && !B.over) {
      this.respawnT -= realDt;
      this.hud.updateDeath(Math.max(0, this.respawnT));
      if (this.respawnT <= 0 || (this.respawnT < 4 && (inp.pressed.has('Space') || inp.pressed.has('Enter') || inp.pressed.has('Mouse0')))) this.respawn(false);
      else if (inp.pressed.has('KeyE') && this.platform.available) this.reviveAd();
    }
    if (B && B.over && this.resultsT !== undefined) {
      this.resultsT -= realDt;
      if (this.resultsT <= 0) { this.resultsT = undefined; if (P.dead) { P.dead = false; this.hud.hideDeath(); } this.showResults(); }
    }
    // in combat?
    this.combatScanT = (this.combatScanT || 0) - dt;
    if (this.combatScanT <= 0) {
      this.combatScanT = 0.25;
      let combat = false, din = 0;
      for (const s of this.army.alive.red) {
        const d = s.distTo(P.pos);
        if (d < 60) din++;
        if ((d < 14) || (s.target === P && d < 28)) combat = true;
      }
      for (const s of this.army.alive.sun) if (s.distTo(P.pos) < 50) din += 0.5;
      this.din = clamp(din / 24, 0, 1) * (B && B.live && !B.over ? 1 : 0.15);
      if (combat) this.combatT = 4;
    }
    this.combatT -= dt;
    this.inCombat = this.combatT > 0;
    // boss bar
    const boss = B && B.boss && !B.boss.dead && B.boss.distTo(P.pos) < 70 ? B.boss : null;
    this.hud.bossBar(boss);
    // world animation
    for (const a of this.windmills) a.obj.rotation[a.axis] += dt * a.speed * (1 + U.uWindStrength.value * 0.3);
    // sky, vegetation, fx
    this.day.update(dt, P.pos, this.pipeline);
    this.day.vmSun.position.applyQuaternion(this._qInv.copy(this.camera.quaternion).invert());
    this.veg.updateLOD(this.camera.position);
    this.grass.update(this.camera.position);
    P.updateCamera(this.camera, realDt);
    U.uPlayerPos.value.copy(P.pos);
    this.fx.setScale(this.pipeline.h, this.camera.fov);
    this.fx.update(dt, this.camera.position);
    const vs = P.vmState();
    this.vm.root.visible = !P.dead;
    this.vm.update(realDt * (ts < 1 ? Math.max(ts, 0.25) : 1), vs);
    this.hud.frame(realDt);
    // audio
    const A = this.audio;
    A.listener.x = P.pos.x; A.listener.z = P.pos.z; A.listener.yaw = P.yaw;
    this.envT = (this.envT || 0) - realDt;
    if (this.envT < 0) {
      this.envT = 0.25;
      let fire = 0;
      for (const f of this.arch.fires) { if (f.lit === false) continue; const d = Math.hypot(f.x - P.pos.x, f.z - P.pos.z); if (d < 12) fire = Math.max(fire, 1 - d / 12); }
      this.ambEnv = { wind: clamp((P.pos.y - 5) / 40, 0, 1), river: 0, fire, night: U.uNight.value, village: false, birds: !(B && B.live && !B.over), din: this.din || 0 };
      const bossOn = B && B.boss && !B.boss.dead && (B.bossPhase || B.boss.distTo(P.pos) < 50);
      if (!B || !B.over) A.setMode(bossOn ? 'boss' : this.inCombat ? 'combat' : B && B.live ? 'war' : 'march');
    }
    if (this.ambEnv) A.updateAmbience(realDt, this.ambEnv);
    this.vm.fill.intensity = 0.25 + 0.75 * (1 - U.uNight.value);
    if (!skipRender) this.pipeline.render(this.scene, this.camera, this.vmScene, this.vmCamera);
    this.frameN = (this.frameN || 0) + 1;
    inp.endFrame();
  }

  handleUIKeys() {
    const inp = this.input, hud = this.hud;
    const k = inp.pressed;
    if (k.has('Escape') || k.has('KeyP')) {
      if (hud.modal) { if (hud.modal.kind === 'pause') hud.closeModal(); }
      else if (this.started && !this.battle?.over) openPause(this);
    }
    if (hud.modal && inp.tBoard) inp.closeBoard();
    hud.scoreboard(!!(inp.keys.has('Tab') || inp.tBoard) && !hud.modal);
    if (hud.modal?.kind === 'perks' && this.perkKeys) for (let i = 0; i < 3; i++) if (k.has('Digit' + (i + 1))) this.perkKeys(i);
    if (hud.modal) { k.delete('Digit1'); k.delete('Digit2'); }
  }
}
