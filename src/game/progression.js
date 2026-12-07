// Ranks, boons and the War Camp armoury: everything the knight carries from
// one battle to the next.
export const RANKS = [
  'Recruit', 'Levy', 'Footman', 'Man-at-Arms', 'Sergeant', 'Squire', 'Knight', 'Knight Bachelor',
  'Knight-Errant', 'Banneret', 'Knight-Captain', 'Marshal', 'Lord Commander', 'Champion of the Sun', 'Warlord',
];
export function rankName(level) {
  const i = Math.min(RANKS.length - 1, Math.floor((level - 1) / 2));
  const over = level - 1 - (RANKS.length - 1) * 2;
  return RANKS[i] + (over > 0 ? ` ${'★'.repeat(Math.min(5, Math.ceil(over / 2)))}` : '');
}
export const xpFor = (l) => 220 + (l - 1) * 110 + (l - 1) * (l - 1) * 14;

export const PERKS = [
  { id: 'might', icon: '⚔', name: 'Might', desc: '+12% sword damage', max: 5 },
  { id: 'vigor', icon: '♥', name: 'Vigor', desc: '+25 maximum health', max: 5 },
  { id: 'endurance', icon: '⚡', name: 'Endurance', desc: '+20 stamina and +25% stamina recovery', max: 4 },
  { id: 'precision', icon: '✶', name: 'Precision', desc: '+7% chance to land a critical blow', max: 4 },
  { id: 'cleave', icon: '⚒', name: 'Cleave', desc: 'Charged heavy blows deal +35% damage and hit more foes', max: 3 },
  { id: 'riposte', icon: '⛨', name: 'Riposte', desc: 'Wider parry window; parried foes take +50% damage', max: 3 },
  { id: 'leech', icon: '☩', name: 'Bloodthirst', desc: 'Heal for 4% of the damage you deal', max: 3 },
  { id: 'alchemy', icon: '⚗', name: 'Field Surgeon', desc: 'Draughts heal +15% more, +1 draught per battle', max: 3 },
  { id: 'fleet', icon: '➹', name: 'Fleet-footed', desc: '+6% movement speed', max: 3 },
  { id: 'bulwark', icon: '◈', name: 'Bulwark', desc: '+5% damage reduction', max: 3 },
  { id: 'marksman', icon: '◎', name: 'Marksman', desc: '+12% bolt damage and deadlier headshots', max: 4 },
  { id: 'quickhands', icon: '⟳', name: 'Quick Hands', desc: 'Span the crossbow 15% faster', max: 3 },
  { id: 'quiver', icon: '➶', name: 'Deep Quiver', desc: '+6 crossbow bolts each battle', max: 3 },
  { id: 'warcry', icon: '♫', name: 'Warcry', desc: 'Horn abilities need one fewer kill', max: 2 },
  { id: 'fortune', icon: '✪', name: 'Plunder', desc: '+20% gold from the field', max: 3 },
];

export const XBOWS = [
  { name: 'Hunting Crossbow', dmg: 58, reload: 1.7, cost: 0 },
  { name: 'Steel Arbalest', dmg: 78, reload: 1.6, cost: 380 },
  { name: 'Windlass Arbalest', dmg: 100, reload: 1.45, cost: 900 },
  { name: 'Sunfire Arbalest', dmg: 128, reload: 1.3, cost: 1900, glow: true },
];

// kill-streak horn calls
export const STREAKS = [
  { id: 'rally', kills: 3, name: 'Rally Horn', icon: '♫', desc: 'Heals you and nearby allies, empowers them and staggers nearby foes' },
  { id: 'volley', kills: 6, name: 'Arrow Volley', icon: '➶', desc: 'Your archers darken the sky where you aim' },
  { id: 'treb', kills: 10, name: 'Trebuchet Strike', icon: '☄', desc: 'Three great stones fall where you aim' },
];

export const MEDALS = {
  double: { name: 'Double Kill', xp: 25 }, triple: { name: 'Triple Kill', xp: 50 }, multi: { name: 'Massacre', xp: 100 },
  headshot: { name: 'Headshot', xp: 15 }, standard: { name: 'Standard Taken', xp: 40 }, lancer: { name: 'Unhorsed', xp: 40 },
  knight: { name: 'Knight Slayer', xp: 25 }, parryKill: { name: 'Riposte', xp: 20 }, heavyKill: { name: 'Cleaver', xp: 10 },
  avenger: { name: 'Avenger', xp: 20 }, longshot: { name: 'Longshot', xp: 30 }, boss: { name: 'Kingslayer', xp: 200 },
  streak5: { name: 'Killing Spree', xp: 50 }, streak10: { name: 'Rampage', xp: 100 }, streak20: { name: 'Unstoppable', xp: 250 },
  capture: { name: 'Banner Captured', xp: 100 }, defend: { name: 'Banner Defended', xp: 30 },
};
