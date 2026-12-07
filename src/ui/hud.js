// DOM heads-up display, all in a chunky pixel style: vitals, compass, the war
// bar (tickets and banners), killfeed, medals, ammunition, horn calls, the
// capture meter, the redeploy screen and the scoreboard.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { rankName, STREAKS, MEDALS } from '../game/progression.js';
import { XBOWS } from '../game/progression.js';
import { SWORDS } from '../entities/models.js';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const _v = new THREE.Vector3();

export class HUD {
  constructor(game, root) {
    this.g = game; this.root = root;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    // quest waypoint: a bobbing yellow arrow above wherever the story wants you to go
    this.wp = h('div', 'wp', `<div class="wp-in"><svg viewBox="0 0 16 19" shape-rendering="crispEdges" aria-hidden="true">
      <path d="M5 1h6v7h4l-7 9.5L1 8h4z" fill="#ffd23a" stroke="#1a1014" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M6.2 2.2h1.6v6.9H4.4l3.6 4.7V15L3.2 9.1h3z" fill="#fff3a8"/>
      <path d="M9.8 2.2h1v6.9h1.9L8.4 14.8V13l3-3.9H9.8z" fill="#e09a1c"/></svg></div><div class="wp-d"></div>`);
    root.appendChild(this.wp);
    this.wpIn = this.wp.querySelector('.wp-in'); this.wpD = this.wp.querySelector('.wp-d');
    // compass
    this.compass = h('div', 'compass');
    this.cStrip = h('div', 'strip'); this.compass.appendChild(this.cStrip);
    this.compass.appendChild(h('div', 'center'));
    root.appendChild(this.compass);
    this.cards = [];
    for (const [l, a] of [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]]) {
      const e = h('div', 'card' + (l === 'N' ? ' n' : ''), l); if (l.length > 1) e.style.fontSize = 'calc(11px * var(--s))';
      this.cStrip.appendChild(e); this.cards.push([e, a]);
    }
    this.ticks = [];
    for (let a = 0; a < 360; a += 15) { if (a % 45 === 0) continue; const e = h('div', 'tick'); this.cStrip.appendChild(e); this.ticks.push([e, a]); }
    this.markers = new Map();
    // the war bar: tickets and banners
    this.warbar = h('div', 'warbar');
    this.warbar.innerHTML = `<div class="side sun"><span class="crest"></span><span class="tk">0</span><div class="tb"><i></i></div></div><div class="pts"></div><div class="side red"><div class="tb"><i></i></div><span class="tk">0</span><span class="crest"></span></div>`;
    root.appendChild(this.warbar);
    this.wbSun = this.warbar.querySelector('.sun .tk'); this.wbRed = this.warbar.querySelector('.red .tk');
    this.wbSunB = this.warbar.querySelector('.sun .tb i'); this.wbRedB = this.warbar.querySelector('.red .tb i');
    this.wbPts = this.warbar.querySelector('.pts');
    this.objective = h('div', 'objective', '<div class="bn title-font"></div><div class="ob"></div>');
    root.appendChild(this.objective);
    this.objBn = this.objective.querySelector('.bn'); this.objOb = this.objective.querySelector('.ob');
    // capture meter
    this.capture = h('div', 'capture', '<div class="ct"></div><div class="cb"><i></i></div>');
    root.appendChild(this.capture);
    this.capT = this.capture.querySelector('.ct'); this.capB = this.capture.querySelector('.cb i');
    // killfeed, medals, kill confirm
    this.feed = h('div', 'killfeed'); root.appendChild(this.feed);
    this.medals = h('div', 'medals'); root.appendChild(this.medals);
    this.confirm = h('div', 'kconfirm'); root.appendChild(this.confirm);
    this.count = h('div', 'countdown title-font'); root.appendChild(this.count);
    // weapons & ammunition
    this.arms = h('div', 'arms', `<div class="wpn sword"><span class="k">1</span><span class="ic">⚔</span><span class="nm"></span></div><div class="wpn xbow"><span class="k">2</span><span class="ic">➹</span><span class="nm"></span><span class="am"></span><span class="ld"></span></div>`);
    root.appendChild(this.arms);
    // horn calls
    this.horn = h('div', 'horn', `<div class="hk">G</div><div class="calls">${STREAKS.map((k) => `<div class="call" data-id="${k.id}"><span class="ic">${k.icon}</span><span class="n">${k.kills}</span></div>`).join('')}</div><div class="streak"></div>`);
    root.appendChild(this.horn);
    // directional damage
    this.dmgDirs = h('div', 'dmgdirs'); root.appendChild(this.dmgDirs);
    // redeploy
    this.death = h('div', 'deathcam', '<div class="dt title-font">You Have Fallen</div><div class="dk"></div><div class="dl"></div><div class="dc"></div><div class="da"></div>');
    root.appendChild(this.death);
    // scoreboard
    this.board = h('div', 'board px-frame'); root.appendChild(this.board);
    // on touch screens ☰ toggles the board; a tap on the board closes it
    this.board.addEventListener('touchstart', (e) => { e.preventDefault(); this.g.input.closeBoard?.(); }, { passive: false });
    // vitals
    this.vitals = h('div', 'vitals');
    this.vitals.innerHTML = `
      <div class="vit-row"><div class="lvl px-frame">1</div><div class="xpbar"><div class="fill"></div></div><div class="potions"></div></div>
      <div class="bar hp"><div class="lag"></div><div class="fill"></div><div class="txt"></div></div>
      <div class="bar st"><div class="fill"></div></div>`;
    root.appendChild(this.vitals);
    this.hpFill = this.vitals.querySelector('.hp .fill'); this.hpLag = this.vitals.querySelector('.hp .lag'); this.hpTxt = this.vitals.querySelector('.hp .txt');
    this.stBar = this.vitals.querySelector('.st'); this.stFill = this.vitals.querySelector('.st .fill');
    this.lvlEl = this.vitals.querySelector('.lvl'); this.xpFill = this.vitals.querySelector('.xpbar .fill');
    this.potEl = this.vitals.querySelector('.potions');
    this.purse = h('div', 'purse', '<div class="gold">0</div><div class="stones"></div><div class="day"></div>');
    root.appendChild(this.purse);
    // center
    this.crossEl = h('div', 'cross'); root.appendChild(this.crossEl);
    this.dirs = []; this.feedItems = []; this.confirmT = 0;
    this.hitmark = h('div', 'hitmark'); root.appendChild(this.hitmark);
    this.prompt = h('div', 'prompt'); root.appendChild(this.prompt);
    this.banner = h('div', 'banner'); root.appendChild(this.banner);
    this.toasts = h('div', 'toasts'); root.appendChild(this.toasts);
    this.floatLayer = h('div', ''); root.appendChild(this.floatLayer);
    this.floats = [];
    this.bubbles = [];
    this.boss = h('div', 'bossbar', '<div class="name title-font"></div><div class="bar"><div class="lag"></div><div class="fill"></div></div>');
    root.appendChild(this.boss);
    this.hintEl = h('div', 'hint px-frame'); root.appendChild(this.hintEl);
    this.clickPlay = h('div', 'clickplay', 'Click to take up your sword'); root.appendChild(this.clickPlay);
    this.fade = h('div', 'fadeblack'); root.appendChild(this.fade);
    this.modal = null;
    this.shownHints = new Set();
    this.hintQueue = [];
    this.hintT = 0;
    this.lastHp = 1;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const touch = this.g.input ? this.g.input.touch : ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    // phones and tablets read the HUD from further away: ~30% larger text there
    const s = touch ? clamp(Math.min(w / 1280, h / 760) * 1.3, 0.55, 1.6) : clamp(Math.min(w / 1280, h / 760), 0.42, 1.6);
    document.documentElement.style.setProperty('--s', s.toFixed(3));
    this.s = s;
    // touch controls: sized for the thumb, shrunk on short landscape phones
    const ts = clamp(Math.min(w / 860, h / 470) * 1.15, 0.7, 1.4);
    document.documentElement.style.setProperty('--ts', ts.toFixed(3));
  }

  // --------------------------------------------------------------- stats
  updateStats() {
    const g = this.g, P = g.player, S = g.state, st = P.stats;
    const hpF = clamp(P.hp / st.maxHp, 0, 1);
    this.hpFill.style.width = (hpF * 100).toFixed(1) + '%';
    this.hpLag.style.width = (hpF * 100).toFixed(1) + '%';
    this.hpTxt.textContent = `${Math.ceil(P.hp)} / ${Math.round(st.maxHp)}`;
    this.lvlEl.textContent = S.level;
    this.xpFill.style.width = (clamp(S.xp / g.xpFor(S.level), 0, 1) * 100).toFixed(1) + '%';
    let pots = '';
    for (let i = 0; i < Math.max(S.potions, S.maxPotions + (S.perks.alchemy || 0)); i++) pots += `<div class="flask${i < S.potions ? '' : ' empty'}"></div>`;
    this.potEl.innerHTML = pots + `<span class="key">${g.input.touch ? '' : '[F]'}</span>`;
    this.purse.querySelector('.gold').textContent = S.gold;
    this.purse.querySelector('.stones').textContent = rankName(S.level);
  }
  frame(dt) {
    const g = this.g, P = g.player, st = P.stats;
    this.stFill.style.width = (clamp(P.stamina / st.maxSt, 0, 1) * 100).toFixed(1) + '%';
    const hpF = clamp(P.hp / st.maxHp, 0, 1);
    if (Math.abs(hpF - this.lastHp) > 0.002) { this.lastHp = hpF; this.hpFill.style.width = (hpF * 100).toFixed(1) + '%'; this.hpLag.style.width = (hpF * 100).toFixed(1) + '%'; this.hpTxt.textContent = `${Math.ceil(P.hp)} / ${Math.round(st.maxHp)}`; }
    this.purse.querySelector('.day').textContent = g.battle ? g.battle.def.name : '';
    this.updateWar(dt);
    this.updateCompass();
    this.updateWaypoint(dt);
    this.updateFloats(dt);
    // hints
    this.hintT -= dt;
    if (this.hintT <= 0) {
      this.hintEl.classList.remove('on');
      if (this.hintQueue.length && this.hintT < -0.5 && !P.dead && !g.tutorial?.active) { const t = this.hintQueue.shift(); this.hintEl.innerHTML = t; this.hintEl.classList.add('on'); this.hintT = 6.5; }
    }
    this.clickPlay.style.display = (!g.input.locked && !g.input.freeMouse && !g.input.touch && !this.modal && !P.dead) ? 'block' : 'none';
    if (g.input.everLocked) this.clickPlay.textContent = 'Click to resume';
    // crosshair follows the weapon
    const cm = P.weapon === 'xbow' ? (P.aiming ? 'cross aim' : 'cross bow') : 'cross';
    if (this.crossEl.className !== cm) this.crossEl.className = cm;
    // damage arcs fade
    for (const d of this.dirs) { d.t -= dt; const a = Math.atan2(d.x - P.pos.x, d.z - P.pos.z); const rel = -(a - (P.yaw + Math.PI)); d.e.style.transform = `rotate(${rel}rad)`; d.e.style.opacity = clamp(d.t / 1.2, 0, 1).toFixed(2); if (d.t <= 0) d.e.remove(); }
    this.dirs = this.dirs.filter((d) => d.t > 0);
    // confirm and medal timers
    this.confirmT -= dt; if (this.confirmT <= 0 && this.confirm.classList.contains('on')) this.confirm.classList.remove('on');
    for (const f of this.feedItems) { f.t -= dt; if (f.t <= 0) { f.e.classList.add('out'); setTimeout(() => f.e.remove(), 500); } }
    this.feedItems = this.feedItems.filter((f) => f.t > 0);
    if (this.boardOn) { this.boardT -= dt; if (this.boardT <= 0) { this.boardT = 0.5; this.renderBoard(); } }
  }

  // --------------------------------------------------------------- war
  onBattleStart(B) {
    this.wbPts.innerHTML = B.points.map((p) => `<div class="pt" data-i="${p.idx}"><b>${p.id}</b></div>`).join('');
    this.ptEls = [...this.wbPts.querySelectorAll('.pt')];
    this.objBn.textContent = B.def.name;
    this.warbar.classList.toggle('single', B.mode !== 'conquest');
    this.feed.innerHTML = ''; this.feedItems = [];
    this.hideDeath();
    this.lastObj = '';
    this.horn.classList.remove('ready');
  }
  updateWar() {
    const g = this.g, B = g.battle, P = g.player;
    if (!B || !this.ptEls) return;
    const T = B.tickets, M = B.maxTickets;
    const sunT = T.sun === Infinity || T.sun > 5000 ? '∞' : Math.ceil(T.sun);
    if (this.wbSun.textContent !== String(sunT)) this.wbSun.textContent = sunT;
    this.wbSunB.style.width = (T.sun > 5000 ? 100 : clamp(T.sun / M.sun, 0, 1) * 100).toFixed(1) + '%';
    let redTxt;
    if (B.mode === 'conquest') { redTxt = Math.ceil(T.red); this.wbRedB.style.width = (clamp(T.red / M.red, 0, 1) * 100).toFixed(1) + '%'; }
    else if (B.mode === 'defend') { const tl = B.timeLeft(); redTxt = `${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`; this.wbRedB.style.width = (clamp(tl / B.def.duration, 0, 1) * 100).toFixed(1) + '%'; }
    else if (B.mode === 'waves') { redTxt = `W${B.wave}`; this.wbRedB.style.width = (B.waveSize ? clamp((B.waveLeft || 0) / B.waveSize, 0, 1) * 100 : 0).toFixed(1) + '%'; }
    else { redTxt = g.army.count('red'); this.wbRedB.style.width = (clamp(g.army.count('red') / Math.max(1, B.size.red + (B.def.wallArchers || 0)), 0, 1) * 100).toFixed(1) + '%'; }
    if (this.wbRed.textContent !== String(redTxt)) this.wbRed.textContent = redTxt;
    for (const p of B.points) {
      const el = this.ptEls[p.idx]; if (!el) continue;
      const k = Math.abs(p.prog), col = p.prog >= 0 ? '74,140,255' : '255,70,50';
      el.style.background = `linear-gradient(0deg, rgba(${col},0.9) ${(k * 100).toFixed(0)}%, rgba(30,20,22,0.85) ${(k * 100).toFixed(0)}%)`;
      el.className = 'pt' + (p.locked ? ' locked' : '') + (p.contested ? ' contested' : '') + (p.playerIn ? ' here' : '') + (B.mode === 'rush' && p.idx === B.active ? ' active' : '');
    }
    // objective line
    let ob = '';
    if (!B.live) ob = 'Form up. The horns will sound the charge.';
    else if (B.over) ob = B.result ? (B.result.win ? 'Victory!' : 'Defeat') : '';
    else if (B.bossPhase && B.boss) ob = `Slay ${B.boss.name}`;
    else if (B.mode === 'rush') { const a = B.points[Math.min(B.active, B.points.length - 1)]; ob = B.barrage || B.sapT !== undefined ? 'Hold the road while the gate is breached!' : (a.locked && B.boss && !B.boss.dead ? `Slay ${B.boss.name} to take ${a.id}` : `Capture ${a.id} · ${a.name}`); }
    else if (B.mode === 'conquest') ob = 'Hold the banners: bleed the Red Host dry';
    else if (B.mode === 'defend') ob = 'Defend the banners until dawn';
    else ob = `Hold the hill · Wave ${B.wave}${B.waveLeft ? ` · ${B.waveLeft} foes left` : ''}`;
    if (ob !== this.lastObj) { this.lastObj = ob; this.objOb.textContent = ob; this.objective.classList.remove('flash'); void this.objective.offsetWidth; this.objective.classList.add('flash'); }
    // capture meter
    const pin = B.points.find((p) => p.playerIn);
    if (pin && !P.dead && B.live && !B.over) {
      const st = pin.locked ? 'Secured' : pin.contested ? 'Contested!' : pin.prog >= 1 ? 'Held' : pin.prog > 0 || pin.count.red === 0 ? 'Capturing' : 'Neutralising';
      const txt = `${st} · <b>${pin.id}</b> ${pin.name}`;
      if (this.capT._h !== txt) { this.capT.innerHTML = txt; this.capT._h = txt; }
      this.capB.style.width = (Math.abs(pin.prog) * 100).toFixed(1) + '%';
      this.capB.style.background = pin.prog >= 0 ? 'linear-gradient(180deg,#9ac8ff,#3a70d8)' : 'linear-gradient(180deg,#ff9a8a,#c02a20)';
      this.capture.classList.add('on');
      this.capture.classList.toggle('contested', pin.contested);
    } else this.capture.classList.remove('on');
  }

  killfeed(html) {
    const e = h('div', 'kf', html);
    this.feed.appendChild(e);
    this.feedItems.push({ e, t: 6 });
    while (this.feed.children.length > 6) { this.feed.firstChild.remove(); this.feedItems.shift(); }
  }
  killConfirm(name, xp, gold, head) {
    this.confirm.innerHTML = `<span class="kx">${head ? '☠' : '✕'}</span> ${name} <span class="xp">+${xp} XP</span> <span class="gd">+${gold}</span>`;
    this.confirm.classList.remove('on'); void this.confirm.offsetWidth; this.confirm.classList.add('on');
    this.confirmT = 1.8;
  }
  medal(name, xp) {
    const e = h('div', 'medal', `<span class="mi">✪</span><span class="mn title-font">${name}</span><span class="mx">+${xp}</span>`);
    this.medals.appendChild(e);
    while (this.medals.children.length > 4) this.medals.firstChild.remove();
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 500); }, 2400);
  }
  countdown(n) {
    let i = n;
    // the captain has had his say: clear the field for the count
    for (const b of this.bubbles) { b.e.remove(); b.t = 99; }
    const show = () => {
      this.count.textContent = i > 0 ? i : 'Charge!';
      this.count.classList.toggle('num', i > 0);
      this.count.classList.remove('on'); void this.count.offsetWidth; this.count.classList.add('on');
      if (i > 0) { this.g.audio.play('drum', 1); i--; setTimeout(show, 1000); } else setTimeout(() => this.count.classList.remove('on'), 900);
    };
    show();
  }
  levelUp(level, rank) {
    this.showBanner(`Rank Up · ${level}`, rank, true, 3);
    this.toast(`New boon available: choose it after the battle`, 'magic', 3.5);
  }
  updateAmmo() {
    const P = this.g.player, S = this.g.state;
    if (!P) return;
    const sw = this.arms.querySelector('.sword'), xb = this.arms.querySelector('.xbow');
    sw.classList.toggle('on', P.weapon === 'sword'); xb.classList.toggle('on', P.weapon === 'xbow');
    sw.querySelector('.nm').textContent = SWORDS[S.sword].name;
    xb.querySelector('.nm').textContent = XBOWS[S.xbow || 0].name;
    xb.querySelector('.am').textContent = `${P.ammo + (P.loaded ? 1 : 0)}`;
    xb.querySelector('.ld').className = 'ld' + (P.loaded ? ' on' : '');
    xb.classList.toggle('empty', P.ammo <= 0 && !P.loaded);
  }
  setStreak(streak, ready) {
    const warcry = this.g.state.perks.warcry || 0;
    for (const el of this.horn.querySelectorAll('.call')) {
      const k = STREAKS.find((x) => x.id === el.dataset.id), need = Math.max(1, k.kills - warcry);
      el.querySelector('.n').textContent = need;
      el.classList.toggle('got', streak >= need);
      el.classList.toggle('ready', ready.includes(k.id));
    }
    this.horn.querySelector('.streak').textContent = streak ? `Streak ${streak}` : '';
    this.horn.classList.toggle('ready', ready.length > 0);
    this.horn.querySelector('.hk').textContent = this.g.input.touch ? '♫' : 'G';
  }
  streakReady(k) {
    this.medal(`${k.name} ready`, 0);
    this.toast(`${k.icon} ${k.name} ready: ${this.g.input.touch ? 'tap ♫' : 'press <b>G</b>'}${k.id === 'rally' ? '' : ' and look where it should fall'}`, 'gold', 3.5);
  }
  damageDir(from) {
    const e = h('div', 'dd'); this.dmgDirs.appendChild(e);
    this.dirs.push({ e, x: from.x, z: from.z, t: 1.2 });
    if (this.dirs.length > 6) { const d = this.dirs.shift(); d.e.remove(); }
  }
  arrowHit(a) { this.damageDir(a); }
  showDeath(info) {
    this.death.querySelector('.dk').innerHTML = info.killer ? `Slain by <b>${info.killer}</b>` : '';
    this.death.querySelector('.dl').textContent = info.line || '';
    this.death.querySelector('.da').innerHTML = info.ad ? `<button class="btn ad">Rise where you fell <span class="r">${this.g.input.touch ? 'tap' : '[E]'}</span></button>` : '';
    const b = this.death.querySelector('.da .btn');
    if (b) b.onclick = (e) => { e.stopPropagation(); this.g.reviveAd(); };
    this.death.onclick = () => { if (this.g.respawnT < 4) this.g.respawnT = 0; };
    this.death.classList.add('on');
  }
  updateDeath(t) {
    const txt = t > 0 ? `Redeploying in ${Math.ceil(t)}${t < 4 ? (this.g.input.touch ? ' · tap to deploy now' : ' · [Space] deploy now') : ''}` : '';
    const c = this.death.querySelector('.dc');
    if (c.textContent !== txt) c.textContent = txt;
  }
  hideDeath() { this.death.classList.remove('on'); }
  scoreboard(on) {
    if (on === this.boardOn) return;
    this.boardOn = on; this.boardT = 0;
    this.board.classList.toggle('on', on);
  }
  renderBoard() {
    const g = this.g, B = g.battle, S = g.state;
    if (!B) return;
    const st = B.stats;
    const row = (a, b) => `<div class="r"><span>${a}</span><b>${b}</b></div>`;
    this.board.innerHTML = `<h3 class="title-font">${B.def.name}</h3><div class="sb">${rankName(S.level)} · Level ${S.level}</div>
      <div class="rows">${row('Kills', st.kills)}${row('Headshots', st.headshots)}${row('Best streak', st.bestStreak)}${row('Banners taken', st.captures)}${row('Deaths', st.deaths)}${row('Damage dealt', Math.round(st.damage))}${row('Gold earned', st.gold)}${row('XP earned', st.xp)}</div>
      <div class="sb">Sunbanner ${g.army.count('sun')} on the field · Red Host ${g.army.count('red')}</div>${g.input.touch ? '<div class="sb tclose">Tap to close</div>' : ''}`;
  }

  flashStamina() { this.stBar.classList.remove('flash'); void this.stBar.offsetWidth; this.stBar.classList.add('flash'); }

  // --------------------------------------------------------------- compass
  updateCompass() {
    const g = this.g, P = g.player;
    const W = this.compass.clientWidth, fovDeg = 170;
    const heading = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360; // 0 = north (-z)
    const place = (el, ang) => {
      let d = ((ang - heading + 540) % 360) - 180;
      if (Math.abs(d) > fovDeg / 2) { el.style.display = 'none'; return false; }
      el.style.display = ''; el.style.left = (W / 2 + d / (fovDeg / 2) * (W / 2)) + 'px';
      el.style.opacity = (1 - Math.pow(Math.abs(d) / (fovDeg / 2), 3)).toFixed(2);
      return true;
    };
    for (const [e, a] of this.cards) place(e, a);
    for (const [e, a] of this.ticks) place(e, a);
    // markers
    const want = g.compassMarkers();
    const seen = new Set();
    for (const m of want) {
      let el = this.markers.get(m.id);
      if (!el) { el = h('div', 'mk ' + (m.cls || '')); this.cStrip.appendChild(el); this.markers.set(m.id, el); }
      seen.add(m.id);
      const dx = m.x - P.pos.x, dz = m.z - P.pos.z, dist = Math.hypot(dx, dz);
      const ang = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
      const html = m.icon + (m.cls === 'quest' || m.showDist ? `<small>${Math.round(dist)}m</small>` : '');
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
      place(el, ang);
    }
    for (const [id, el] of this.markers) if (!seen.has(id)) { el.remove(); this.markers.delete(id); }
  }

  // --------------------------------------------------------------- messages
  toast(text, cls = '', dur = 3.2) {
    const e = h('div', 'toast px-frame ' + cls, text);
    this.toasts.appendChild(e);
    while (this.toasts.children.length > 5) this.toasts.firstChild.remove();
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 450); }, dur * 1000);
    if (cls === 'gold' || cls === 'good' || cls === 'magic') this.g.audio.play('toast', 0.6);
  }
  showBanner(big, sub, epic = false, dur = 4) {
    this.banner.className = 'banner' + (epic ? ' epic' : '');
    this.banner.innerHTML = `<div class="big title-font">${big}</div><span class="orn"></span><div class="sub">${sub || ''}</div>`;
    void this.banner.offsetWidth;
    this.banner.classList.add('on');
    clearTimeout(this.bannerTO);
    this.bannerTO = setTimeout(() => this.banner.classList.remove('on'), dur * 1000);
  }
  hint(id, html, force = false) {
    if (!force && this.shownHints.has(id)) return;
    this.shownHints.add(id);
    this.g.state.hints = [...this.shownHints];
    if (this.hintQueue.length < 4) this.hintQueue.push(html);
  }
  setPrompt(key, text) {
    if (!text) { this.prompt.classList.remove('on'); return; }
    const k = this.g.input.touch && key === 'E' ? 'E' : key;
    const html = `<span class="k">${k}</span>${text}`;
    if (this.prompt._h !== html) { this.prompt.innerHTML = html; this.prompt._h = html; }
    this.prompt.classList.add('on');
  }
  hitMarker(crit) {
    this.hitmark.className = 'hitmark' + (crit ? ' crit' : '');
    void this.hitmark.offsetWidth;
    this.hitmark.classList.add('on');
  }

  floatText(text, x, y, z, cls = 'dmg') {
    const e = h('div', 'float ' + cls, text);
    this.floatLayer.appendChild(e);
    this.floats.push({ e, x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, t: 0, life: cls === 'parry' ? 1.2 : 0.95, vy: 1.4 });
    if (this.floats.length > 30) { const f = this.floats.shift(); f.e.remove(); }
  }
  bubble(actor, text) {
    for (const b of this.bubbles) if (b.a === actor) { b.e.remove(); b.t = 99; }
    const e = h('div', 'bubble', `<span class="who">${actor.name}</span>${text}`);
    this.floatLayer.appendChild(e);
    this.bubbles.push({ e, a: actor, t: 0, life: 3.8 + text.length * 0.03 });
  }
  updateWaypoint(dt) {
    const g = this.g, P = g.player, t = g.questTarget();
    const hide = !t || P.dead || this.modal || !g.started || g.tutorial?.active;
    this.wpA = clamp((this.wpA || 0) + (hide ? -dt : dt) * 3, 0, 1);
    if (this.wpA <= 0) { if (this.wp.style.display !== 'none') this.wp.style.display = 'none'; return; }
    if (hide && !this.wpLast) return;
    const tgt = hide ? this.wpLast : t;
    this.wpLast = tgt;
    // height: over an NPC's head, or hovering above a spot on the map
    const y = tgt.y !== undefined ? tgt.y + (tgt.isVector3 ? 2.75 : 1.4) : g.terrain.getHeight(tgt.x, tgt.z) + 3.4;
    const dist = Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z);
    const cam = g.camera, W = window.innerWidth, H = window.innerHeight;
    cam.updateMatrixWorld();
    _v.set(tgt.x, y, tgt.z).applyMatrix4(cam.matrixWorldInverse);
    const behind = _v.z > -0.1;
    _v.set(tgt.x, y, tgt.z).project(cam);
    let sx = (_v.x * 0.5 + 0.5) * W, sy = (-_v.y * 0.5 + 0.5) * H;
    const m = Math.max(46, 70 * (this.s || 1));
    const onScreen = !behind && sx > m && sx < W - m && sy > m && sy < H - m;
    let rot = 0, scale = clamp(1.3 - dist / 220, 0.95, 1.25), alpha = this.wpA * clamp((dist - 2.5) / 2.5, 0, 1);
    if (!onScreen) {
      // pin to the screen edge and point the way to turn
      let dx, dy;
      if (behind) { _v.set(tgt.x, y, tgt.z).applyMatrix4(cam.matrixWorldInverse); dx = Math.sign(_v.x) || 1; dy = 0; }
      else { dx = sx - W / 2; dy = sy - H / 2; }
      const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), (H / 2 - m) / Math.max(1e-3, Math.abs(dy)));
      sx = W / 2 + dx * k; sy = H / 2 + dy * k;
      rot = Math.atan2(-dx, dy) * 180 / Math.PI;
      scale = 0.85; alpha = this.wpA;
    }
    if (this.wp.style.display !== 'block') this.wp.style.display = 'block';
    this.wp.classList.toggle('edge', !onScreen);
    this.wp.style.opacity = alpha.toFixed(2);
    this.wp.style.transform = `translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
    this.wpIn.style.transform = `rotate(${rot.toFixed(0)}deg)`;
    const dtext = onScreen && dist > 12 ? Math.round(dist) + 'm' : '';
    if (this.wpD.textContent !== dtext) this.wpD.textContent = dtext;
  }

  updateFloats(dt) {
    const cam = this.g.camera, W = window.innerWidth, H = window.innerHeight;
    this.floats = this.floats.filter((f) => {
      f.t += dt; f.y += f.vy * dt; f.vy *= Math.exp(-dt * 2.5);
      if (f.t > f.life) { f.e.remove(); return false; }
      _v.set(f.x, f.y, f.z).project(cam);
      if (_v.z > 1) { f.e.style.display = 'none'; return true; }
      f.e.style.display = '';
      const sx = (_v.x * 0.5 + 0.5) * W, sy = (-_v.y * 0.5 + 0.5) * H;
      const pop = f.t < 0.1 ? 1 + (0.1 - f.t) * 6 : 1;
      f.e.style.transform = `translate(-50%, -50%) translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) scale(${pop.toFixed(2)})`;
      f.e.style.opacity = f.t > f.life - 0.3 ? ((f.life - f.t) / 0.3).toFixed(2) : '1';
      return true;
    });
    this.bubbles = this.bubbles.filter((b) => {
      b.t += dt;
      if (b.t > b.life) { b.e.remove(); return false; }
      const p = b.a.pos;
      _v.set(p.x, p.y + 2.3 * (b.a.o?.scale || 1), p.z).project(cam);
      const dist = Math.hypot(p.x - this.g.player.pos.x, p.z - this.g.player.pos.z);
      if (_v.z > 1 || dist > 14) { b.e.style.display = 'none'; return true; }
      b.e.style.display = '';
      const sx = (_v.x * 0.5 + 0.5) * W, sy = (-_v.y * 0.5 + 0.5) * H;
      b.e.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px)`;
      b.e.style.opacity = b.t > b.life - 0.4 ? ((b.life - b.t) / 0.4).toFixed(2) : '1';
      return true;
    });
  }

  bossBar(enemy) {
    if (!enemy) { this.boss.classList.remove('on'); this.bossEnemy = null; return; }
    if (this.bossEnemy !== enemy) { this.boss.querySelector('.name').textContent = enemy.name; this.bossEnemy = enemy; }
    this.boss.classList.add('on');
    const f = clamp(enemy.hp / enemy.maxHp, 0, 1) * 100;
    this.boss.querySelector('.fill').style.width = f.toFixed(1) + '%';
    this.boss.querySelector('.lag').style.width = f.toFixed(1) + '%';
  }

  // --------------------------------------------------------------- modals
  openModal(el, opts = {}) {
    this.closeModal(true);
    const bg = h('div', 'modal-bg');
    if (opts.clear) bg.style.background = 'transparent';
    bg.appendChild(el);
    this.root.appendChild(bg);
    this.modal = { bg, onClose: opts.onClose, kind: opts.kind };
    this.root.classList.add('modal-open');
    this.g.input.uiOpen = true;
    this.g.input.exitLock();
    this.g.audio.play('uiOpen');
    this.g.platform.gameplayStop();
    return bg;
  }
  closeModal(silent = false) {
    if (!this.modal) return;
    const m = this.modal; this.modal = null;
    m.bg.remove();
    this.root.classList.remove('modal-open');
    this.g.input.uiOpen = false;
    m.onClose?.();
    if (!this.modal && !this.g.player.dead && !this.g.paused) this.g.platform.gameplayStart();
    if (!silent && !this.g.input.touch) this.g.input.requestLock();
  }

  // Dialog with typewriter text and options: lines = [{who, text, opts:[{label, fn, next}]}]
  dialog(lines, done) {
    const g = this.g;
    let i = 0;
    const box = h('div', 'panel dialog px-frame');
    const finish = () => { clearInterval(this.typeIv); this.dialogNext = null; this.closeModal(true); done?.(); };
    const show = () => {
      const L = lines[i];
      box.innerHTML = `<div class="who title-font"></div><div class="txt"></div><div class="opts"></div>${L.opts ? '' : '<div class="cont">click / E to continue ▸</div>'}`;
      box.querySelector('.who').textContent = L.who;
      const txt = box.querySelector('.txt');
      let n = 0; const full = L.text;
      clearInterval(this.typeIv);
      this.typeIv = setInterval(() => { n += 2; txt.textContent = full.slice(0, n); if (n >= full.length) clearInterval(this.typeIv); }, 16);
      box._skip = () => { if (n < full.length) { n = full.length; txt.textContent = full; clearInterval(this.typeIv); return true; } return false; };
      const opts = box.querySelector('.opts');
      (L.opts || []).forEach((o, k) => {
        const b = h('button', 'btn' + (o.ad ? ' ad' : ''), `${k + 1}. ${o.label}${o.right ? `<span class="r">${o.right}</span>` : ''}`);
        if (o.disabled) b.disabled = true;
        b.onclick = (e) => {
          e.stopPropagation(); g.audio.play('ui');
          if (o.next) { i++; if (i < lines.length) { o.fn?.(); show(); return; } }
          finish(); o.fn?.();
          if (!this.modal && !g.input.touch) g.input.requestLock();
        };
        opts.appendChild(b);
      });
      box._opts = L.opts;
    };
    const next = () => {
      if (box._skip && box._skip()) return;
      if (box._opts) return;
      i++;
      if (i >= lines.length) { finish(); if (!this.modal && !g.input.touch) g.input.requestLock(); return; }
      show();
    };
    box.onclick = () => next();
    this.dialogNext = (k) => {
      if (k !== undefined && box._opts && box._opts[k] && !box._opts[k].disabled) { box.querySelectorAll('.opts .btn')[k]?.click(); return; }
      next();
    };
    this.openModal(box, { clear: true, kind: 'dialog' });
    show();
  }
}
