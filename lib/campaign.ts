import {
  MISSIONS,
  WEAPONS,
  restoreInventory,
  selectNestSites,
  unlockDisintegrator,
  unlockMinigun,
  type Difficulty,
  type MissionId,
  type SaveGameV1,
  type SpecialistId,
} from './game-model';

export interface Deployment {
  missionId: MissionId;
  players: 1 | 2;
  soloRole: SpecialistId;
  difficulty: Difficulty;
}

export interface MissionOutcome {
  missionId: MissionId;
  score: number;
  kills: [number, number];
  revives: [number, number];
  accuracy: [number, number];
  inventories: SaveGameV1['inventories'];
  elapsed: number;
  won: boolean;
}

export function missionConfig(save: SaveGameV1, options: Deployment) {
  const id = options.missionId;
  const mission = MISSIONS[id];
  const seed = save.missionSeeds[id];
  const sites = selectNestSites(seed, mission.objectiveCount, mission.siteCount);
  const cp = save.checkpoint?.missionId === id && save.checkpoint.seed === seed ? save.checkpoint : null;
  const completed =
    cp?.completedSites ?? sites.slice(0, cp?.completedObjectives ?? cp?.destroyedNests ?? 0);
  const inventories = save.inventories.map((gear, i) => restoreInventory(gear, cp?.inventories[i]));
  return {
    ...options,
    seed,
    sites,
    completed,
    inventories,
    score: cp?.teamPoints ?? 0,
    health: cp?.health ?? [300, 300],
    settings: save.settings,
    upgrades: save.upgrades,
  };
}

// Bank a run once. A defeat keeps completed sites and unlocks, refunds spent
// ammunition and clears carried points so repeated retries cannot bank them again.
export function creditMission(save: SaveGameV1, result: MissionOutcome): SaveGameV1 {
  const { missionId, score, won } = result;
  const inventories = structuredClone(result.inventories);
  if (!won) {
    inventories.forEach((gear, index) => {
      const before = save.inventories[index];
      for (const id of gear.unlocked) {
        gear.ammo[id] = before.unlocked.includes(id) ? before.ammo[id] : WEAPONS[id].magazine;
      }
    });
  }
  const cp = save.checkpoint;
  const next: SaveGameV1 = {
    ...save,
    inventories,
    points: save.points + score,
    lifetimeKills: save.lifetimeKills + score,
    bestMissionScore: Math.max(save.bestMissionScore, score),
    clears: save.clears + Number(won),
    checkpoint:
      cp?.missionId !== missionId
        ? cp
        : won
          ? null
          : { ...cp, teamPoints: 0, inventories: structuredClone(inventories) },
  };
  if (!won) return next;
  if (!save.completedMissions.includes(missionId)) {
    next.completedMissions = [...save.completedMissions, missionId];
    if (missionId === 'dead-harvest') return unlockDisintegrator(next, false);
    if (missionId === 'zero-hour') return unlockMinigun(next);
  } else {
    for (const gear of inventories) {
      if (missionId === 'dead-harvest') gear.ammo.disintegrator += 4;
      if (missionId === 'zero-hour') gear.ammo.minigun += WEAPONS.minigun.magazine;
    }
  }
  return next;
}
