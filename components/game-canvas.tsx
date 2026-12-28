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
  updateSettings: (settings: SaveGameV1['settings']) => void;
}

export interface GameCanvasProps {
  missionId: MissionId;
  save: SaveGameV1;
  players: 1 | 2;
  soloRole: SpecialistId;
  difficulty: Difficulty;
  paused: boolean;
  onCheckpoint: (save: SaveGameV1) => void;
  onFinish: (outcome: MissionOutcome) => void;
}

export function GameCanvas(props: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const deployment = useRef(props);
  const controllerRef = useRef<(MissionController & { destroy: () => void }) | null>(null);

  useEffect(() => {
    deployment.current = props;
  });

  useEffect(() => {
    let disposed = false;
    void import('@/lib/phaser-mission').then(({ createMissionGame }) => {
      if (disposed || !hostRef.current) return;
      const controller = createMissionGame(hostRef.current, {
        ...deployment.current,
        onCheckpoint: (save) => { if (!disposed) deployment.current.onCheckpoint(save); },
        onFinish: (outcome) => { if (!disposed) deployment.current.onFinish(outcome); },
      });
      controllerRef.current = controller;
      if (deployment.current.paused) controller.togglePause(true);
    });
    return () => {
      disposed = true;
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.togglePause(props.paused);
  }, [props.paused]);

  useEffect(() => {
    controllerRef.current?.updateSettings(props.save.settings);
  }, [props.save.settings]);

  return <section ref={hostRef} className="game-canvas" aria-label="Extermination Protocol battlefield" />;
}

