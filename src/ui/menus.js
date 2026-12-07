// Menus that only appear between fights: pause & settings, the after-battle
// results, the War Camp (armoury, boons, campaign map) and the ending.
import { SWORDS, SHIELDS, ARMORS } from '../entities/models.js';
import { PERKS, XBOWS, MEDALS, rankName, xpFor } from '../game/progression.js';
import { BATTLES, LAST_STAND } from '../game/battle.js';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const starStr = (n, max = 3) => '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));

// ------------------------------------------------------------------ boons
export function openPerks(g, after) {
  const S = g.state;
  if (S.pendingPerks <= 0) { after?.(); return; }
  const avail = PERKS.filter((p) => (S.perks[p.id] || 0) < p.max);
  if (!avail.length) { S.pendingPerks = 0; after?.(); return; }
  const pick = [];
  while (pick.length < 3 && avail.length) pick.push(avail.splice(Math.floor(Math.random() * avail.length), 1)[0]);
  const wrap = h('div', 'panel perks');
  wrap.innerHTML = `<h2 class="title-font">${rankName(S.level)}</h2><div class="sub">Level ${S.level} · Choose a boon${S.pendingPerks > 1 ? ` · ${S.pendingPerks} to choose` : ''}</div><div class="cards"></div>`;
  const cards = wrap.querySelector('.cards');
  pick.forEach((p, k) => {
    const c = h('div', 'perk px-frame', `<div class="ic">${p.icon}</div><div class="nm title-font">${p.name}</div><div class="ds">${p.desc}</div><div class="rank">Rank ${(S.perks[p.id] || 0) + 1} / ${p.max}${g.input.touch ? '' : ` · [${k + 1}]`}</div>`);
    c.onclick = () => choose(p);
    cards.appendChild(c);
  });
  const choose = (p) => {
    S.perks[p.id] = (S.perks[p.id] || 0) + 1;
    S.pendingPerks--;
    g.audio.play('levelup');
    if (p.id === 'vigor') g.player.hp += 25;
    if (p.id === 'quiver') g.player.ammo += 6;
    g.hud.toast(`${p.name}: rank ${S.perks[p.id]}`, 'magic');
    g.hud.updateStats(); g.save();
    g.hud.closeModal(true);
    if (S.pendingPerks > 0) setTimeout(() => openPerks(g, after), 200);
    else after?.();
  };
  g.perkKeys = (k) => { if (pick[k]) choose(pick[k]); };
  g.hud.openModal(wrap, { kind: 'perks', onClose: () => { g.perkKeys = null; } });
}

// ------------------------------------------------------------------ pause
export function openPause(g) {
  const panel = h('div', 'panel pause px-frame');
  const set = g.settings;
  const render = (tab = 'main') => {
    if (tab === 'main') {
      panel.innerHTML = `<h2 class="title-font">Paused</h2><div style="text-align:center;opacity:.8;margin-bottom:6px">${g.battle ? g.battle.def.name : ''}</div>
        <button class="btn" data-a="resume" style="text-align:center">Return to the Fight</button>
        <button class="btn" data-a="settings">Settings</button>
        <button class="btn" data-a="controls">Controls</button>
        <button class="btn" data-a="camp">Retreat to the War Camp (forfeit this battle)</button>
        ${g.tutorial?.active ? '' : `<button class="btn" data-a="drill">Training drill${g.battle?.live ? ' (forfeit this battle)' : ': practise the basics'}</button>`}
        <button class="btn" data-a="restart" style="opacity:.8">Begin a new campaign…</button>`;
    } else if (tab === 'settings') {
      const sl = (k, label, min, max, stepv) => `<div class="set"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${stepv}" value="${set[k]}" data-k="${k}"></div>`;
      panel.innerHTML = `<h2 class="title-font">Settings</h2>
        ${sl('master', 'Master volume', 0, 1, 0.05)}${sl('music', 'Music', 0, 1, 0.05)}${sl('sfx', 'Effects', 0, 1, 0.05)}${sl('sens', 'Mouse sensitivity', 0.2, 3, 0.05)}
        <div class="set"><span>Pixel size</span><span class="tabs">${[2, 3, 4].map((p) => `<button class="btn${set.pixel === p ? ' sel' : ''}" data-px="${p}" style="width:auto;margin:0;padding:4px 10px">${p === 2 ? 'Fine' : p === 3 ? 'Classic' : 'Chunky'}</button>`).join('')}</span></div>
        <div class="set"><span>Shadows & grass</span><span class="tabs">${['low', 'high'].map((q) => `<button class="btn${set.quality === q ? ' sel' : ''}" data-q="${q}" style="width:auto;margin:0;padding:4px 10px">${q === 'low' ? 'Fast' : 'Beautiful'}</button>`).join('')}</span></div>
        <div class="set"><span>Invert mouse Y</span><button class="btn${set.invertY ? ' sel' : ''}" data-inv="1" style="width:auto;margin:0;padding:4px 10px">${set.invertY ? 'On' : 'Off'}</button></div>
        <button class="btn" data-a="main" style="text-align:center">Back</button>`;
      panel.querySelectorAll('input[type=range]').forEach((r) => r.oninput = () => { set[r.dataset.k] = +r.value; g.applySettings(); });
      panel.querySelectorAll('[data-px]').forEach((b) => b.onclick = () => { set.pixel = +b.dataset.px; g.applySettings(); render('settings'); });
      panel.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { set.quality = b.dataset.q; g.applySettings(); render('settings'); });
      panel.querySelector('[data-inv]').onclick = () => { set.invertY = !set.invertY; g.applySettings(); render('settings'); };
    } else if (tab === 'controls') {
      panel.innerHTML = `<h2 class="title-font">Controls</h2><div class="controls">
        <b>WASD</b> move<br><b>Mouse</b> look<br><b>Shift</b> sprint<br><b>Space</b> jump<br><b>C / Q</b> dodge roll<br><b>F</b> healing draught<br><b>G</b> sound a horn call<br><b>Tab</b> battle scores<br>
        <b>1</b> sword & shield<br><b>Left click</b> strike (chain 3)<br><b>Hold left</b> heavy blow<br><b>Right click</b> block · on time to PARRY<br><b>Left while blocking</b> shield bash<br>
        <b>2 / V / wheel</b> crossbow<br><b>Right click</b> aim<br><b>Left click</b> loose a bolt<br><b>R</b> span (reload)<br><b>P / Esc</b> pause</div>
        <button class="btn" data-a="main" style="text-align:center">Back</button>`;
    } else if (tab === 'restart') {
      panel.innerHTML = `<h2 class="title-font">New Campaign?</h2><div style="text-align:center;margin-bottom:10px">Your rank, gold, arms and boons will all be lost.</div>
        <button class="btn" data-a="doRestart" style="text-align:center;color:#ff8a7a">Yes, begin anew</button><button class="btn" data-a="main" style="text-align:center">No, go back</button>`;
    }
    panel.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
      const a = b.dataset.a;
      g.audio.play('ui');
      if (a === 'resume') g.hud.closeModal();
      else if (a === 'doRestart') g.restart();
      else if (a === 'camp') { g.hud.closeModal(true); g.setPaused(false); openCamp(g); }
      else if (a === 'drill') { g.hud.closeModal(true); g.setPaused(false); g.startTutorial(); }
      else render(a);
    });
  };
  render();
  g.setPaused(true);
  g.hud.openModal(panel, { kind: 'pause', onClose: () => { g.setPaused(false); g.saveSettings(); } });
}

// ------------------------------------------------------------------ results
export function openResults(g, B) {
  const S = g.state, R = B.result || { win: false, stars: 0, bonusXp: 0, bonusGold: 0 };
  if (S.pendingPerks > 0) { openPerks(g, () => openResults(g, B)); return; }
  const st = B.stats, waves = B.mode === 'waves';
  const panel = h('div', 'panel results px-frame');
  const medalCount = {};
  for (const m of st.medals) medalCount[m] = (medalCount[m] || 0) + 1;
  const nextDef = BATTLES[S.battle % BATTLES.length];
  const title = waves ? 'The Last Stand' : R.win ? 'Victory' : 'Defeat';
  const sub = waves ? `You held Windmill Hill for ${B.wave} waves · best ${S.bestWave}` : R.win ? `${B.def.name} is won` : `${B.def.name}: the Sunbanner falls back`;
  const cell = (v, l) => `<div class="cell"><b>${v}</b><span>${l}</span></div>`;
  const xpF = Math.min(1, S.xp / xpFor(S.level));
  panel.innerHTML = `<h2 class="title-font ${R.win || waves ? '' : 'lose'}">${title}</h2><div class="sub">${sub}</div>
    <div class="stars">${[0, 1, 2].map((i) => `<span class="${i < R.stars ? 'on' : ''}">★</span>`).join('')}</div>
    ${waves ? '' : `<div class="sub" style="font-size:.85em">★ Victory · ★ 20 kills · ★ fall no more than once</div>`}
    <div class="grid">${cell(st.kills, 'Kills')}${cell(st.headshots, 'Headshots')}${cell(st.bestStreak, 'Best streak')}${cell(st.captures, 'Banners')}${cell(st.deaths, 'Deaths')}${cell(Math.round(st.damage), 'Damage')}${cell(st.xp, 'XP earned')}${cell(st.gold, 'Gold earned')}</div>
    <div class="rew">${R.win || waves ? 'Spoils of war' : 'Pay for the wounded'}: <span class="xp">+${R.bonusXp} XP</span> · <span class="gd">+${R.bonusGold} gold</span></div>
    <div class="medal-row">${Object.entries(medalCount).map(([m, n]) => `<span>${MEDALS[m].name}${n > 1 ? ' ×' + n : ''}</span>`).join('')}</div>
    <div class="sub">${rankName(S.level)} · Level ${S.level} · ${S.gold} gold</div><div class="lvl-bar"><i style="width:0"></i></div>
    <div class="acts">
      ${R.win && !waves ? `<button class="btn main" data-a="next">${S.tier && S.battle === 0 ? 'March again (harder) ▸' : `Next: ${nextDef.name} ▸`}</button>` : `<button class="btn main" data-a="retry">${waves ? 'Stand again ▸' : 'Fight again ▸'}</button>`}
      <button class="btn" data-a="camp">War Camp${S.pendingPerks ? ' ●' : ''}</button>
      ${R.win && !waves ? '<button class="btn" data-a="retry">Replay battle</button>' : ''}
      ${g.platform.available && (R.win || waves) ? '<button class="btn ad" data-a="double">Double the spoils</button>' : ''}
    </div>`;
  setTimeout(() => { const bar = panel.querySelector('.lvl-bar i'); if (bar) bar.style.width = (xpF * 100).toFixed(1) + '%'; }, 60);
  panel.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    const a = b.dataset.a;
    g.audio.play('ui');
    if (a === 'double') {
      b.disabled = true;
      const r = await g.rewardedAd();
      if (r === 'ok') { g.addXP(R.bonusXp); g.addGold(R.bonusGold); g.audio.play('buy'); g.hud.toast(`+${R.bonusXp} XP · +${R.bonusGold} gold`, 'gold'); g.save(); g.hud.closeModal(true); openResults(g, B); }
      else { g.hud.toast('The ad could not be shown right now.', 'warn'); b.disabled = false; }
      return;
    }
    if (a === 'camp') { g.hud.closeModal(true); openCamp(g); return; }
    panel.querySelectorAll('button').forEach((x) => (x.disabled = true));
    g.hud.closeModal(true);
    await g.midgameAd();
    if (a === 'next') g.nextBattle();
    else g.replayBattle();
  });
  g.hud.openModal(panel, { kind: 'results' });
  if (R.win) g.audio.play('quest');
}

// ------------------------------------------------------------------ war camp
export function openCamp(g, tab = 'march') {
  const S = g.state;
  const panel = h('div', 'panel shop camp px-frame');
  const render = (t) => {
    tab = t;
    const tabs = [['march', 'Campaign'], ['arms', 'Armoury'], ['boons', 'Boons'], ['honours', 'Honours']];
    let body = '';
    if (tab === 'march') {
      const rows = BATTLES.map((b, i) => {
        const done = S.tier > 0 || i < S.battle, cur = i === S.battle % BATTLES.length, open = done || cur;
        const st = S.stars[b.id + (S.tier ? '_' + S.tier : '')] || S.stars[b.id] || 0;
        return `<div class="row battle-row"><div class="ic">${i + 1}</div><div class="info"><div class="nm">${b.name} <span class="stars-s">${starStr(st)}</span></div><div class="ds">${b.sub}${cur ? ' · <b style="color:var(--gold)">Next battle</b>' : ''}</div></div><button class="btn" data-b="${i}" ${open ? '' : 'disabled'}>${open ? (cur ? 'March ▸' : 'Replay') : '🔒'}</button></div>`;
      });
      rows.push(`<div class="row battle-row"><div class="ic">∞</div><div class="info"><div class="nm">${LAST_STAND.name} <span class="stars-s">${starStr(S.stars.last || 0)}</span></div><div class="ds">${LAST_STAND.sub} · best: ${S.bestWave} waves</div></div><button class="btn" data-b="last" ${S.lastStand ? '' : 'disabled'}>${S.lastStand ? 'Stand ▸' : '🔒 Win 3 battles'}</button></div>`);
      body = `<div class="sub">Campaign ${S.tier ? `· War ${S.tier + 1} (the Red Host grows fiercer)` : ''}</div>${rows.join('')}`;
    } else if (tab === 'arms') {
      const rows = [];
      const tierRow = (list, cur, key, icon, stat) => list.forEach((it, i) => {
        if (i === 0) return;
        const owned = cur >= i;
        const canBuy = !owned && S.gold >= it.cost && i === cur + 1;
        rows.push(`<div class="row"><div class="ic">${icon}</div><div class="info"><div class="nm">${it.name}</div><div class="ds">${stat(it)}</div></div>${owned ? '<div class="owned">✓ Owned</div>' : `<button class="btn" data-k="${key}" data-i="${i}" ${canBuy ? '' : 'disabled'}>${i > cur + 1 ? '🔒 ' : ''}${it.cost} g</button>`}</div>`);
      });
      tierRow(SWORDS, S.sword, 'sword', '⚔', (s) => `Damage ${s.dmg}${s.glow ? ' · sun-forged: burns the Hollow dead' : ''}`);
      tierRow(SHIELDS, S.shield, 'shield', '⛨', (s) => `Blocks ${Math.round(s.block * 100)}% of a blow`);
      tierRow(ARMORS, S.armor, 'armor', '♜', (a) => `Reduces damage taken by ${Math.round(a.def * 100)}%`);
      tierRow(XBOWS, S.xbow || 0, 'xbow', '➹', (x) => `Bolt damage ${x.dmg} · spans in ${x.reload}s`);
      const potCost = 120 + (S.maxPotions - 3) * 110;
      rows.push(`<div class="row"><div class="ic">♥</div><div class="info"><div class="nm">Surgeon's Bandolier</div><div class="ds">+1 healing draught every battle · now ${S.maxPotions}</div></div>${S.maxPotions >= 6 ? '<div class="owned">✓ Full</div>' : `<button class="btn" data-k="potion" data-c="${potCost}" ${S.gold >= potCost ? '' : 'disabled'}>${potCost} g</button>`}</div>`);
      body = `<div class="purse-line">Your purse: ${S.gold} gold</div>${rows.join('')}`;
    } else if (tab === 'boons') {
      const rows = PERKS.map((p) => `<div class="row"><div class="ic">${p.icon}</div><div class="info"><div class="nm">${p.name} <span class="stars-s">${'◆'.repeat(S.perks[p.id] || 0)}${'◇'.repeat(p.max - (S.perks[p.id] || 0))}</span></div><div class="ds">${p.desc}</div></div></div>`);
      body = `<div class="sub">Earn a boon with every new rank.${S.pendingPerks ? ` <b style="color:var(--gold)">${S.pendingPerks} waiting!</b>` : ''}</div>${S.pendingPerks ? '<button class="btn" data-a="perk" style="text-align:center">Choose a boon</button>' : ''}${rows.join('')}`;
    } else {
      const rows = Object.entries(MEDALS).map(([k, m]) => `<div class="row"><div class="ic">✪</div><div class="info"><div class="nm">${m.name}</div><div class="ds">+${m.xp} XP each</div></div><div class="owned" style="color:var(--gold)">× ${S.medals[k] || 0}</div></div>`);
      body = `<div class="sub">${rankName(S.level)} · Level ${S.level} · ${S.kills} foes slain · ${S.wins} victories</div>${rows.join('')}`;
    }
    panel.innerHTML = `<h2 class="title-font">The War Camp</h2><div class="tabs2">${tabs.map(([k, l]) => `<button class="btn${k === tab ? ' sel' : ''}" data-t="${k}">${l}</button>`).join('')}</div>${body}
      <button class="btn close" style="text-align:center;margin-top:14px;font-size:1.15em">To Battle ▸ ${BATTLES[S.battle % BATTLES.length].name}</button>`;
    panel.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { g.audio.play('ui'); render(b.dataset.t); });
    panel.querySelectorAll('button[data-k]').forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'potion') {
        const c = +b.dataset.c;
        if (S.gold < c) { g.audio.play('denied'); return; }
        S.gold -= c; S.maxPotions++;
      } else {
        const i = +b.dataset.i, list = k === 'sword' ? SWORDS : k === 'shield' ? SHIELDS : k === 'armor' ? ARMORS : XBOWS;
        if (S.gold < list[i].cost) { g.audio.play('denied'); return; }
        S.gold -= list[i].cost; S[k] = i;
        g.hud.toast(`Equipped: ${list[i].name}`, 'gold');
        g.equipChanged();
      }
      g.audio.play('buy'); g.audio.play('clang', 0.5);
      g.hud.updateStats(); g.hud.updateAmmo();
      g.save();
      render('arms');
    });
    const perkBtn = panel.querySelector('[data-a=perk]');
    if (perkBtn) perkBtn.onclick = () => { g.hud.closeModal(true); openPerks(g, () => openCamp(g, 'boons')); };
    panel.querySelectorAll('button[data-b]').forEach((b) => b.onclick = async () => {
      g.audio.play('ui');
      g.hud.closeModal(true);
      await g.midgameAd();
      g.playBattle(b.dataset.b === 'last' ? 'last' : +b.dataset.b);
    });
    panel.querySelector('.close').onclick = async () => {
      g.hud.closeModal(true);
      await g.midgameAd();
      g.playBattle(S.battle % BATTLES.length);
    };
  };
  render(tab);
  g.hud.openModal(panel, { kind: 'camp' });
}

// ------------------------------------------------------------------ ending
export function openEnding(g, after) {
  const S = g.state;
  const wrap = h('div', 'panel ending');
  wrap.innerHTML = `<h1 class="title-font">The Hollow King Falls</h1>
    <p>The Black Gate lies in ruins and the Hollow dead sink back into the earth. With Vargoth slain and his dark master unmade, the Red Host scatters to the mountains.</p>
    <p>The Sunbanner flies once more over every keep in the Marches of Aurel, and the songs remember the knight who fought in the front rank of every battle.</p>
    <p style="color:var(--gold)">${rankName(S.level)} · Level ${S.level} · ${S.kills} foes slain · ${S.wins} victories</p>
    <p>But the Red Host will return, stronger than before. <b style="color:var(--gold)">The Last Stand is unlocked</b>, and the next war awaits.</p>
    <div style="max-width:420px;margin:18px auto 0"><button class="btn" data-a="go" style="text-align:center">Onward ▸</button></div>`;
  wrap.querySelector('[data-a=go]').onclick = () => { g.hud.closeModal(true); after?.(); };
  g.hud.openModal(wrap, { kind: 'ending' });
  g.audio.play('relic');
}
