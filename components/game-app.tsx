import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  ChevronsRight,
  CircleHelp,
  Crosshair,
  Gamepad2,
  Keyboard,
  LockKeyhole,
  Maximize,
  Minimize,
  Package,
  Radar,
  RotateCcw,
  Settings,
  Share2,
  Shield,
  Skull,
  Smartphone,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { GameCanvas, timestamp } from './game-canvas';
import { SettingsPanel } from './settings';
import {
  MISSIONS,
  MISSION_ORDER,
  WEAPONS,
  clearCheckpoint,
  createDefaultSave,
  isMissionUnlocked,
  migrateSave,
  purchaseUpgrade,
  purchaseWeaponUpgrade,
  recordCheckpoint,
  toggleWeaponLoadout,
  unlockDisintegrator,
  upgradeCost,
  type Difficulty,
  type GameSettings,
  type MissionId,
  type SaveGameV1,
  type SpecialistId,
  type WeaponId,
} from '@/lib/game-model';
import { creditMission, missionConfig, type MissionOutcome } from '@/lib/campaign';
import { fieldAudio } from '@/lib/field-audio';
import { keyLabel, movementLabel } from '@/lib/controls';

type Screen = 'title' | 'setup' | 'armory' | 'settings' | 'manual' | 'mission' | 'results';
const SAVE_KEY = 'extermination-protocol-save-v1';
const upgradeTracks = [
  ['health', 'Squad health', '+10% maximum health'],
  ['speed', 'Movement', '+5% movement speed'],
  ['armor', 'Body armor', '+5% damage resistance'],
  ['revive', 'Combat revive', 'Revive 0.3s faster'],
  ['turret', 'Heavy turret', 'Longer duration and faster fire'],
  ['camouflage', 'Scout camouflage', '+0.6s concealment'],
] as const;

function loadCampaign() {
  try {
    const data = localStorage.getItem(SAVE_KEY);
    if (data) return migrateSave(JSON.parse(data));
  } catch {
    /* Missing or unavailable storage still permits a local run. */
  }
  const fresh = createDefaultSave();
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    fresh.settings.screenShake = false;
    fresh.settings.flashes = false;
  }
  return fresh;
}

function currentMission(save: SaveGameV1) {
  const checkpoint = save.checkpoint?.missionId;
  if (checkpoint && isMissionUnlocked(save, checkpoint)) return checkpoint;
  return (
    MISSION_ORDER.find((id) => !save.completedMissions.includes(id) && isMissionUnlocked(save, id)) ??
    MISSION_ORDER[0]
  );
}

export default function GameApp() {
  const [save, setSaveState] = useState(loadCampaign);
  const latest = useRef(save);
  const [screen, setScreen] = useState<Screen>('title');
  const [players, setPlayers] = useState<1 | 2>(1);
  const [soloRole, setSoloRole] = useState<SpecialistId>('heavy');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [missionId, setMission] = useState<MissionId>(() => currentMission(save));
  const [outcome, setOutcome] = useState<MissionOutcome>();
  const [firstClear, setFirstClear] = useState(false);
  const [notice, setNotice] = useState('');
  const [ephemeral, setEphemeral] = useState(false);
  const [missionKey, setMissionKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pauseSettings, setPauseSettings] = useState(false);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [copyURL, setCopyURL] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const mission = MISSIONS[missionId];
  const config = missionConfig(save, { players, soloRole, difficulty, missionId });
  const checkpoint = config.completed.length > 0;
  const nextId = MISSION_ORDER[MISSION_ORDER.indexOf(missionId) + 1];
  const setSave = useCallback((next: SaveGameV1) => {
    latest.current = next;
    setSaveState(next);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(next));
    } catch {
      setEphemeral(true);
    }
  }, []);

  const closePause = useCallback(() => {
    dialog.current?.close();
    setPauseSettings(false);
    setPaused(false);
  }, []);
  const title = useCallback(() => {
    fieldAudio.stop();
    closePause();
    setScreen('title');
  }, [closePause]);
  const resume = useCallback(() => {
    closePause();
    fieldAudio.start(latest.current.settings);
  }, [closePause]);
  const back = useCallback(() => {
    if (copyURL) setCopyURL(false);
    else if (screen !== 'mission' || !window.strikeTeam) title();
    else if (!paused) setPaused(true);
    else if (pauseSettings) setPauseSettings(false);
    else resume();
  }, [copyURL, pauseSettings, paused, resume, screen, title]);

  useEffect(() => {
    if (paused && !dialog.current?.open) dialog.current?.showModal();
  }, [paused]);
  useEffect(() => {
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFull);
    return () => document.removeEventListener('fullscreenchange', onFull);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    let code = '';
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.code === 'Escape') {
        event.preventDefault();
        back();
      } else if (screen === 'title' && event.key.length === 1) {
        code = (code + event.key.toUpperCase()).slice(-9);
        if (code === 'DUST2DUST') {
          setSave(unlockDisintegrator(latest.current));
          setNotice('VX Disintegrator authorized');
          code = '';
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [back, screen, setSave]);

  const deploy = () => {
    if (!isMissionUnlocked(latest.current, missionId)) return;
    closePause();
    setOutcome(undefined);
    fieldAudio.start(latest.current.settings);
    setMissionKey((value) => value + 1);
    setScreen('mission');
  };
  const finish = (result: MissionOutcome) => {
    const active = latest.current;
    setFirstClear(!active.completedMissions.includes(result.missionId));
    setOutcome(result);
    const next = creditMission(active, result);
    setSave(next);
    if (result.won && nextId) setMission(nextId);
    setScreen('results');
  };

  const gameUrl =
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ??
    location.origin + location.pathname;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Extermination Protocol', url: gameUrl });
      else {
        await navigator.clipboard.writeText(gameUrl);
        setNotice('Game link copied');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setCopyURL(true);
    }
  };
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setNotice('Full screen is unavailable in this window');
    }
  };
  const toggleLoadout = (player: 0 | 1, weapon: WeaponId) => {
    setSave(toggleWeaponLoadout(save, player, weapon));
  };

  if (screen === 'mission')
    return (
      <main
        className="mission-shell"
        style={{ '--ui-scale': save.settings.uiScale } as React.CSSProperties}
      >
        <GameCanvas
          key={missionKey}
          {...{ save, missionId, players, soloRole, difficulty, paused }}
          onPause={() => setPaused(true)}
          onResume={resume}
          onInterrupt={closePause}
          onAbort={title}
          onCheckpoint={(data) => setSave(recordCheckpoint(latest.current, data))}
          onFinish={finish}
        />
        {paused && (
          <dialog
            className="pause-overlay"
            ref={dialog}
            aria-labelledby="pause-heading"
            onCancel={(event) => {
              event.preventDefault();
              back();
            }}
          >
            <div className="pause-card">
              <span className="eyebrow">
                {mission.operation} / {mission.name}
              </span>
              <h2 id="pause-heading">{pauseSettings ? 'Settings' : 'Mission paused'}</h2>
              {pauseSettings ? (
                <>
                  <button className="back-button" onClick={() => setPauseSettings(false)}>
                    <ArrowLeft size={17} /> Back to pause menu
                  </button>
                  <SettingsPanel save={save} onChange={setSave} inMission />
                </>
              ) : (
                <>
                  <p className="panel-copy">
                    {checkpoint
                      ? `${config.completed.length} of 3 objectives saved at your last checkpoint.`
                      : 'Complete an objective to save a checkpoint.'}
                  </p>
                  <div className="pause-actions">
                    <button className="primary-action" onClick={resume}>
                      Resume mission <ChevronsRight />
                    </button>
                    <button className="secondary-action" onClick={() => setPauseSettings(true)}>
                      <Settings /> Settings
                    </button>
                    <button
                      className="secondary-action"
                      onClick={() => {
                        if (checkpoint) setSave(clearCheckpoint(save));
                        deploy();
                      }}
                    >
                      <RotateCcw /> Restart from beginning
                    </button>
                    <button className="secondary-action" onClick={title}>
                      <ArrowLeft /> Return to menu
                    </button>
                  </div>
                </>
              )}
            </div>
          </dialog>
        )}
      </main>
    );

  return (
    <main className={`command-screen ${screen === 'title' ? 'home' : 'subscreen'}`}>
      <div
        className="command-art"
        aria-hidden="true"
        style={{
          backgroundImage: `url("${screen === 'setup' ? mission.art : './game-assets/dead-harvest.webp'}")`,
        }}
      />
      <div className="command-shade" aria-hidden="true" />
      {screen === 'title' && (
        <>
          <div className="embers" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: 35 + ((i * 37) % 65) + '%',
                  bottom: ((i * 23) % 42) + '%',
                  animationDelay: -i * 1.4 + 's',
                  animationDuration: 4 + (i % 7) + 's',
                }}
              />
            ))}
          </div>
          <header className="command-header">
            <div className="brand">
              <img src="./insignia.svg" alt="" />
              <span>
                Joint Containment
                <br />
                Command
              </span>
            </div>
            <div className="utilities">
              <button className="icon-action" title="Share game" aria-label="Share game" onClick={share}>
                <Share2 size={19} />
              </button>
              <button
                className="icon-action"
                title={save.settings.muted ? 'Enable sound' : 'Mute sound'}
                aria-label={save.settings.muted ? 'Enable sound' : 'Mute sound'}
                onClick={() =>
                  setSave({ ...save, settings: { ...save.settings, muted: !save.settings.muted } })
                }
              >
                {save.settings.muted ? <VolumeX size={21} /> : <Volume2 size={21} />}
              </button>
              {document.fullscreenEnabled && (
                <button
                  className="icon-action"
                  title="Full screen"
                  aria-label={full ? 'Exit full screen' : 'Enter full screen'}
                  onClick={toggleFull}
                >
                  {full ? <Minimize size={19} /> : <Maximize size={19} />}
                </button>
              )}
            </div>
          </header>
          <section className="title-panel" aria-label="Main menu">
            <h1>
              <img
                src="./game-assets/title.webp"
                width="2240"
                height="840"
                alt="Extermination Protocol"
                fetchPriority="high"
              />
            </h1>
            <nav className="menu" aria-label="Game">
              <button className="primary-action" onClick={() => setScreen('setup')}>
                <Crosshair /> {checkpoint ? 'Resume campaign' : 'Play campaign'}{' '}
                <ChevronsRight className="next" />
              </button>
              <button onClick={() => setScreen('armory')}>
                <Package /> Armory
              </button>
              <button onClick={() => setScreen('manual')}>
                <BookOpen /> Field manual
              </button>
              <button onClick={() => setScreen('settings')}>
                <Settings /> Settings
              </button>
            </nav>
          </section>
          <footer className="command-footer">
            <div className="stats">
              <div>
                <Shield />
                <b>{save.points}</b> Supply points
              </div>
              <div>
                <Skull />
                <b>{save.lifetimeKills}</b> Kills
              </div>
              <div>
                <Trophy />
                <b>{save.clears}</b> Clears
              </div>
            </div>
            <button className="operation" onClick={() => setScreen('setup')}>
              <Radar />
              <span>
                <small>{mission.operation}</small>
                {mission.name}
              </span>
              <ChevronRight size={17} />
            </button>
          </footer>
        </>
      )}

      {screen === 'setup' && (
        <Panel title="Deployment" kicker="Campaign" onBack={title} kind="setup">
          <fieldset className="mission-list" aria-label="Select mission">
            {MISSION_ORDER.map((id, index) => {
              const info = MISSIONS[id],
                unlocked = isMissionUnlocked(save, id);
              return (
                <button
                  key={id}
                  disabled={!unlocked}
                  aria-pressed={missionId === id}
                  style={{ backgroundImage: `url("${info.art}")` }}
                  onClick={() => setMission(id)}
                >
                  <small>
                    0{index + 1}
                    {unlocked ? save.completedMissions.includes(id) ? <Check /> : null : <LockKeyhole />}
                  </small>
                  <b>{info.name}</b>
                </button>
              );
            })}
          </fieldset>
          <div className="briefing">
            <span className="eyebrow">{mission.location}</span>
            <p>{mission.briefing}</p>
          </div>
          {checkpoint && (
            <div className="checkpoint-banner">
              <span>
                <Check size={16} /> Checkpoint · {config.completed.length} of 3 objectives complete
              </span>
              <button className="text-action" onClick={() => setSave(clearCheckpoint(save))}>
                <RotateCcw size={15} /> Discard
              </button>
            </div>
          )}
          <div className="choices">
            <ChoiceRow label="Squad">
              <Choice
                active={players === 1}
                onClick={() => setPlayers(1)}
                icon={<Shield />}
                title="Solo + AI"
                detail="With a computer partner"
              />
              <Choice
                active={players === 2}
                onClick={() => setPlayers(2)}
                icon={<Users />}
                title="Local co-op"
                detail="Keyboard or gamepads"
              />
            </ChoiceRow>
            {players === 1 ? (
              <ChoiceRow label="Your specialist">
                <Choice
                  active={soloRole === 'heavy'}
                  onClick={() => setSoloRole('heavy')}
                  title="Heavy"
                  detail="Deployable turret"
                />
                <Choice
                  active={soloRole === 'scout'}
                  onClick={() => setSoloRole('scout')}
                  title="Scout"
                  detail="Active camouflage"
                />
              </ChoiceRow>
            ) : (
              <div className="co-op-info">
                <span className="choice-label">Specialists</span>
                <p>P1 Heavy · P2 Scout</p>
                <small>P2 uses the arrow keys and number pad, or a second controller.</small>
              </div>
            )}
          </div>
          <ChoiceRow label="Difficulty">
            {(['easy', 'normal', 'hard'] as const).map((level) => (
              <button
                key={level}
                className="level"
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
              >
                {level}
              </button>
            ))}
          </ChoiceRow>
          <div className="loadout-preview">
            {config.inventories.map((gear, index) => (
              <span key={index}>
                P{index + 1} <b>{gear.loadout.map((w) => WEAPONS[w].shortName).join(' / ')}</b>
              </span>
            ))}
          </div>
          <button className="primary-action deploy-action" onClick={deploy}>
            <Crosshair />
            {checkpoint ? 'Deploy from checkpoint' : 'Deploy squad'} <ChevronsRight className="next" />
          </button>
        </Panel>
      )}

      {screen === 'armory' && (
        <Panel
          title="Field armory"
          kicker={`${save.points} supply points available`}
          onBack={title}
          kind="wide"
        >
          <div className="armory-layout">
            <section>
              <h3>Squad upgrades</h3>
              <div className="upgrade-grid">
                {upgradeTracks.map(([track, name, description]) => {
                  const level = save.upgrades[track];
                  const cost = upgradeCost(level);
                  return (
                    <button
                      key={track}
                      className="upgrade-card"
                      disabled={cost === null || save.points < cost}
                      onClick={() => setSave(purchaseUpgrade(save, track))}
                    >
                      <span>{name}</span>
                      <small>{description}</small>
                      <b>
                        LV {level}/3 {cost !== null && `· ${cost} PTS`}
                      </b>
                    </button>
                  );
                })}
              </div>
            </section>
            <section>
              <h3>Weapon mastery & loadouts</h3>
              <p className="armory-hint">
                Select up to four weapons per operator. Each upgrade adds 10% damage.
              </p>
              <div className="weapon-list">
                {(Object.keys(WEAPONS) as WeaponId[]).map((weapon) => {
                  const definition = WEAPONS[weapon];
                  const owned = save.inventories.some((inventory) =>
                    inventory.unlocked.includes(weapon),
                  );
                  const level = save.upgrades.weapons[weapon];
                  const cost = upgradeCost(level);
                  return (
                    <div className={`weapon-row ${owned ? '' : 'locked'}`} key={weapon}>
                      <div>
                        <b>{definition.shortName}</b>
                        <span>{definition.name}</span>
                      </div>
                      <span className="ammo-label">
                        DMG {Math.round(definition.damage * (1 + level * 0.1))}
                      </span>
                      <div className="operator-toggles">
                        {([0, 1] as const).map((index) => (
                          <button
                            key={index}
                            aria-label={`P${index + 1} · ${definition.name}`}
                            aria-pressed={save.inventories[index].loadout.includes(weapon)}
                            disabled={!save.inventories[index].unlocked.includes(weapon)}
                            className={
                              save.inventories[index].loadout.includes(weapon) ? 'equipped' : ''
                            }
                            onClick={() => toggleLoadout(index, weapon)}
                          >
                            P{index + 1}
                          </button>
                        ))}
                      </div>
                      <button
                        className="mastery-button"
                        aria-label={`${definition.name} · Level ${level} of 3${owned && cost ? ', upgrade for ' + cost + ' points' : ''}`}
                        disabled={!owned || cost === null || save.points < cost}
                        onClick={() => setSave(purchaseWeaponUpgrade(save, weapon))}
                      >
                        {owned ? (cost === null ? 'MAX' : `UPGRADE ${cost}`) : 'LOCKED'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </Panel>
      )}
      {screen === 'settings' && (
        <Panel title="Settings" kicker="Controls & accessibility" onBack={title}>
          <SettingsPanel
            save={save}
            onChange={(next) => {
              setSave(next);
              if (!isMissionUnlocked(next, missionId)) setMission(MISSION_ORDER[0]);
            }}
          />
        </Panel>
      )}
      {screen === 'manual' && (
        <Panel title="Field manual" kicker="Mission briefing" onBack={title} kind="manual">
          <FieldManual settings={save.settings} />
          <button className="primary-action deploy-action" onClick={() => setScreen('setup')}>
            Choose mission <ArrowRight className="next" />
          </button>
        </Panel>
      )}

      {screen === 'results' && outcome && (
        <Panel
          title={outcome.won ? 'Squad extracted' : 'Squad overrun'}
          kicker={MISSIONS[outcome.missionId].name + ' / ' + timestamp(outcome.elapsed)}
          onBack={title}
        >
          <div className="tally">
            <Skull />
            <b>{outcome.score}</b> Supply points earned{' '}
          </div>
          <div className="results-grid">
            {outcome.kills.map((count, i) => (
              <div key={i}>
                <span>
                  {players === 1 && i ? 'AI' : 'P' + (i + 1)} ·{' '}
                  {(players === 2 || soloRole === 'heavy') === (i === 0) ? 'Heavy' : 'Scout'}
                </span>
                <b>{count} kills</b>
                <small>
                  {outcome.revives[i]} revives · {outcome.accuracy[i]}% accuracy
                </small>
              </div>
            ))}
          </div>
          <p className="reward-line">
            {outcome.won
              ? outcome.missionId === 'dead-harvest'
                ? firstClear
                  ? 'VX Disintegrator unlocked. Equip it in the armory.'
                  : 'Four VX energy cells recovered.'
                : outcome.missionId === 'broken-convoy'
                  ? 'Laboratory coordinates secured. Zero Hour is open.'
                  : firstClear
                    ? 'Campaign complete. XM-8 minigun unlocked for replay.'
                    : 'XM-8 ammunition recovered.'
              : checkpoint
                ? 'Ammunition restored. Your checkpoint is ready.'
                : 'Ammunition restored. Regroup and try again.'}
          </p>
          <div className="action-row">
            <button className="primary-action" onClick={() => setScreen('setup')}>
              {outcome.won && outcome.missionId !== 'zero-hour' ? 'Next mission' : 'Redeploy'}{' '}
              <ArrowRight />
            </button>
            <button className="secondary-action" onClick={() => setScreen('armory')}>
              <Package /> Armory
            </button>
          </div>
        </Panel>
      )}
      {(notice || ephemeral) && (
        <output className="toast">
          {notice || 'Storage unavailable · Progress lasts until this tab closes'}
        </output>
      )}
      {copyURL && (
        <div className="share-fallback">
          <label>
            Game link
            <input readOnly value={gameUrl} onFocus={(e) => e.target.select()} />
          </label>
          <button className="icon-action" aria-label="Close" onClick={() => setCopyURL(false)}>
            <X />
          </button>
        </div>
      )}
    </main>
  );
}

function Panel({
  title,
  kicker,
  onBack,
  kind = '',
  children,
}: {
  title: string;
  kicker: string;
  onBack: () => void;
  kind?: string;
  children: ReactNode;
}) {
  return (
    <section className={`game-panel ${kind}`} aria-label={title}>
      <div className="panel-header">
        <div>
          <span className="eyebrow">{kicker}</span>
          <h2>{title}</h2>
        </div>
        <button className="back-button" onClick={onBack}>
          <ArrowLeft size={17} /> Back
        </button>
      </div>
      {children}
    </section>
  );
}
function ChoiceRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="choice-section">
      <legend className="choice-label">{label}</legend>
      <div className="choice-row">{children}</div>
    </fieldset>
  );
}
function Choice({
  active,
  onClick,
  icon,
  title,
  detail,
}: {
  active: boolean;
  onClick: () => void;
  icon?: ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <button className="choice-card" aria-pressed={active} onClick={onClick}>
      {icon}
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
    </button>
  );
}

function FieldManual({ settings }: { settings: GameSettings }) {
  const [device, setDevice] = useState(navigator.maxTouchPoints > 0 ? 'Touch' : 'Keyboard');
  const keys = settings.bindings;
  const rows =
    device === 'Touch'
      ? [
          ['Move', 'Drag the left stick'],
          ['Fire', 'Hold the crosshair'],
          ['Ability', 'Shield'],
          ['Interact / revive', 'Hold the hand'],
          ['Next weapon', 'Cycle arrows'],
        ]
      : device === 'Gamepad'
        ? [
            ['Move', 'Left stick'],
            ['Fire', 'Hold A'],
            ['Ability', 'B'],
            ['Interact / revive', 'Hold X'],
            ['Weapons', 'D-pad'],
            ['Pause', 'Start'],
          ]
        : [
            ['Move', movementLabel(keys, 'p1'), movementLabel(keys, 'p2')],
            ['Fire', keyLabel(keys.p1Fire) + ' / Click', keyLabel(keys.p2Fire)],
            ['Ability', keyLabel(keys.p1Ability), keyLabel(keys.p2Ability)],
            ['Interact / revive', keyLabel(keys.p1Revive), keyLabel(keys.p2Revive)],
            ['Weapons', '1–4', 'Num 4–7'],
            ['Pause', 'Esc', 'Esc'],
          ];
  return (
    <>
      <p className="panel-copy">
        Follow the numbered diamonds. Destroy the nests, defend the convoy or clear each reactor and hold
        Interact. Dodge the boss’s firing line, then gather on the helipad for three seconds.
      </p>
      <div className="choice-row input-tabs">
        {(
          [
            ['Keyboard', Keyboard],
            ['Gamepad', Gamepad2],
            ['Touch', Smartphone],
          ] as const
        ).map(([label, Icon]) => (
          <button
            className="level"
            key={String(label)}
            aria-pressed={device === label}
            onClick={() => setDevice(String(label))}
          >
            <Icon size={18} />
            {String(label)}
          </button>
        ))}
      </div>
      <table className="bindings">
        <thead>
          <tr>
            <th>Action</th>
            <th>{device === 'Keyboard' ? 'P1' : device}</th>
            {device === 'Keyboard' && <th>P2</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((value, column) => (
                <td key={column}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="field-notes">
        <p>
          <Crosshair /> Hold Fire to auto-target visible threats. Click a target to focus your shots.
        </p>
        <p>
          <Zap /> The Heavy deploys a turret. The faster Scout can disappear from enemy sight.
        </p>
        <p>
          <CircleHelp /> Walk over crates for supplies. Stay near a fallen teammate and hold Interact to
          revive them.
        </p>
      </div>
    </>
  );
}
