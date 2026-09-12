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

export interface MissionController {
  togglePause: (force?: boolean) => void;
}

export interface GameCanvasProps {
  missionId: MissionId;
  save: SaveGameV1;
  players: 1 | 2;
  soloRole: SpecialistId;
  difficulty: Difficulty;
  onCheckpoint: (save: SaveGameV1) => void;
  onFinish: (outcome: MissionOutcome) => void;
  onPauseToggle?: (paused: boolean) => void;
  onReady?: (controller: MissionController) => void;
}

export function GameCanvas(props: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const deployment = useRef(props);

  useEffect(() => {
    deployment.current = props;
  });

  useEffect(() => {
    let disposed = false;
    let controller: { destroy: () => void; togglePause: (force?: boolean) => void } | undefined;
    void import('@/lib/phaser-mission').then(({ createMissionGame }) => {
      if (disposed || !hostRef.current) return;
      controller = createMissionGame(hostRef.current, deployment.current);
      deployment.current.onReady?.({ togglePause: controller.togglePause });
    });
    return () => { disposed = true; controller?.destroy(); };
  }, []); // Mission props are deployment-time snapshots.

  return <section ref={hostRef} className="game-canvas" aria-label="Extermination Protocol battlefield" />;
}

