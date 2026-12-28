export type WeaponId = 'pistol' | 'rifle' | 'shotgun' | 'sniper' | 'flamethrower' | 'rocket' | 'disintegrator' | 'minigun';
export type SpecialistId = 'heavy' | 'scout';
export type EnemyId = 'shambler' | 'runner' | 'armored' | 'spitter' | 'bloated';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type MissionId = 'dead-harvest' | 'broken-convoy' | 'zero-hour';
export type MissionObjectiveKind = 'nests' | 'rescues' | 'reactors';
export type BossId = 'harvester' | 'warden' | 'patient-zero';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireDelay: number;
  range: number;
  magazine: number;
  reserve: number;
  color: number;
  pellets?: number;
  spread?: number;
  pierce?: number;
  explosive?: boolean;
  flame?: boolean;
  energy?: boolean;
}

export interface EnemyDefinition {
  id: EnemyId;
  name: string;
  health: number;
  speed: number;
  damage: number;
  radius: number;
  color: number;
  threat: number;
  ranged?: boolean;
  explosive?: boolean;
}

export interface BossDefinition {
  id: BossId;
  name: string;
  health: number;
  speed: number;
  minigunBarrels: 8;
  phaseTwoAt: number;
  phaseTwoName: string;
  accent: number;
}

export interface MissionDefinition {
  id: MissionId;
  operation: string;
  name: string;
  objective: string;
  objectiveKind: MissionObjectiveKind;
  objectiveCount: 3;
  siteCount: number;
  location: string;
  briefing: string;
  art: string;
  seedOffset: number;
  boss: BossDefinition;
}

export interface InventoryState {
  unlocked: WeaponId[];
  loadout: WeaponId[];
  ammo: Record<WeaponId, number>;
}

export interface UpgradeState {
  health: number;
  speed: number;
  armor: number;
  revive: number;
  turret: number;
  camouflage: number;
  weapons: Record<WeaponId, number>;
}

export interface GameSettings {
  uiScale: number;
  aimAssist: number;
  soundVolume: number;
  musicVolume: number;
  screenShake: boolean;
  flashes: boolean;
  blood: boolean;
  colorSafe: boolean;
  subtitles: boolean;
  bindings: KeyBindings;
}

export interface KeyBindings {
  p1Up: string; p1Down: string; p1Left: string; p1Right: string; p1Fire: string; p1Ability: string; p1Revive: string;
  p2Up: string; p2Down: string; p2Left: string; p2Right: string; p2Fire: string; p2Ability: string; p2Revive: string;
}

export const DEFAULT_BINDINGS: KeyBindings = {
  p1Up: 'W', p1Down: 'S', p1Left: 'A', p1Right: 'D', p1Fire: 'SPACE', p1Ability: 'Q', p1Revive: 'E',
  p2Up: 'UP', p2Down: 'DOWN', p2Left: 'LEFT', p2Right: 'RIGHT', p2Fire: 'NUMPAD_ZERO', p2Ability: 'NUMPAD_ONE', p2Revive: 'NUMPAD_ENTER',
};

export interface CheckpointState {
  missionId?: MissionId;
  seed: number;
  completedObjectives?: number;
  completedSites?: number[];
  destroyedNests?: number;
  teamPoints: number;
  health: [number, number];
  inventories: [InventoryState, InventoryState];
}

export interface SaveGameV1 {
  version: 1;
  seed: number;
  points: number;
  lifetimeKills: number;
  bestMissionScore: number;
  clears: number;
  cheatEnabled: boolean;
  completedMissions: MissionId[];
  missionSeeds: Record<MissionId, number>;
  inventories: [InventoryState, InventoryState];
  upgrades: UpgradeState;
  settings: GameSettings;
  checkpoint: CheckpointState | null;
}

const baseAmmo = (): Record<WeaponId, number> => ({
  pistol: 999,
  rifle: 180,
  shotgun: 36,
  sniper: 24,
  flamethrower: 120,
  rocket: 8,
  disintegrator: 0,
  minigun: 0,
});

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  pistol: { id: 'pistol', name: 'M9 Service Pistol', shortName: 'M9', damage: 24, fireDelay: 260, range: 430, magazine: 12, reserve: 999, color: 0xffd28a },
  rifle: { id: 'rifle', name: 'M4 Assault Rifle', shortName: 'M4', damage: 17, fireDelay: 105, range: 540, magazine: 30, reserve: 180, color: 0xffb447 },
  shotgun: { id: 'shotgun', name: 'Tactical Shotgun', shortName: 'SG', damage: 13, fireDelay: 620, range: 310, magazine: 8, reserve: 36, color: 0xff9a3d, pellets: 7, spread: 0.28 },
  sniper: { id: 'sniper', name: 'Anti-Materiel Rifle', shortName: 'AMR', damage: 145, fireDelay: 980, range: 900, magazine: 5, reserve: 24, color: 0xf4ebd2, pierce: 3 },
  flamethrower: { id: 'flamethrower', name: 'M2 Flamethrower', shortName: 'FLM', damage: 9, fireDelay: 75, range: 245, magazine: 60, reserve: 120, color: 0xff6a20, flame: true },
  rocket: { id: 'rocket', name: 'M72 Rocket Launcher', shortName: 'RKT', damage: 190, fireDelay: 1250, range: 720, magazine: 1, reserve: 8, color: 0xffd55a, explosive: true },
  disintegrator: { id: 'disintegrator', name: 'VX Disintegrator', shortName: 'VX', damage: 420, fireDelay: 900, range: 980, magazine: 4, reserve: 0, color: 0x56f4df, pierce: 99, energy: true },
  minigun: { id: 'minigun', name: 'XM-8 Eight-Barrel Minigun', shortName: 'XM8', damage: 22, fireDelay: 62, range: 650, magazine: 180, reserve: 360, color: 0xffc15c, pierce: 2 },
};

export const ENEMIES: Record<EnemyId, EnemyDefinition> = {
  shambler: { id: 'shambler', name: 'Shambler', health: 50, speed: 42, damage: 8, radius: 16, color: 0x788c52, threat: 1 },
  runner: { id: 'runner', name: 'Runner', health: 34, speed: 88, damage: 7, radius: 13, color: 0xc8a44e, threat: 3 },
  armored: { id: 'armored', name: 'Armored', health: 150, speed: 30, damage: 13, radius: 20, color: 0x65706d, threat: 4 },
  spitter: { id: 'spitter', name: 'Toxic Spitter', health: 58, speed: 36, damage: 10, radius: 16, color: 0x54c9a5, threat: 5, ranged: true },
  bloated: { id: 'bloated', name: 'Bloated', health: 92, speed: 27, damage: 22, radius: 23, color: 0xa9794e, threat: 4, explosive: true },
};

export const MISSIONS: Record<MissionId, MissionDefinition> = {
  'dead-harvest': {
    id: 'dead-harvest', operation: 'OPERATION 01', name: 'Dead Harvest', objective: 'Destroy all infection nests', objectiveKind: 'nests', objectiveCount: 3, siteCount: 7,
    location: 'Countryside exclusion zone', briefing: 'Three nests. One extraction route. A mutant weapons platform is moving through the fields.', art: '/game-assets/countryside-command-art.png', seedOffset: 0,
    boss: { id: 'harvester', name: 'The Harvester', health: 2300, speed: 30, minigunBarrels: 8, phaseTwoAt: 0.5, phaseTwoName: 'Toxic barrage', accent: 0x55e5d0 },
  },
  'broken-convoy': {
    id: 'broken-convoy', operation: 'OPERATION 02', name: 'Broken Convoy', objective: 'Secure three survivor positions', objectiveKind: 'rescues', objectiveCount: 3, siteCount: 7,
    location: 'Downtown evacuation corridor', briefing: 'The evacuation convoy is trapped downtown. Reach all three survivor positions before the Warden closes the route.', art: '/game-assets/city-command-art.png', seedOffset: 0x3a91,
    boss: { id: 'warden', name: 'The Warden', health: 3000, speed: 34, minigunBarrels: 8, phaseTwoAt: 0.5, phaseTwoName: 'Seismic charges', accent: 0xff6b4a },
  },
  'zero-hour': {
    id: 'zero-hour', operation: 'OPERATION 03', name: 'Zero Hour', objective: 'Shut down three reactor controls', objectiveKind: 'reactors', objectiveCount: 3, siteCount: 7,
    location: 'Sublevel containment laboratory', briefing: 'Containment has failed below the laboratory. Shut down the reactors, then terminate the source of the outbreak.', art: '/game-assets/laboratory-command-art.png', seedOffset: 0x7f23,
    boss: { id: 'patient-zero', name: 'Patient Zero', health: 3900, speed: 38, minigunBarrels: 8, phaseTwoAt: 0.5, phaseTwoName: 'Containment pulse', accent: 0x6ff7ff },
  },
};

export const MISSION_ORDER: MissionId[] = ['dead-harvest', 'broken-convoy', 'zero-hour'];
export const MISSION = MISSIONS['dead-harvest'];

export function missionSeed(baseSeed: number, missionId: MissionId) {
  return (baseSeed ^ MISSIONS[missionId].seedOffset) >>> 0;
}

export function isMissionUnlocked(save: SaveGameV1, missionId: MissionId) {
  const index = MISSION_ORDER.indexOf(missionId);
  return index === 0 || save.completedMissions.includes(MISSION_ORDER[index - 1]);
}

export const UPGRADE_COSTS = [25, 50, 100] as const;

export function createDefaultInventory(): InventoryState {
  return { unlocked: ['pistol', 'rifle'], loadout: ['pistol', 'rifle'], ammo: baseAmmo() };
}

export function createDefaultSave(seed = Math.floor(Math.random() * 2_000_000_000)): SaveGameV1 {
  const weaponLevels = Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, 0])) as Record<WeaponId, number>;
  return {
    version: 1,
    seed,
    points: 0,
    lifetimeKills: 0,
    bestMissionScore: 0,
    clears: 0,
    cheatEnabled: false,
    completedMissions: [],
    missionSeeds: {
      'dead-harvest': missionSeed(seed, 'dead-harvest'),
      'broken-convoy': missionSeed(seed, 'broken-convoy'),
      'zero-hour': missionSeed(seed, 'zero-hour'),
    },
    inventories: [createDefaultInventory(), createDefaultInventory()],
    upgrades: { health: 0, speed: 0, armor: 0, revive: 0, turret: 0, camouflage: 0, weapons: weaponLevels },
    settings: { uiScale: 1, aimAssist: 1, soundVolume: 0.45, musicVolume: 0.2, screenShake: true, flashes: true, blood: true, colorSafe: true, subtitles: true, bindings: { ...DEFAULT_BINDINGS } },
    checkpoint: null,
  };
}

function clampNum(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: unknown, fallback: number, min = 0): number {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.floor(value));
}

function validSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function upgradeTier(value: unknown): number {
  return Math.floor(clampNum(value, 0, 0, UPGRADE_COSTS.length));
}

function normalizeInventory(value: unknown, fallback: InventoryState): InventoryState {
  const inventory = value as Partial<InventoryState> | undefined;
  const knownWeapon = (id: unknown): id is WeaponId => typeof id === 'string' && Object.hasOwn(WEAPONS, id);
  const unlocked = Array.isArray(inventory?.unlocked)
    ? [...new Set(inventory.unlocked.filter(knownWeapon))]
    : [...fallback.unlocked];
  if (!unlocked.includes('pistol')) unlocked.unshift('pistol');

  const slots = Array.isArray(inventory?.loadout) ? inventory.loadout : fallback.loadout;
  const loadout = [...new Set(slots.filter((id) => knownWeapon(id) && unlocked.includes(id)))].slice(0, 4);
  if (loadout.length === 0) loadout.push('pistol');

  const ammo = { ...fallback.ammo };
  for (const weapon of Object.keys(ammo) as WeaponId[]) {
    ammo[weapon] = clampInt(inventory?.ammo?.[weapon], ammo[weapon]);
  }
  return { unlocked, loadout, ammo };
}

export function migrateSave(value: unknown): SaveGameV1 {
  const fallback = createDefaultSave();
  if (!value || typeof value !== 'object') return fallback;
  const candidate = value as Partial<SaveGameV1>;
  if (candidate.version !== 1) return fallback;
  const seed = validSeed(candidate.seed) ? candidate.seed : fallback.seed;
  const missionSeeds = { ...fallback.missionSeeds };
  for (const id of MISSION_ORDER) {
    const savedSeed = candidate.missionSeeds?.[id];
    missionSeeds[id] = validSeed(savedSeed) ? savedSeed : missionSeed(seed, id);
  }

  const rawSettings = candidate.settings;
  const bindings = { ...fallback.settings.bindings };
  for (const action of Object.keys(bindings) as (keyof KeyBindings)[]) {
    const binding = rawSettings?.bindings?.[action];
    if (typeof binding === 'string' && binding.trim()) bindings[action] = binding.trim().toUpperCase();
  }
  const settings: GameSettings = {
    uiScale: clampNum(rawSettings?.uiScale, fallback.settings.uiScale, 0.75, 1.5),
    aimAssist: clampNum(rawSettings?.aimAssist, fallback.settings.aimAssist, 0.5, 1.5),
    soundVolume: clampNum(rawSettings?.soundVolume, fallback.settings.soundVolume, 0, 1),
    musicVolume: clampNum(rawSettings?.musicVolume, fallback.settings.musicVolume, 0, 1),
    screenShake: typeof rawSettings?.screenShake === 'boolean' ? rawSettings.screenShake : fallback.settings.screenShake,
    flashes: typeof rawSettings?.flashes === 'boolean' ? rawSettings.flashes : fallback.settings.flashes,
    blood: typeof rawSettings?.blood === 'boolean' ? rawSettings.blood : fallback.settings.blood,
    colorSafe: typeof rawSettings?.colorSafe === 'boolean' ? rawSettings.colorSafe : fallback.settings.colorSafe,
    subtitles: typeof rawSettings?.subtitles === 'boolean' ? rawSettings.subtitles : fallback.settings.subtitles,
    bindings,
  };

  const inventories: SaveGameV1['inventories'] = [
    normalizeInventory(candidate.inventories?.[0], fallback.inventories[0]),
    normalizeInventory(candidate.inventories?.[1], fallback.inventories[1]),
  ];

  let checkpoint: CheckpointState | null = null;
  if (candidate.checkpoint && typeof candidate.checkpoint === 'object') {
    const cp = candidate.checkpoint;
    const missionId = cp.missionId && MISSION_ORDER.includes(cp.missionId) ? cp.missionId : 'dead-harvest';
    const mission = MISSIONS[missionId];
    const checkpointSeed = validSeed(cp.seed) ? cp.seed : missionSeeds[missionId];
    // Earlier versions could persist a generated mission seed beside a legacy checkpoint.
    missionSeeds[missionId] = checkpointSeed;
    const sites = selectNestSites(checkpointSeed, mission.objectiveCount, mission.siteCount);
    const savedSites = cp.completedSites;
    const completedSites = Array.isArray(savedSites)
      ? sites.filter((site) => savedSites.includes(site))
      : undefined;
    const completed = completedSites?.length ?? Math.min(mission.objectiveCount, clampInt(cp.completedObjectives ?? cp.destroyedNests, 0));
    const health: [number, number] = [
      clampNum(cp.health?.[0], 100, 1, 300),
      clampNum(cp.health?.[1], 100, 1, 300),
    ];
    checkpoint = {
      missionId,
      seed: checkpointSeed,
      completedObjectives: completed,
      ...(completedSites && { completedSites }),
      destroyedNests: missionId === 'dead-harvest' ? completed : undefined,
      teamPoints: clampInt(cp.teamPoints, 0),
      health,
      inventories: [
        normalizeInventory(cp.inventories?.[0], inventories[0]),
        normalizeInventory(cp.inventories?.[1], inventories[1]),
      ],
    };
  }

  const { weapons, ...squadUpgrades } = fallback.upgrades;
  for (const track of Object.keys(squadUpgrades) as (keyof typeof squadUpgrades)[]) {
    squadUpgrades[track] = upgradeTier(candidate.upgrades?.[track]);
  }
  for (const weapon of Object.keys(weapons) as WeaponId[]) {
    weapons[weapon] = upgradeTier(candidate.upgrades?.weapons?.[weapon]);
  }

  return {
    ...fallback,
    ...candidate,
    seed,
    points: clampInt(candidate.points, 0),
    lifetimeKills: clampInt(candidate.lifetimeKills, 0),
    bestMissionScore: clampInt(candidate.bestMissionScore, 0),
    clears: clampInt(candidate.clears, 0),
    cheatEnabled: Boolean(candidate.cheatEnabled),
    inventories,
    completedMissions: Array.isArray(candidate.completedMissions)
      ? MISSION_ORDER.filter((id) => candidate.completedMissions?.includes(id))
      : clampInt(candidate.clears, 0) > 0 ? ['dead-harvest'] : [],
    missionSeeds,
    upgrades: { ...squadUpgrades, weapons },
    settings,
    checkpoint,
  };
}

export function mulberry32(seed: number) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectNestSites(seed: number, count = 3, siteCount = 7): number[] {
  const random = mulberry32(seed);
  const sites = Array.from({ length: siteCount }, (_, index) => index);
  for (let index = sites.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [sites[index], sites[other]] = [sites[other], sites[index]];
  }
  return sites.slice(0, count);
}

export interface TargetCandidate { id: string; distance: number; threat: number; lineOfSight: boolean; boss?: boolean; }

export function selectAutoTarget(candidates: TargetCandidate[], range: number): TargetCandidate | null {
  let best: TargetCandidate | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.lineOfSight || c.distance > range) continue;
    if (!best) {
      best = c;
      continue;
    }
    const bossDiff = Number(Boolean(c.boss)) - Number(Boolean(best.boss));
    if (bossDiff > 0) {
      best = c;
      continue;
    } else if (bossDiff < 0) {
      continue;
    }
    const threatDiff = c.threat - best.threat;
    if (threatDiff > 0) {
      best = c;
      continue;
    } else if (threatDiff < 0) {
      continue;
    }
    if (c.distance < best.distance) {
      best = c;
    }
  }
  return best;
}

export function upgradeCost(level: number): number | null { return UPGRADE_COSTS[level] ?? null; }

export function purchaseUpgrade(save: SaveGameV1, track: keyof Omit<UpgradeState, 'weapons'>): SaveGameV1 {
  const level = save.upgrades[track] ?? 0;
  const cost = upgradeCost(level);
  if (cost === null || save.points < cost) return save;
  return { ...save, points: save.points - cost, upgrades: { ...save.upgrades, [track]: level + 1 } };
}

export function purchaseWeaponUpgrade(save: SaveGameV1, weapon: WeaponId): SaveGameV1 {
  const level = save.upgrades.weapons[weapon] ?? 0;
  const cost = upgradeCost(level);
  if (cost === null || save.points < cost) return save;
  return { ...save, points: save.points - cost, upgrades: { ...save.upgrades, weapons: { ...save.upgrades.weapons, [weapon]: level + 1 } } };
}

export function restoreInventory(inventory: InventoryState, checkpoint?: InventoryState): InventoryState {
  if (!checkpoint) return structuredClone(inventory);
  const restored = structuredClone(checkpoint);
  for (const weapon of inventory.unlocked) {
    if (restored.unlocked.includes(weapon)) continue;
    restored.unlocked.push(weapon);
    restored.ammo[weapon] = inventory.ammo[weapon];
  }
  return restored;
}

export function toggleWeaponLoadout(save: SaveGameV1, player: 0 | 1, weapon: WeaponId): SaveGameV1 {
  const inventory = save.inventories[player];
  if (!inventory.unlocked.includes(weapon)) return save;
  const selected = inventory.loadout.includes(weapon)
    ? inventory.loadout.filter((slot) => slot !== weapon)
    : [...inventory.loadout, weapon].slice(-4);
  const loadout: WeaponId[] = selected.length ? selected : ['pistol'];
  const inventories: SaveGameV1['inventories'] = [...save.inventories];
  inventories[player] = { ...inventory, loadout };
  const checkpoint = save.checkpoint;
  if (!checkpoint) return { ...save, inventories };

  const checkpointInventories: SaveGameV1['inventories'] = [...checkpoint.inventories];
  const restored = restoreInventory(inventory, checkpointInventories[player]);
  checkpointInventories[player] = { ...restored, loadout: [...loadout] };
  return { ...save, inventories, checkpoint: { ...checkpoint, inventories: checkpointInventories } };
}

export function unlockDisintegrator(save: SaveGameV1, cheat = true): SaveGameV1 {
  const inventories = save.inventories.map((inventory) => ({
    ...inventory,
    unlocked: inventory.unlocked.includes('disintegrator') ? inventory.unlocked : [...inventory.unlocked, 'disintegrator'],
    ammo: { ...inventory.ammo, disintegrator: Math.max(inventory.ammo.disintegrator, 4) },
  })) as [InventoryState, InventoryState];
  return { ...save, cheatEnabled: save.cheatEnabled || cheat, inventories };
}

export function unlockMinigun(save: SaveGameV1): SaveGameV1 {
  const inventories = save.inventories.map((inventory) => ({
    ...inventory,
    unlocked: inventory.unlocked.includes('minigun') ? inventory.unlocked : [...inventory.unlocked, 'minigun'],
    ammo: { ...inventory.ammo, minigun: Math.max(inventory.ammo.minigun, WEAPONS.minigun.magazine * 2) },
  })) as [InventoryState, InventoryState];
  return { ...save, inventories };
}

export function recordCheckpoint(save: SaveGameV1, checkpoint: CheckpointState): SaveGameV1 {
  return { ...save, checkpoint: structuredClone(checkpoint) };
}

export function clearCheckpoint(save: SaveGameV1): SaveGameV1 {
  return { ...save, checkpoint: null };
}

export function resetSave(keepSettings = true, currentSave?: SaveGameV1): SaveGameV1 {
  const fresh = createDefaultSave();
  if (keepSettings && currentSave) {
    return { ...fresh, settings: { ...currentSave.settings, bindings: { ...currentSave.settings.bindings } } };
  }
  return fresh;
}

export function phaserKey(code: string): string {
  const named: Record<string, string> = {
    Space: 'SPACE', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
    Enter: 'ENTER', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL',
    NumpadEnter: 'NUMPAD_ENTER', Numpad0: 'NUMPAD_ZERO', Numpad1: 'NUMPAD_ONE', Numpad2: 'NUMPAD_TWO',
    Numpad3: 'NUMPAD_THREE', Numpad4: 'NUMPAD_FOUR', Numpad5: 'NUMPAD_FIVE', Numpad6: 'NUMPAD_SIX',
    Numpad7: 'NUMPAD_SEVEN', Numpad8: 'NUMPAD_EIGHT', Numpad9: 'NUMPAD_NINE',
    Digit0: 'ZERO', Digit1: 'ONE', Digit2: 'TWO', Digit3: 'THREE', Digit4: 'FOUR',
    Digit5: 'FIVE', Digit6: 'SIX', Digit7: 'SEVEN', Digit8: 'EIGHT', Digit9: 'NINE',
  };
  if (named[code]) return named[code];
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  return code.toUpperCase();
}

