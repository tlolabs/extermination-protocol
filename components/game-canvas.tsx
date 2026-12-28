import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  Crosshair,
  Hand,
  Pause,
  Radar,
  RefreshCw,
  Repeat2,
  Shield,
  Skull,
  Zap,
} from 'lucide-react';
import { missionConfig, type Deployment, type MissionOutcome } from '@/lib/campaign';
import {
  MISSIONS,
  WEAPONS,
  type CheckpointState,
  type GameSettings,
  type SaveGameV1,
  type SpecialistId,
  type WeaponId,
} from '@/lib/game-model';
import { Controls, keyLabel, movementLabel, type Point, type TouchAction } from '@/lib/controls';
import { fieldAudio } from '@/lib/field-audio';
import './mission.css';

interface Operator {
  role: SpecialistId;
  hp: number;
  max: number;
  weapon: WeaponId;
  ammo: number;
  slot: number;
  ability: number;
  revive: number;
  loadout: WeaponId[];
  pos: Point;
}
interface Hud {
  elapsed: number;
  active: boolean;
  phase: 'objectives' | 'incoming' | 'boss' | 'evac';
  score: number;
  completed: number;
  squad: [Operator, Operator];
  objectives: Point[];
  enemies: Point[];
  prompt: '' | 'revive' | 'hold' | 'clear' | 'use';
  operator: number;
  radio: string;
  boss: number;
  phaseTwo: boolean;
  warning: boolean;
  extract: number;
}

interface FieldBridge {
  pixelRatio?: number;
  config: () => string;
  read: () => string;
  send: (kind: string, data: string) => void;
  failure: (text: string) => void;
  progress: (fraction: number) => void;
  sound: (id: string) => void;
}
declare global {
  interface Window {
    strikeTeam?: FieldBridge;
  }
}

interface GameCanvasProps extends Deployment {
  save: SaveGameV1;
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  onInterrupt: () => void;
  onAbort: () => void;
  onCheckpoint: (data: CheckpointState) => void;
  onFinish: (outcome: MissionOutcome) => void;
}

export function timestamp(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

function gamepads() {
  try {
    return navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch {
    // Embedding policy can disable Gamepad access even when the API exists.
    return [];
  }
}

export function GameCanvas(props: GameCanvasProps) {
  const latest = useRef(props);
  const host = useRef<HTMLDivElement>(null);
  const [controls] = useState(() => new Controls());
  const [hud, setHud] = useState<Hud>();
  const [touch, setTouch] = useState(() => navigator.maxTouchPoints > 0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const settings = props.save.settings;

  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    controls.reset();
    if (props.paused) fieldAudio.stop();
    else host.current?.focus({ preventScroll: true });
  }, [props.paused, controls]);
  useEffect(() => {
    fieldAudio.configure(settings);
  }, [settings]);

  useEffect(() => {
    const { save, players, soloRole, missionId, difficulty } = latest.current;
    const payload = JSON.stringify(missionConfig(save, { players, soloRole, missionId, difficulty }));
    let alive = true;
    let lastSettings: GameSettings | undefined;
    let ready = false;
    // Slow mobile connections can take more than 90 seconds to fetch the
    // engine. Measure a stall, including time to first frame after download.
    let downloaded = 0;
    function timedOut() {
      if (!ready) fail('Deployment timed out. Check your connection and try again.');
    }
    let startup = window.setTimeout(timedOut, 90_000);

    function fail(text: string) {
      if (!alive) return;
      detach();
      fieldAudio.stop();
      latest.current.onInterrupt();
      setHud(undefined);
      setError(text || 'The battlefield could not load.');
    }

    const api: FieldBridge = {
      config: () => payload,
      progress: (value) => {
        if (!alive || ready || !Number.isFinite(value) || value <= downloaded) return;
        downloaded = value;
        window.clearTimeout(startup);
        startup = window.setTimeout(timedOut, 90_000);
        setProgress(Math.min(1, value));
      },
      failure: fail,
      read() {
        if (!alive) return '{"paused":true}';
        const next = latest.current.save.settings;
        const update = next === lastSettings ? undefined : next;
        lastSettings = next;
        const frame = controls.read(next.bindings, gamepads());
        if (frame.pause && ready) {
          if (latest.current.paused) latest.current.onResume();
          else latest.current.onPause();
        }
        return JSON.stringify({
          ...frame,
          paused: latest.current.paused || frame.pause,
          settings: update,
        });
      },
      sound: (id) => {
        if (alive) fieldAudio.cue(id);
      },
      send(kind, data) {
        if (!alive) return;
        switch (kind) {
          case 'ready':
          case 'hud':
            if (!ready) {
              ready = true;
              window.clearTimeout(startup);
            }
            setHud(JSON.parse(data) as Hud);
            break;
          case 'checkpoint':
            latest.current.onCheckpoint(JSON.parse(data) as CheckpointState);
            break;
          case 'result':
            alive = false;
            fieldAudio.stop();
            latest.current.onFinish(JSON.parse(data) as MissionOutcome);
            break;
        }
      },
    };
    window.strikeTeam = api;
    // An isolated, same-origin Web export owns the lifetime of the WebAssembly
    // heap and WebGL context. Input and focus stay in this document.
    const frame = document.createElement('iframe');
    frame.src = './engine/mission.html';
    frame.title = 'Extermination Protocol battlefield';
    frame.tabIndex = -1;
    frame.onerror = () => fail('Could not open the battlefield.');

    function keyboard(event: KeyboardEvent) {
      if (!alive || !ready || latest.current.paused) return;
      if (event.type === 'keydown') {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('button,input,a,select,textarea')
        )
          return;
      }
      controls.key(event, latest.current.save.settings.bindings);
    }
    function reset() {
      controls.reset();
      if (alive && ready && !latest.current.paused) latest.current.onPause();
    }
    function visibility() {
      if (document.hidden) reset();
    }
    function detach() {
      alive = false;
      controls.reset();
      window.clearTimeout(startup);
      if (window.strikeTeam === api) delete window.strikeTeam;
      frame.onerror = null;
      frame.remove();
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('keyup', keyboard);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', visibility);
    }
    window.addEventListener('keydown', keyboard);
    window.addEventListener('keyup', keyboard);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', visibility);
    host.current?.appendChild(frame);
    return detach;
  }, [attempt, controls]);

  const pointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    controls.pointAt([
      (event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height,
    ]);
  };
  const release = () => {
    controls.release('mouse');
    controls.pointAt();
  };
  const mission = MISSIONS[props.missionId];
  return (
    <section
      className={`game-canvas ${touch ? 'touch' : ''}`}
      aria-label="Extermination Protocol battlefield"
    >
      <div
        className="field-viewport"
        ref={host}
        tabIndex={-1}
        onPointerDown={(event) => {
          if (event.pointerType === 'touch') {
            setTouch(true);
            return;
          }
          if (!hud || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          controls.press('mouse');
          pointer(event);
        }}
        onPointerMove={(event) => {
          if (controls.held.has('mouse')) pointer(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      />
      <div className="field-shade" />
      {error || !hud ? (
        <div className="deploying">
          <div>
            <img className="crest" src="./insignia.svg" alt="" />
            <span className="eyebrow">{mission.operation}</span>
            <h2>{error ? 'Deployment interrupted' : mission.name}</h2>
            {error ? (
              <p role="alert">{error}</p>
            ) : (
              <>
                <progress aria-label="Loading mission" value={progress || undefined} max="1" />
                <output>
                  {progress >= 1
                    ? 'Preparing the battlefield…'
                    : `Loading mission ${Math.round(progress * 100)}%`}
                </output>
              </>
            )}
            <div className="action-row">
              {error && (
                <button
                  className="primary-action"
                  onClick={() => {
                    fieldAudio.start(settings);
                    setError('');
                    setHud(undefined);
                    setProgress(0);
                    setAttempt((value) => value + 1);
                  }}
                >
                  <RefreshCw size={17} /> Retry
                </button>
              )}
              <button className="secondary-action" onClick={props.onAbort}>
                <ArrowLeft size={17} /> Back to menu
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <FieldHud status={hud} options={props} touch={touch} />
          <button
            className="icon-action pause-trigger"
            aria-label="Pause mission"
            onClick={props.onPause}
          >
            <Pause size={20} fill="currentColor" />
          </button>
          {touch && !props.paused && <TouchPad controls={controls} player={hud.squad[0]} />}
        </>
      )}
    </section>
  );
}

function FieldHud({
  status,
  options,
  touch,
}: {
  status: Hud;
  options: GameCanvasProps;
  touch: boolean;
}) {
  const { squad, phase, prompt, warning } = status;
  const { bindings: keys } = options.save.settings;
  const mission = MISSIONS[options.missionId];
  const objective = {
    objectives: mission.objective,
    incoming: 'Boss incoming',
    boss: 'Eliminate ' + mission.boss.name,
    evac: 'Hold the helipad',
  }[phase];
  const use =
    status.operator === 1
      ? keyLabel(keys.p2Revive)
      : touch
        ? 'the hand button'
        : keyLabel(keys.p1Revive);
  const instruction = {
    '': '',
    revive:
      squad[0].hp === 0 && options.players === 1
        ? 'Partner moving to revive you'
        : 'Hold ' + (squad[0].hp > 0 ? use : keyLabel(keys.p2Revive)) + ' to revive',
    hold: 'Stay in the circle',
    clear: 'Clear nearby infected',
    use: 'Hold ' + use + ' to shut down',
  }[prompt];
  const message = !status.active
    ? touch
      ? 'Drag the stick to move · Hold the crosshair to fire'
      : `Move with ${movementLabel(keys, 'p1')}  ·  Hold ${keyLabel(keys.p1Fire)} to fire`
    : warning
      ? 'Minigun charging · Dodge the line'
      : instruction || status.radio;
  return (
    <div className="hud">
      <div className="mission-info">
        <div className="eyebrow">
          <Radar size={16} /> {mission.name} <i /> {timestamp(status.elapsed)} <i /> <Skull size={14} />
          {status.score}
        </div>
        <h2>
          {objective}
          {phase === 'objectives' && <b>{status.completed}/3</b>}
        </h2>
        {phase === 'evac' && <progress aria-label="Extraction" value={status.extract} max={1} />}
      </div>
      {phase === 'boss' && (
        <div className="boss-health">
          <span>
            {mission.boss.name} · {status.phaseTwo ? mission.boss.phaseTwoName : 'Minigun sweep'}
          </span>
          <progress aria-label="Boss health" value={status.boss} max={1} />
        </div>
      )}
      <svg className="radar" viewBox="0 0 100 60" aria-label="Tactical map" role="img">
        <path d="M2 30 50 2 98 30 50 58Z" stroke="#9eb6b8" strokeWidth=".75" fill="#08171bce" />
        <path d="M26 16 74 44 M26 44 74 16" stroke="#adcdd335" strokeWidth="3" />
        {status.enemies.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1" fill="#fe6748" />
        ))}
        {status.objectives.map(([x, y], i) => (
          <path
            key={i}
            d={`M${x} ${y - 3}l3 3 -3 3 -3 -3Z`}
            fill={phase === 'evac' ? '#4af4d9' : '#ffc361'}
            stroke="#222"
            strokeWidth=".5"
          />
        ))}
        {squad.map(({ pos }, i) => (
          <circle
            key={i}
            cx={pos[0]}
            cy={pos[1]}
            r="2.2"
            fill={i ? '#51fcd9' : 'white'}
            stroke="#0d1415"
            strokeWidth=".6"
          />
        ))}
      </svg>
      <div className="squad-vitals">
        {squad.map((player, i) => (
          <div key={i} className="vitals">
            <div className="call-sign">
              {options.players === 1 && i ? 'AI' : 'P' + (i + 1)} <b>{player.role}</b>
            </div>
            <div className="meter">
              <strong>{player.hp ? player.hp + ' HP' : 'DOWN'}</strong>
              <progress aria-label={`P${i + 1} health`} max={player.max} value={player.hp} />
            </div>
            <div className="weapon-count">
              <b>{WEAPONS[player.weapon].shortName}</b> {player.weapon === 'pistol' ? '∞' : player.ammo}
            </div>
            <div className="ability-time">
              <Zap size={14} />
              {player.ability ? player.ability + 's' : 'Ready'}
            </div>
          </div>
        ))}
      </div>
      {message && <output className={`radio ${warning ? 'alert' : ''}`}>{message}</output>}
      {!touch && (
        <div className="legend">
          <span>
            <kbd>{keyLabel(keys.p1Fire)}</kbd> Fire
          </span>
          <span>
            <kbd>{keyLabel(keys.p1Ability)}</kbd> {squad[0].role === 'heavy' ? 'Turret' : 'Cloak'}
          </span>
          <span>
            <kbd>{keyLabel(keys.p1Revive)}</kbd> Interact
          </span>
          <span>
            <kbd>1–4</kbd> Weapons
          </span>
          <span>
            <kbd>Esc</kbd> Pause
          </span>
        </div>
      )}
    </div>
  );
}

function TouchPad({ controls, player }: { controls: Controls; player: Operator }) {
  const knob = useRef<HTMLDivElement>(null);
  const origin = useRef<number | null>(null);
  const steer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== origin.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width * 0.5) / (rect.width * 0.34);
    const y = (event.clientY - rect.top - rect.height * 0.5) / (rect.height * 0.34);
    const divisor = Math.max(1, Math.hypot(x, y));
    controls.move([x / divisor, y / divisor]);
    if (knob.current)
      knob.current.style.transform = `translate(${(x / divisor) * 78}%,${(y / divisor) * 78}%)`;
  };
  const reset = (event: ReactPointerEvent) => {
    if (event.pointerId !== origin.current) return;
    origin.current = null;
    controls.move([0, 0]);
    if (knob.current) knob.current.style.transform = '';
  };
  const padButton = (action: TouchAction, name: string, icon: React.ReactNode) => {
    const release = () => {
      controls.release(action);
    };
    return (
      <button
        className={`trigger ${action}`}
        aria-label={name}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          controls.press(action);
        }}
        onPointerCancel={release}
        onPointerUp={release}
        onLostPointerCapture={release}
      >
        {icon}
      </button>
    );
  };
  return (
    <>
      <div
        className="joystick"
        role="application"
        aria-label="Move"
        onPointerDown={(event) => {
          if (origin.current !== null) return;
          origin.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          steer(event);
        }}
        onPointerMove={steer}
        onPointerUp={reset}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
      >
        <div ref={knob} />
      </div>
      <div className="triggers">
        {padButton('ability', 'Specialist ability', player.ability > 0 ? player.ability : <Shield />)}
        {padButton('use', 'Interact or revive', <Hand />)}
        {padButton('cycle', 'Switch weapon', <Repeat2 />)}
        {padButton('fire', 'Fire', <Crosshair size={34} />)}
      </div>
    </>
  );
}
