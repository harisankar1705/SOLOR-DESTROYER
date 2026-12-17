import { getCharacterById } from './characters.js?v=6';

export const WEAPONS = [
  {
    index: 0,
    key: 'venom',
    name: 'Venom Fang',
    shortName: 'VENOM FANG',
    icon: '🧪',
    color: '#20f5a6',
    hex: 0x20f5a6,
    cooldown: 0.14,
    baseDamage: 22,
    poisonStacks: 1,
    poisonDps: 11,
    desc: 'Rapid bio-toxin dart repeater. Applies stacking Venom DoT (up to 6x) & slows infected targets.',
  },
  {
    index: 1,
    key: 'blight',
    name: 'Blight Flask',
    shortName: 'BLIGHT FLASK',
    icon: '☣',
    color: '#9eff3b',
    hex: 0x9eff3b,
    cooldown: 0.72,
    baseDamage: 38,
    poisonStacks: 3,
    poisonDps: 18,
    desc: 'Lobs shattering toxin flasks creating lingering Acid Pools + Volumetric Poison Gas that melts enemy armor.',
  },
  {
    index: 2,
    key: 'contagion',
    name: 'Contagion Beam',
    shortName: 'CONTAGION',
    icon: '⚡',
    color: '#c06bff',
    hex: 0xc06bff,
    cooldown: 0.1,
    baseDamage: 17,
    poisonStacks: 1,
    poisonDps: 13,
    desc: 'Continuous neurotoxin plasma arc that chains across up to 3 nearby enemies, multiplying poison melt.',
  },
  {
    index: 3,
    key: 'solar',
    name: 'Solar Igniter',
    shortName: 'SOLAR IGNITE',
    icon: '☀',
    color: '#ffcb47',
    hex: 0xffcb47,
    cooldown: 0.44,
    baseDamage: 56,
    poisonStacks: 0,
    poisonDps: 0,
    desc: 'Heavy plasma catalyst. Hitting poisoned enemies triggers TOXIC IGNITION—an explosive shockwave!',
  },
  {
    index: 4,
    key: 'serpent',
    name: 'Serpent Blade',
    shortName: 'SERPENT BLADE',
    icon: '⚔',
    color: '#2dd4ff',
    hex: 0x2dd4ff,
    cooldown: 0.34,
    baseDamage: 48,
    poisonStacks: 2,
    poisonDps: 14,
    desc: 'Sweeping 3D venom energy crescent wave. Cleaves swarms, knocks foes back, and inflicts corrosive bleed.',
  },
  {
    index: 5,
    key: 'viper',
    name: 'Viper Scattergun',
    shortName: 'VIPER SG',
    icon: '💥',
    color: '#fb7185',
    hex: 0xfb7185,
    cooldown: 0.52,
    baseDamage: 20,
    poisonStacks: 1,
    poisonDps: 10,
    desc: '5-pellet toxic scatter shotgun. Shreds close swarms and coats crowds in corrosive Venom.',
  },
  {
    index: 6,
    key: 'railgun',
    name: 'Cryo Railgun',
    shortName: 'RAILGUN',
    icon: '❄',
    color: '#38bdf8',
    hex: 0x38bdf8,
    cooldown: 0.68,
    baseDamage: 92,
    poisonStacks: 2,
    poisonDps: 14,
    desc: 'High-velocity piercing hyper-rail bolt. Punches straight through entire lines of hostiles and bosses.',
  },
];

export const GUN_PART_SLOTS = [
  {
    slot: 'barrel',
    label: 'BARREL ASSEMBLY',
    short: 'BRL',
    options: [
      { id: 'std', name: 'Standard Bore', shortName: 'STD BORE', cost: 0, bonusDesc: 'Base barrel ballistics', dmgMult: 1.0, extraStacks: 0 },
      { id: 'rifled', name: 'Viper Rifled Barrel', shortName: 'VIPER BRL', cost: 120, bonusDesc: '+15% Damage & Velocity', dmgMult: 1.15, extraStacks: 0 },
      { id: 'heavy', name: 'Cryo-Fluted Twin Barrel', shortName: 'TWIN CRYO', cost: 260, bonusDesc: '+28% Damage & +1 Poison Stack', dmgMult: 1.28, extraStacks: 1 },
    ],
  },
  {
    slot: 'core',
    label: 'TOXIN CORE',
    short: 'CORE',
    options: [
      { id: 'std', name: 'Bio-Cell Mk.I', shortName: 'BIO MK.I', cost: 0, bonusDesc: 'Standard bio-cell output', poisonMult: 1.0, ultBonus: 1.0 },
      { id: 'isotope', name: 'Isotope Reactor', shortName: 'ISOTOPE', cost: 140, bonusDesc: '+22% Toxin DoT & +15% Ult Charge', poisonMult: 1.22, ultBonus: 1.15 },
      { id: 'omega', name: 'Apex Mutagen Core', shortName: 'OMEGA', cost: 300, bonusDesc: '+40% Toxin DoT & +30% Ult Charge', poisonMult: 1.4, ultBonus: 1.3 },
    ],
  },
  {
    slot: 'mag',
    label: 'CHAMBER / MAG',
    short: 'MAG',
    options: [
      { id: 'std', name: 'Standard Feed', shortName: 'STD MAG', cost: 0, bonusDesc: 'Standard feed cycle', fireRateMult: 1.0, maxShieldBonus: 0 },
      { id: 'rapid', name: 'Turbo Injector Mag', shortName: 'TURBO MAG', cost: 130, bonusDesc: '+18% Fire Rate', fireRateMult: 1.18, maxShieldBonus: 0 },
      { id: 'overload', name: 'Pressurized Drum', shortName: 'DRUM +SHD', cost: 280, bonusDesc: '+30% Fire Rate & +20 Max Shield', fireRateMult: 1.3, maxShieldBonus: 20 },
    ],
  },
  {
    slot: 'optic',
    label: 'OPTIC & STOCK',
    short: 'OPT',
    options: [
      { id: 'std', name: 'Iron Holo-Sight', shortName: 'IRON SIGHT', cost: 0, bonusDesc: 'Standard tactical sight', critChance: 0.05, maxHpBonus: 0, speedMult: 1.0 },
      { id: 'reflex', name: 'Vanguard Reflex + Stock', shortName: 'REFLEX', cost: 110, bonusDesc: '+15% Crit Chance & +8% Move Speed', critChance: 0.15, maxHpBonus: 0, speedMult: 1.08 },
      { id: 'predator', name: 'Predator Laser Array', shortName: 'PREDATOR', cost: 250, bonusDesc: '+26% Crit Chance & +25 Max HP', critChance: 0.26, maxHpBonus: 25, speedMult: 1.12 },
    ],
  },
];

export const DEFAULT_GUN_PARTS = {
  equipped: { barrel: 'std', core: 'std', mag: 'std', optic: 'std' },
  unlocked: {
    barrel: ['std'],
    core: ['std'],
    mag: ['std'],
    optic: ['std'],
  },
};

export const DEFAULT_HUD_SETTINGS = {
  hpPosition: 'bottom', // 'bottom' | 'top' | 'both'
  hpStyle: 'segmented', // 'segmented' | 'solid' | 'crimson'
  hpSize: 'standard', // 'compact' | 'standard' | 'large'
  overheadHpBar: false,
  gunSide: 'left', // 'left' | 'right'
  wheelSwitchesGun: false,
  cameraMode: 'tps', // 'tps' (Free Fire Over-Shoulder) | 'fps' (Valorant First-Person) | 'arcade' (Cursor Top-Down)
  mouseSensitivity: 1.0,
};

export const KEYBIND_ACTIONS = [
  { id: 'moveUp', label: 'Move Forward', defaultCode: 'KeyW' },
  { id: 'moveDown', label: 'Move Backward', defaultCode: 'KeyS' },
  { id: 'moveLeft', label: 'Strafe Left', defaultCode: 'KeyA' },
  { id: 'moveRight', label: 'Strafe Right', defaultCode: 'KeyD' },
  { id: 'jump', label: 'Jump', defaultCode: 'Space' },
  { id: 'dash', label: 'Phase Dash / Sprint', defaultCode: 'ShiftLeft' },
  { id: 'crouch', label: 'Crouch (Steady Aim)', defaultCode: 'ControlLeft' },
  { id: 'heal', label: 'Nano-Repair Heal', defaultCode: 'KeyQ' },
  { id: 'ult', label: 'Orbital Plague Ultimate', defaultCode: 'KeyR' },
  { id: 'quickFlask', label: 'Quick Blight Flask', defaultCode: 'KeyF' },
  { id: 'cameraToggle', label: 'Switch View (TPS / FPS / Arcade)', defaultCode: 'KeyP' },
  { id: 'weapon1', label: 'Weapon 1 · Venom Fang', defaultCode: 'Digit1' },
  { id: 'weapon2', label: 'Weapon 2 · Blight Flask', defaultCode: 'Digit2' },
  { id: 'weapon3', label: 'Weapon 3 · Contagion Beam', defaultCode: 'Digit3' },
  { id: 'weapon4', label: 'Weapon 4 · Solar Igniter', defaultCode: 'Digit4' },
  { id: 'weapon5', label: 'Weapon 5 · Serpent Blade', defaultCode: 'Digit5' },
  { id: 'weapon6', label: 'Weapon 6 · Viper Scattergun', defaultCode: 'Digit6' },
  { id: 'weapon7', label: 'Weapon 7 · Cryo Railgun', defaultCode: 'Digit7' },
  { id: 'armory', label: 'Bio-Armory & Gun Parts', defaultCode: 'KeyB' },
  { id: 'settings', label: 'Settings · Guide · Keys', defaultCode: 'KeyV' },
  { id: 'cheer', label: 'Commander Lyra Cheer', defaultCode: 'KeyC' },
  { id: 'mute', label: 'Mute / Unmute Audio', defaultCode: 'KeyM' },
  { id: 'globe', label: 'Return to Earth Globe', defaultCode: 'KeyG' },
];

export const DEFAULT_KEYBINDS = Object.fromEntries(KEYBIND_ACTIONS.map((a) => [a.id, a.defaultCode]));

export function normalizeKeybinds(raw) {
  const out = { ...DEFAULT_KEYBINDS };
  if (raw && typeof raw === 'object') {
    for (const act of KEYBIND_ACTIONS) {
      const val = raw[act.id];
      if (typeof val === 'string' && /^[A-Za-z0-9]{1,24}$/.test(val)) {
        out[act.id] = val;
      }
    }
    if (!raw.jump && raw.dash === 'Space') {
      out.jump = 'Space';
      out.dash = 'ShiftLeft';
    }
  }
  return out;
}

export function formatKeyCode(code) {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM' + code.slice(6);
  const map = {
    Space: 'SPACE',
    ShiftLeft: 'SHIFT',
    ShiftRight: 'R-SHIFT',
    ControlLeft: 'CTRL',
    ControlRight: 'R-CTRL',
    AltLeft: 'ALT',
    AltRight: 'R-ALT',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'TAB',
    CapsLock: 'CAPS',
    Backquote: '`',
  };
  return map[code] || code.toUpperCase().slice(0, 6);
}

export function normalizeGunParts(raw) {
  const eq = raw?.equipped || {};
  const un = raw?.unlocked || {};
  const out = { equipped: {}, unlocked: {} };
  for (const s of GUN_PART_SLOTS) {
    const validIds = s.options.map((o) => o.id);
    const list = Array.isArray(un[s.slot]) ? un[s.slot].filter((id) => validIds.includes(id)) : [];
    if (!list.includes('std')) list.unshift('std');
    out.unlocked[s.slot] = [...new Set(list)];
    out.equipped[s.slot] = out.unlocked[s.slot].includes(eq[s.slot]) ? eq[s.slot] : 'std';
  }
  return out;
}

export function normalizeHudSettings(raw) {
  const s = raw || {};
  const sens = Number(s.mouseSensitivity ?? 1.0);
  return {
    hpPosition: ['bottom', 'top', 'both'].includes(s.hpPosition) ? s.hpPosition : 'bottom',
    hpStyle: ['segmented', 'solid', 'crimson'].includes(s.hpStyle) ? s.hpStyle : 'segmented',
    hpSize: ['compact', 'standard', 'large'].includes(s.hpSize) ? s.hpSize : 'standard',
    overheadHpBar: Boolean(s.overheadHpBar),
    gunSide: ['left', 'right'].includes(s.gunSide) ? s.gunSide : 'left',
    wheelSwitchesGun: Boolean(s.wheelSwitchesGun),
    cameraMode: ['tps', 'fps', 'arcade'].includes(s.cameraMode) ? s.cameraMode : 'tps',
    mouseSensitivity: Number.isFinite(sens) ? Math.max(0.3, Math.min(2.5, Number(sens.toFixed(2)))) : 1.0,
  };
}

export function computePartModifiers(stats) {
  const gp = normalizeGunParts(stats?.gunParts);
  const findOpt = (slot) => {
    const slotCfg = GUN_PART_SLOTS.find((s) => s.slot === slot);
    return slotCfg.options.find((o) => o.id === gp.equipped[slot]) || slotCfg.options[0];
  };
  const b = findOpt('barrel');
  const c = findOpt('core');
  const m = findOpt('mag');
  const o = findOpt('optic');

  const charCfg = getCharacterById(stats?.characterId);
  const cb = charCfg.bonuses || {};

  return {
    equipped: gp.equipped,
    unlocked: gp.unlocked,
    parts: { barrel: b, core: c, mag: m, optic: o },
    character: charCfg,
    dmgMult: (b.dmgMult || 1) * (cb.dmgMult || 1),
    extraStacks: b.extraStacks || 0,
    poisonMult: c.poisonMult || 1,
    ultBonus: c.ultBonus || 1,
    fireRateMult: m.fireRateMult || 1,
    maxShieldBonus: (m.maxShieldBonus || 0) + (cb.maxShield || 0),
    critChance: (o.critChance || 0.05) + (cb.critBonus || 0),
    maxHpBonus: (o.maxHpBonus || 0) + (cb.maxHp || 0),
    speedMult: (o.speedMult || 1) * (cb.speedMult || 1),
  };
}

export function upgradeCost(currentTier) {
  return 160 + (currentTier - 1) * 140;
}

/**
 * Generates crisp inline SVG gun silhouettes with highlighted modular part zones
 * (barrel, core, mag, optic) for the weapon dock & bottom health-bar schematic.
 */
export function buildWeaponSchematicSvg(weaponIdx, accentColor = '#20f5a6', equipped = {}) {
  const partHighlight = (slot) => (equipped[slot] && equipped[slot] !== 'std' ? '#ffcb47' : accentColor);
  const bCol = partHighlight('barrel');
  const cCol = partHighlight('core');
  const mCol = partHighlight('mag');
  const oCol = partHighlight('optic');

  if (weaponIdx === 1) {
    // Blight Flask Mortar
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <rect x="6" y="18" width="16" height="10" rx="2" fill="#273b54" stroke="#6c8aa8" stroke-width="1"/>
      <path d="M22 14 H56 L62 24 H22 Z" fill="#18283b" stroke="${cCol}" stroke-width="1.4"/>
      <circle cx="44" cy="11" r="6.5" fill="${cCol}" fill-opacity="0.32" stroke="${cCol}" stroke-width="1.5"/>
      <rect x="62" y="12" width="38" height="12" rx="3" fill="#23374e" stroke="${bCol}" stroke-width="1.5"/>
      <rect x="98" y="10" width="8" height="16" rx="1.5" fill="${bCol}"/>
      <path d="M28 24 L25 36 H34 L38 24 Z" fill="#142030" stroke="${mCol}" stroke-width="1.3"/>
      <rect x="44" y="24" width="14" height="11" rx="2" fill="${mCol}" fill-opacity="0.35" stroke="${mCol}" stroke-width="1.3"/>
      <rect x="26" y="8" width="12" height="4" rx="1" fill="${oCol}"/>
    </svg>`;
  }
  if (weaponIdx === 2) {
    // Contagion Beam Emitter
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <rect x="8" y="16" width="18" height="11" rx="2" fill="#203146" stroke="#6c8aa8" stroke-width="1"/>
      <rect x="26" y="13" width="44" height="14" rx="3" fill="#162234" stroke="${cCol}" stroke-width="1.5"/>
      <circle cx="48" cy="20" r="4.5" fill="${cCol}"/>
      <rect x="70" y="15" width="28" height="10" rx="2" fill="#24354d" stroke="${bCol}" stroke-width="1.4"/>
      <ellipse cx="88" cy="20" rx="3" ry="8" fill="none" stroke="${bCol}" stroke-width="1.8"/>
      <ellipse cx="101" cy="20" rx="3" ry="6.5" fill="none" stroke="${bCol}" stroke-width="1.8"/>
      <rect x="34" y="27" width="12" height="9" rx="2" fill="${mCol}" fill-opacity="0.45" stroke="${mCol}" stroke-width="1.3"/>
      <rect x="30" y="7" width="20" height="4.5" rx="1.5" fill="${oCol}"/>
    </svg>`;
  }
  if (weaponIdx === 3) {
    // Solar Igniter Cannon
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <rect x="6" y="15" width="18" height="13" rx="2" fill="#2b3446" stroke="#8aa5bd" stroke-width="1"/>
      <rect x="24" y="11" width="44" height="17" rx="3" fill="#1b2638" stroke="${cCol}" stroke-width="1.6"/>
      <rect x="68" y="12" width="32" height="15" rx="2" fill="#3a3324" stroke="${bCol}" stroke-width="1.6"/>
      <circle cx="103" cy="19.5" r="5.5" fill="${bCol}" fill-opacity="0.55" stroke="${bCol}" stroke-width="1.6"/>
      <path d="M28 28 L24 37 H34 L38 28 Z" fill="#142030" stroke="#6c8aa8" stroke-width="1"/>
      <rect x="44" y="27" width="16" height="9" rx="4" fill="${mCol}" fill-opacity="0.45" stroke="${mCol}" stroke-width="1.4"/>
      <rect x="32" y="5.5" width="22" height="4.5" rx="1.5" fill="${oCol}"/>
    </svg>`;
  }
  if (weaponIdx === 4) {
    // Serpent Crescent Blade + Emitter Hilt
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <rect x="10" y="17" width="28" height="7" rx="2" fill="#2b3c52" stroke="${mCol}" stroke-width="1.4"/>
      <rect x="38" y="12" width="8" height="17" rx="2" fill="${cCol}"/>
      <path d="M46 16 Q82 6 108 18 Q84 23 46 23 Z" fill="${bCol}" fill-opacity="0.35" stroke="${bCol}" stroke-width="1.8"/>
      <circle cx="42" cy="20.5" r="3" fill="${oCol}"/>
    </svg>`;
  }
  if (weaponIdx === 5) {
    // Viper Scattergun
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <path d="M6 19 L24 16 V26 L8 29 Z" fill="#2c1f2e" stroke="#8aa5bd" stroke-width="1"/>
      <rect x="24" y="14" width="38" height="12" rx="2" fill="#1e1826" stroke="${cCol}" stroke-width="1.5"/>
      <rect x="62" y="13" width="36" height="5" rx="1" fill="#322335" stroke="${bCol}" stroke-width="1.3"/>
      <rect x="62" y="20" width="34" height="5" rx="1" fill="#322335" stroke="${bCol}" stroke-width="1.3"/>
      <rect x="44" y="26" width="14" height="8" rx="2" fill="${mCol}" fill-opacity="0.4" stroke="${mCol}" stroke-width="1.3"/>
      <rect x="30" y="8" width="14" height="4" rx="1" fill="${oCol}"/>
    </svg>`;
  }
  if (weaponIdx === 6) {
    // Cryo Railgun
    return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
      <rect x="4" y="16" width="22" height="11" rx="2" fill="#1b2c40" stroke="#6c8aa8" stroke-width="1"/>
      <rect x="26" y="12" width="32" height="16" rx="2.5" fill="#102235" stroke="${cCol}" stroke-width="1.5"/>
      <rect x="58" y="13" width="50" height="4" rx="1" fill="#26435f" stroke="${bCol}" stroke-width="1.3"/>
      <rect x="58" y="22" width="50" height="4" rx="1" fill="#26435f" stroke="${bCol}" stroke-width="1.3"/>
      <line x1="60" y1="19.5" x2="108" y2="19.5" stroke="${bCol}" stroke-width="1.8" stroke-dasharray="4 3"/>
      <rect x="36" y="28" width="13" height="8" rx="2" fill="${mCol}" fill-opacity="0.4" stroke="${mCol}" stroke-width="1.3"/>
      <rect x="28" y="6" width="24" height="4.5" rx="1.2" fill="${oCol}"/>
    </svg>`;
  }
  // 0: Venom Fang Tactical Rifle
  return `<svg viewBox="0 0 116 40" class="gun-svg" aria-hidden="true">
    <path d="M6 17 L24 15 V26 L8 28 Z" fill="#21344a" stroke="#6b89a8" stroke-width="1.1"/>
    <rect x="24" y="13" width="40" height="13" rx="2" fill="#152334" stroke="${cCol}" stroke-width="1.4"/>
    <rect x="64" y="14.5" width="34" height="7" rx="1.5" fill="#22364d" stroke="${bCol}" stroke-width="1.4"/>
    <rect x="98" y="15.5" width="10" height="5" rx="1" fill="${bCol}"/>
    <path d="M30 26 L26 37 H34 L38 26 Z" fill="#121e2d" stroke="#6b89a8" stroke-width="1"/>
    <path d="M48 26 L52 36 H60 L57 26 Z" fill="${mCol}" fill-opacity="0.4" stroke="${mCol}" stroke-width="1.4"/>
    <rect x="32" y="7" width="18" height="4.5" rx="1.2" fill="${oCol}"/>
    <circle cx="41" cy="19.5" r="3.2" fill="${cCol}"/>
  </svg>`;
}
