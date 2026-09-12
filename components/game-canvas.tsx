'use client';

import { useEffect, useRef } from 'react';
import type { Difficulty, MissionId, SaveGameV1, SpecialistId } from '@/lib/game-model';

export interface MissionOutcome {
  missionId: MissionId;
  score: number;
  kills: [number, number];
  revives: [number, number];
  accuracy: [number, number];
  inventories: SaveGameV1['inventories'];
  won: boolean;
}

export interface GameCanvasProps {
  missionId: MissionId;
  save: SaveGameV1;
  players: 1 | 2;
  soloRole: SpecialistId;
  difficulty: Difficulty;
  onCheckpoint: (save: SaveGameV1) => void;
  onFinish: (outcome: MissionOutcome) => void;
}

export function GameCanvas(props: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const deployment = useRef(props);

  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    void import('@/lib/phaser-mission').then(({ createMissionGame }) => {
      if (disposed || !hostRef.current) return;
      destroy = createMissionGame(hostRef.current, deployment.current);
    });
    return () => { disposed = true; destroy?.(); };
  }, []); // Mission props are deployment-time snapshots.

  return <div ref={hostRef} className="game-canvas" aria-label="Extermination Protocol battlefield" />;
}
