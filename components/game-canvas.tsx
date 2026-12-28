'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { FieldInput, stickVector, type TouchAction } from '@/lib/controls';
import type {
  Difficulty,
  MissionId,
  SaveGameV1,
  SpecialistId,
} from '@/lib/game-model';
import type { MissionGameController } from '@/lib/phaser-mission';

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
  paused: boolean;
  onCheckpoint: (save: SaveGameV1) => void;
  onFinish: (outcome: MissionOutcome) => void;
  onLoadError: () => void;
}

export function GameCanvas(props: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const deployment = useRef(props);
  const controllerRef = useRef<MissionGameController | null>(null);
  const [controls] = useState(() => new FieldInput());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    deployment.current = props;
  });

  useEffect(() => {
    let disposed = false;
    void import('@/lib/phaser-mission')
      .then(({ createMissionGame }) => {
        if (disposed || !hostRef.current) return;
        const controller = createMissionGame(
          hostRef.current,
          {
            ...deployment.current,
            onCheckpoint: (save) => {
              if (!disposed) deployment.current.onCheckpoint(save);
            },
            onFinish: (outcome) => {
              if (!disposed) deployment.current.onFinish(outcome);
            },
          },
          controls,
        );
        controllerRef.current = controller;
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        console.error('Mission failed to load', error);
        deployment.current.onLoadError();
      });
    return () => {
      disposed = true;
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, [controls]);

  useEffect(() => {
    controllerRef.current?.togglePause(props.paused);
    if (props.paused) return;
    hostRef.current?.focus({ preventScroll: true });
    const keyboard = (event: KeyboardEvent) =>
      controls.keyboard(event, deployment.current.save.settings.bindings);
    window.addEventListener('keydown', keyboard);
    window.addEventListener('keyup', keyboard);
    return () => {
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('keyup', keyboard);
      controls.clear();
    };
  }, [controls, props.paused]);

  useEffect(() => {
    controllerRef.current?.updateSettings(props.save.settings);
  }, [props.save.settings]);

  const press = (event: PointerEvent, action: TouchAction) => {
    if (props.paused || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    controls.press(String(event.pointerId), action);
  };
  const release = (event: PointerEvent) =>
    controls.release(String(event.pointerId));

  return (
    <>
      <section
        ref={hostRef}
        className="game-canvas"
        aria-label="Extermination Protocol battlefield"
        tabIndex={-1}
        onPointerDown={(event) => press(event, 'fire')}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      />
      {loading && (
        <output className="mission-loading">Loading battlefield…</output>
      )}
      {!props.paused && (
        <div className="touch-controls">
          <MoveStick controls={controls} />
          <div className="touch-actions">
            {(['cycle', 'ability', 'interact', 'fire'] as const).map(
              (action) => (
                <button
                  type="button"
                  key={action}
                  aria-label={
                    {
                      fire: 'Fire',
                      ability: 'Specialist ability',
                      interact: 'Revive or interact',
                      cycle: 'Next weapon',
                    }[action]
                  }
                  onPointerDown={(event) => press(event, action)}
                  onPointerUp={release}
                  onPointerCancel={release}
                  onLostPointerCapture={release}
                  onClick={(event) => {
                    if (event.detail === 0) {
                      controls.press('activate', action);
                      controls.release('activate');
                    }
                  }}
                >
                  {action === 'cycle'
                    ? 'Swap'
                    : action === 'interact'
                      ? 'Use'
                      : action}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </>
  );
}

function MoveStick({ controls }: { controls: FieldInput }) {
  const pointer = useRef<number | null>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    const { left, top, width } = event.currentTarget.getBoundingClientRect();
    const radius = width / 2;
    const stick = stickVector(
      event.clientX - left - radius,
      event.clientY - top - radius,
      radius * 0.65,
    );
    controls.move(stick);
    event.currentTarget.style.setProperty(
      '--x',
      stick.x * radius * 0.55 + 'px',
    );
    event.currentTarget.style.setProperty(
      '--y',
      stick.y * radius * 0.55 + 'px',
    );
  };
  const reset = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    controls.move({ x: 0, y: 0 });
    event.currentTarget.style.removeProperty('--x');
    event.currentTarget.style.removeProperty('--y');
  };
  return (
    <div
      className="move-stick"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (pointer.current !== null) return;
        event.preventDefault();
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={reset}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    />
  );
}
