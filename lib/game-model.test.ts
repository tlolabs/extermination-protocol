import { describe, expect, it } from 'vitest';
import {
  MISSION_ORDER, WEAPONS, clearCheckpoint, createDefaultSave, isMissionUnlocked,
  migrateSave, missionSeed, phaserKey, purchaseUpgrade, purchaseWeaponUpgrade, recordCheckpoint,
  resetSave, selectAutoTarget, selectNestSites, unlockDisintegrator, unlockMinigun, upgradeCost,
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
    expect(migrated.inventories[0].ammo.minigun).toBe(0);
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

  it('clears checkpoint and resets save cleanly while optionally preserving keybindings', () => {
    const save = createDefaultSave(55);
    const withCp = recordCheckpoint(save, {
      seed: 55, missionId: 'dead-harvest', completedObjectives: 1, teamPoints: 10,
      health: [100, 100], inventories: save.inventories,
    });
    expect(withCp.checkpoint).not.toBeNull();
    const cleared = clearCheckpoint(withCp);
    expect(cleared.checkpoint).toBeNull();

    const customized = { ...save, settings: { ...save.settings, bindings: { ...save.settings.bindings, p1Fire: 'ENTER' } } };
    const resetPreserved = resetSave(true, customized);
    expect(resetPreserved.settings.bindings.p1Fire).toBe('ENTER');
    expect(resetPreserved.points).toBe(0);

    const resetFresh = resetSave(false, customized);
    expect(resetFresh.settings.bindings.p1Fire).toBe('SPACE');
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

