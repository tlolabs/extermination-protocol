import { describe, expect, it } from 'vitest';
import {
  MISSION_ORDER, WEAPONS, collectWeapon, usableSlot, clearCheckpoint, createDefaultSave, isMissionUnlocked,
  migrateSave, missionSeed, phaserKey, purchaseUpgrade, purchaseWeaponUpgrade, recordCheckpoint,
  resetSave, restoreInventory, selectAutoTarget, selectNestSites, toggleWeaponLoadout, unlockDisintegrator, unlockMinigun, upgradeCost,
} from './game-model';

describe('game model', () => {
  it('selects the same unique nest sites for the same seed', () => {
    const first = selectNestSites(81023);
    expect(first).toEqual(selectNestSites(81023));
    expect(new Set(first).size).toBe(3);
  });

  it('prioritizes a visible boss, then threat and distance', () => {
    expect(selectAutoTarget([
      { id: 'near', distance: 20, threat: 1, lineOfSight: true },
      { id: 'boss', distance: 180, threat: 1, lineOfSight: true, boss: true },
      { id: 'hidden', distance: 2, threat: 9, lineOfSight: false },
    ], 200)?.id).toBe('boss');

    expect(selectAutoTarget([
      { id: 'weak_close', distance: 30, threat: 1, lineOfSight: true },
      { id: 'strong_far', distance: 120, threat: 5, lineOfSight: true },
    ], 150)?.id).toBe('strong_far');

    expect(selectAutoTarget([
      { id: 'threat_far', distance: 80, threat: 3, lineOfSight: true },
      { id: 'threat_near', distance: 40, threat: 3, lineOfSight: true },
    ], 100)?.id).toBe('threat_near');

    expect(selectAutoTarget([
      { id: 'out_of_range', distance: 250, threat: 10, lineOfSight: true, boss: true },
    ], 200)).toBeNull();
  });

  it('uses the intended upgrade price ladder and refuses unaffordable purchases', () => {
    expect([0, 1, 2, 3].map(upgradeCost)).toEqual([25, 50, 100, null]);
    const save = createDefaultSave(1);
    expect(purchaseUpgrade(save, 'health')).toBe(save);
    const rich = { ...save, points: 25 };
    expect(purchaseUpgrade(rich, 'health').upgrades.health).toBe(1);
    expect(purchaseWeaponUpgrade(rich, 'rifle').upgrades.weapons.rifle).toBe(1);
  });

  it('persists the cheat unlock and initial charge for both soldiers', () => {
    const unlocked = unlockDisintegrator(createDefaultSave(2));
    expect(unlocked.cheatEnabled).toBe(true);
    expect(unlocked.inventories.every((inventory) => inventory.unlocked.includes('disintegrator'))).toBe(true);
    expect(unlocked.inventories[0].ammo.disintegrator).toBe(4);
  });

  it('clones checkpoints and recovers malformed saves', () => {
    const save = createDefaultSave(3);
    const checkpoint = { seed: 3, destroyedNests: 1, teamPoints: 12, health: [80, 60] as [number, number], inventories: structuredClone(save.inventories) };
    const stored = recordCheckpoint(save, checkpoint);
    checkpoint.health[0] = 1;
    expect(stored.checkpoint?.health[0]).toBe(80);
    expect(migrateSave({ version: 99 }).version).toBe(1);
    expect(migrateSave({ ...save, settings: { ...save.settings, bindings: { p1Fire: 'F' } } }).settings.bindings.p1Fire).toBe('F');
  });

  it('unlocks the three campaign missions in order with stable per-mission seeds', () => {
    const save = createDefaultSave(404);
    expect(MISSION_ORDER).toEqual(['dead-harvest', 'broken-convoy', 'zero-hour']);
    expect(isMissionUnlocked(save, 'dead-harvest')).toBe(true);
    expect(isMissionUnlocked(save, 'broken-convoy')).toBe(false);
    const countrysideClear = { ...save, completedMissions: ['dead-harvest'] } as typeof save;
    expect(isMissionUnlocked(countrysideClear, 'broken-convoy')).toBe(true);
    expect(save.missionSeeds['zero-hour']).toBe(missionSeed(404, 'zero-hour'));
    expect(new Set(Object.values(save.missionSeeds)).size).toBe(3);
  });

  it('reserves the eight-barrel minigun for the final campaign reward', () => {
    const save = createDefaultSave(9);
    expect(save.inventories[0].unlocked).not.toContain('minigun');
    const rewarded = unlockMinigun(save);
    expect(rewarded.inventories.every((inventory) => inventory.unlocked.includes('minigun'))).toBe(true);
    expect(rewarded.inventories[0].ammo.minigun).toBe(WEAPONS.minigun.magazine * 2);
  });

  it('migrates countryside checkpoints into the campaign checkpoint format', () => {
    const save = createDefaultSave(33);
    const migrated = migrateSave({ ...save, missionSeeds: undefined, completedMissions: undefined, checkpoint: { seed: 33, destroyedNests: 2, teamPoints: 14, health: [90, 80], inventories: save.inventories } });
    expect(migrated.checkpoint?.missionId).toBe('dead-harvest');
    expect(migrated.checkpoint?.completedObjectives).toBe(2);
    expect(migrated.missionSeeds['dead-harvest']).toBe(migrated.checkpoint?.seed);
    expect(migrated.missionSeeds['broken-convoy']).toBe(missionSeed(33, 'broken-convoy'));
    expect(migrated.inventories[0].ammo.minigun).toBe(0);
  });

  it('reconciles a previously migrated legacy save with its checkpoint seed', () => {
    const save = { ...createDefaultSave(33), missionSeeds: createDefaultSave(9001).missionSeeds };
    const checkpoint = { seed: 33, destroyedNests: 2, teamPoints: 14, health: [90, 80], inventories: save.inventories };
    expect(save.missionSeeds['dead-harvest']).not.toBe(checkpoint.seed);

    const migrated = migrateSave({ ...save, checkpoint });
    expect(migrated.missionSeeds['dead-harvest']).toBe(checkpoint.seed);
    expect(migrated.missionSeeds['broken-convoy']).toBe(save.missionSeeds['broken-convoy']);
    expect(migrated.checkpoint?.completedObjectives).toBe(2);
    expect(migrateSave(migrated)).toEqual(migrated);
  });

  it('restores the exact completed sites and ignores sites outside the mission layout', () => {
    const save = createDefaultSave(42);
    const seed = save.missionSeeds['dead-harvest'];
    const site = selectNestSites(seed)[2];
    const stored = recordCheckpoint(save, {
      missionId: 'dead-harvest', seed, completedObjectives: 3, completedSites: [site, 100, site],
      teamPoints: 10, health: [90, 80], inventories: save.inventories,
    });

    const resumed = migrateSave(JSON.parse(JSON.stringify(stored)));
    expect(resumed.checkpoint?.completedSites).toEqual([site]);
    expect(resumed.checkpoint?.completedObjectives).toBe(1);
    expect(resumed.checkpoint?.destroyedNests).toBe(1);
  });

  it('sanitizes corrupted, NaN, and negative values during save migration', () => {
    const corrupt = {
      version: 1,
      points: -50,
      lifetimeKills: NaN,
      settings: {
        soundVolume: NaN,
        musicVolume: 999,
        aimAssist: -2,
        uiScale: 'huge',
      },
      inventories: [
        { unlocked: ['nonexistent'], loadout: [], ammo: { pistol: NaN } },
        { unlocked: [], loadout: ['minigun'], ammo: {} },
      ],
    };
    const cleaned = migrateSave(corrupt);
    expect(cleaned.points).toBe(0);
    expect(cleaned.lifetimeKills).toBe(0);
    expect(cleaned.settings.soundVolume).toBe(0.45); // default fallback
    expect(cleaned.settings.musicVolume).toBe(1); // clamped to 1
    expect(cleaned.settings.aimAssist).toBe(0.5); // clamped to min
    expect(cleaned.settings.uiScale).toBe(1); // default fallback
    expect(cleaned.inventories[0].unlocked).toContain('pistol');
    expect(cleaned.inventories[0].loadout).toEqual(['pistol']);
    expect(cleaned.inventories[0].ammo.pistol).toBe(999);
  });

  it('repairs malformed saved bindings and keeps well-formed custom values', () => {
    const save = createDefaultSave(44);
    const migrated = migrateSave({
      ...save,
      settings: { bindings: { p1Fire: null, p1Revive: ' ', p2Up: 38, p2Fire: ' f ' } },
    });

    expect(migrated.settings.bindings).toEqual({ ...save.settings.bindings, p2Fire: 'F' });
  });

  it('normalizes saved upgrade tiers before they can affect purchases or combat', () => {
    const save = createDefaultSave(45);
    const migrated = migrateSave({
      ...save,
      points: 100,
      upgrades: {
        health: '1', speed: 1.7, armor: -4, revive: NaN, turret: 99, camouflage: 2,
        weapons: { rifle: '0', shotgun: 2, minigun: Infinity },
      },
    });

    expect(migrated.upgrades).toEqual({
      ...save.upgrades, speed: 1, turret: 3, camouflage: 2, weapons: { ...save.upgrades.weapons, shotgun: 2 },
    });
    const armor = purchaseUpgrade(migrated, 'armor');
    const rifle = purchaseWeaponUpgrade(migrated, 'rifle');
    expect([armor.points, armor.upgrades.armor]).toEqual([75, 1]);
    expect([rifle.points, rifle.upgrades.weapons.rifle]).toEqual([75, 1]);
  });

  it('repairs invalid checkpoint inventories without discarding campaign progress', () => {
    const save = createDefaultSave(55);
    const migrated = migrateSave({
      ...save,
      points: 42,
      completedMissions: ['dead-harvest', 'constructor', 'dead-harvest'],
      inventories: { broken: true },
      checkpoint: {
        seed: save.missionSeeds['dead-harvest'], completedObjectives: 1,
        inventories: [{ unlocked: ['rifle', 'toString'], loadout: ['shotgun', 'rifle', 'rifle'], ammo: { rifle: 0 } }],
      },
    });

    expect(migrated.points).toBe(42);
    expect(migrated.completedMissions).toEqual(['dead-harvest']);
    expect(migrated.inventories).toEqual(save.inventories);
    expect(migrated.checkpoint?.inventories[0]).toMatchObject({
      unlocked: ['pistol', 'rifle'], loadout: ['rifle'], ammo: { rifle: 0 },
    });
    expect(migrated.checkpoint?.inventories[1]).toEqual(save.inventories[1]);
  });

  it('applies armory changes to a resumed loadout while keeping checkpoint ammunition', () => {
    const save = createDefaultSave(63);
    save.inventories[0].unlocked.push('shotgun', 'sniper', 'rocket');
    save.inventories[0].loadout.push('shotgun', 'sniper');
    const checkpointInventories = structuredClone(save.inventories);
    checkpointInventories[0].unlocked = ['pistol', 'rifle', 'flamethrower'];
    checkpointInventories[0].loadout = ['pistol', 'flamethrower'];
    checkpointInventories[0].ammo.rifle = 7;
    const withCheckpoint = recordCheckpoint(save, {
      missionId: 'dead-harvest', seed: save.missionSeeds['dead-harvest'], completedObjectives: 1,
      teamPoints: 4, health: [80, 80], inventories: checkpointInventories,
    });

    const equipped = toggleWeaponLoadout(withCheckpoint, 0, 'rocket');
    const loadout = ['rifle', 'shotgun', 'sniper', 'rocket'];
    expect(equipped.inventories[0].loadout).toEqual(loadout);
    expect(equipped.checkpoint?.inventories[0].loadout).toEqual(loadout);
    const authorized = unlockDisintegrator(equipped);
    const resumed = restoreInventory(authorized.inventories[0], authorized.checkpoint?.inventories[0]);
    expect(resumed.unlocked).toContain('flamethrower');
    expect(resumed.unlocked).toContain('disintegrator');
    expect(resumed.ammo.rifle).toBe(7);
    expect(resumed.ammo.disintegrator).toBe(4);
  });

  it('clears checkpoint and resets progress while optionally preserving settings', () => {
    const save = createDefaultSave(55);
    const withCp = recordCheckpoint(save, {
      seed: 55, missionId: 'dead-harvest', completedObjectives: 1, teamPoints: 10,
      health: [100, 100], inventories: save.inventories,
    });
    expect(withCp.checkpoint).not.toBeNull();
    const cleared = clearCheckpoint(withCp);
    expect(cleared.checkpoint).toBeNull();

    const customized = { ...save, settings: { ...save.settings, flashes: false, bindings: { ...save.settings.bindings, p1Fire: 'ENTER' } } };
    const resetPreserved = resetSave(true, customized);
    expect(resetPreserved.settings).toEqual(customized.settings);
    expect(resetPreserved.settings.bindings).not.toBe(customized.settings.bindings);
    expect(resetPreserved.points).toBe(0);

    const resetFresh = resetSave(false, customized);
    expect(resetFresh.settings.bindings.p1Fire).toBe('SPACE');
    expect(resetFresh.settings.flashes).toBe(true);
  });

  it('maps keyboard codes to Phaser-compatible key names including digit rows and special keys', () => {
    expect(phaserKey('Space')).toBe('SPACE');
    expect(phaserKey('KeyW')).toBe('W');
    expect(phaserKey('Digit1')).toBe('ONE');
    expect(phaserKey('Digit9')).toBe('NINE');
    expect(phaserKey('Digit0')).toBe('ZERO');
    expect(phaserKey('ArrowUp')).toBe('UP');
    expect(phaserKey('ShiftLeft')).toBe('SHIFT');
    expect(phaserKey('NumpadEnter')).toBe('NUMPAD_ENTER');
    expect(phaserKey('Tab')).toBe('TAB');
  });
});


describe('field inventory and recovery', () => {
  it('falls back to the pistol without changing a spent loadout and switches back on resupply', () => {
    const gear = createDefaultSave().inventories[0];
    gear.unlocked.push('sniper');
    gear.loadout = ['rifle', 'sniper'];
    gear.ammo.rifle = 0;
    expect(usableSlot(gear, 0)).toBe(1);
    gear.ammo.sniper = 0;
    expect(usableSlot(gear, 0)).toBe(-1);
    expect(gear.loadout).toEqual(['rifle', 'sniper']);
    gear.ammo.rifle = 3;
    expect(usableSlot(gear, -1)).toBe(0);
  });

  it('does not duplicate a weapon slot when two of the same weapon drop', () => {
    const gear = createDefaultSave().inventories[0];
    const ammo = gear.ammo.shotgun;
    collectWeapon(gear, 'shotgun');
    collectWeapon(gear, 'shotgun');
    expect(gear.loadout).toEqual(['pistol', 'rifle', 'shotgun']);
    expect(gear.unlocked).toEqual(gear.loadout);
    expect(gear.ammo.shotgun).toBe(ammo + 2 * WEAPONS.shotgun.magazine);
  });

  it('ignores impossible checkpoints instead of starting a fresh mission with stale health or score', () => {
    const save = createDefaultSave(1);
    const checkpoint = { seed: 42, teamPoints: 150, health: [2, 1], completedSites: [99] };
    expect(migrateSave({ ...save, checkpoint })).toEqual(save);
    expect(migrateSave({ ...save, checkpoint: { ...checkpoint, missionId: 'wrong', completedSites: [5] } })).toEqual(save);
  });
});
