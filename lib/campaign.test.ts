import { describe, it, expect } from 'vitest';
import { createDefaultSave, migrateSave, selectNestSites } from './game-model';
import { creditMission, missionConfig, type Deployment, type MissionOutcome } from './campaign';

const options: Deployment = {
  missionId: 'dead-harvest',
  players: 1,
  soloRole: 'scout',
  difficulty: 'normal',
};
const initial = createDefaultSave(12);
const result: MissionOutcome = {
  missionId: options.missionId,
  score: 24,
  won: true,
  kills: [15, 9],
  revives: [1, 0],
  accuracy: [96, 95],
  inventories: initial.inventories,
  elapsed: 54,
};
describe('web campaign', () => {
  it('deploys the exact completed sites from a legacy save', () => {
    const save = migrateSave({ ...initial, checkpoint: { seed: 12, destroyedNests: 2, teamPoints: 8 } });
    const config = missionConfig(save, options);
    expect(config.completed).toEqual(selectNestSites(12).slice(0, 2));
    expect(config.score).toBe(8);
    expect(missionConfig(save, { ...options, missionId: 'broken-convoy' }).completed).toEqual([]);
  });
  it('banks defeats once and restores loadout ammo while keeping progress', () => {
    const save = migrateSave({ ...initial, checkpoint: { seed: 12, destroyedNests: 2, teamPoints: 8 } });
    const lost = structuredClone(result);
    lost.inventories[0].ammo.rifle = 5;
    lost.won = false;
    const next = creditMission(save, lost);
    expect(next.points).toBe(24);
    expect(next.inventories[0].ammo.rifle).toBe(180);
    expect(next.checkpoint?.teamPoints).toBe(0);
    expect(next.checkpoint?.completedObjectives).toBe(2);
    expect(lost.inventories[0].ammo.rifle).toBe(5);
  });
  it('rewards first and repeat campaign clears without duplicating unlocks', () => {
    const once = creditMission(initial, result);
    const twice = creditMission(once, { ...result, inventories: once.inventories });
    expect(twice.completedMissions).toEqual(['dead-harvest']);
    expect(twice.inventories[0].ammo.disintegrator).toBe(8);
    expect(once.inventories[0].ammo.disintegrator).toBe(4);
    expect(twice.clears).toBe(2);
  });
});
