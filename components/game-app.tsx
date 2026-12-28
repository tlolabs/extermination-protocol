'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Crosshair, Gamepad2, LockKeyhole, Pause, Radio, RotateCcw, Settings, Shield, ShoppingCart, Skull, Users } from 'lucide-react';
import { GameCanvas, type MissionOutcome } from './game-canvas';
import { rebind } from '@/lib/controls';
import {
  MISSION_ORDER, MISSIONS, WEAPONS, clearCheckpoint, createDefaultSave, isMissionUnlocked, migrateSave, phaserKey, purchaseUpgrade, purchaseWeaponUpgrade, resetSave, toggleWeaponLoadout, unlockDisintegrator, unlockMinigun,
  upgradeCost, type Difficulty, type KeyBindings, type MissionId, type SaveGameV1, type SpecialistId, type WeaponId,
} from '@/lib/game-model';

type Screen = 'title' | 'setup' | 'armory' | 'mission' | 'results' | 'settings';
const SAVE_KEY = 'extermination-protocol-save-v1';

const upgradeTracks = [
  ['health', 'Squad health', '+10% maximum health'],
  ['speed', 'Movement', '+5% movement speed'],
  ['armor', 'Body armor', '+5% damage resistance'],
  ['revive', 'Combat revive', '-0.3s revive time'],
  ['turret', 'Heavy turret', '+duration and fire rate'],
  ['camouflage', 'Scout camouflage', '+0.6s concealment'],
] as const;

export default function GameApp() {
  const [screen, setScreen] = useState<Screen>('title');
  const [save, setSaveState] = useState(() => createDefaultSave());
  const [ready, setReady] = useState(false);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [players, setPlayers] = useState<1 | 2>(1);
  const [soloRole, setSoloRole] = useState<SpecialistId>('heavy');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [missionId, setMissionId] = useState<MissionId>('dead-harvest');
  const [outcome, setOutcome] = useState<MissionOutcome | null>(null);
  const [rewardFirstClear, setRewardFirstClear] = useState(false);
  const [notice, setNotice] = useState('');
  const [missionKey, setMissionKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
  const pauseDialogRef = useRef<HTMLDialogElement>(null);
  const codeBuffer = useRef('');
  const latestSave = useRef(save);

  const resumeOperation = useCallback(() => {
    pauseDialogRef.current?.close?.();
    setPaused(false);
  }, []);

  const dismissPause = useCallback(() => {
    if (pauseSettingsOpen) setPauseSettingsOpen(false);
    else resumeOperation();
  }, [pauseSettingsOpen, resumeOperation]);

  useEffect(() => {
    if (!paused) return;
    const dialog = pauseDialogRef.current;
    if (dialog && !dialog.open) {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, [paused]);

  useEffect(() => {
    if (screen !== 'mission') return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.code !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (event.repeat) return;
      if (paused) dismissPause();
      else setPaused(true);
    };
    const suspend = () => setPaused(true);
    const visibilityChanged = () => { if (document.hidden) suspend(); };
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('blur', suspend);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      window.removeEventListener('keydown', handleEscape);
      window.removeEventListener('blur', suspend);
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [screen, paused, dismissPause]);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const loaded = migrateSave(JSON.parse(raw));
          setSaveState(loaded);
          latestSave.current = loaded;
          const resumable = loaded.checkpoint?.missionId;
          if (resumable && isMissionUnlocked(loaded, resumable)) setMissionId(resumable);
        }
      } catch (error) {
        if (error instanceof SyntaxError) setNotice('Saved progress could not be read. Starting a new campaign.');
        else setSessionOnly(true);
      }
      setReady(true);
    });
  }, []);

  const setSave = (next: SaveGameV1) => {
    latestSave.current = next;
    setSaveState(next);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(next));
      setSessionOnly(false);
    } catch {
      setSessionOnly(true);
    }
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (screen !== 'title' || event.key.length !== 1) return;
      codeBuffer.current = `${codeBuffer.current}${event.key.toUpperCase()}`.slice(-11);
      if (codeBuffer.current.endsWith('DUST2DUST')) {
        const next = unlockDisintegrator(save);
        setSave(next);
        setNotice('CLASSIFIED WEAPON AUTHORIZED · VX DISINTEGRATOR');
        codeBuffer.current = '';
      }
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [screen, save]);

  const mission = MISSIONS[missionId];
  const missionSeed = save.missionSeeds[missionId];
  const checkpointAvailable = Boolean(save.checkpoint?.missionId === missionId && save.checkpoint.seed === missionSeed && (save.checkpoint.completedObjectives ?? save.checkpoint.destroyedNests ?? 0) > 0);
  const deploymentInventories = checkpointAvailable ? save.checkpoint?.inventories ?? save.inventories : save.inventories;

  const deploy = () => {
    if (!isMissionUnlocked(save, missionId)) return;
    setOutcome(null);
    setPaused(false);
    setPauseSettingsOpen(false);
    setMissionKey((k) => k + 1);
    setScreen('mission');
  };

  const finishMission = (result: MissionOutcome) => {
    setOutcome(result);
    setPaused(false);
    const activeSave = latestSave.current;
    let inventories = result.inventories;
    if (!result.won) {
      inventories = inventories.map((inventory, index) => {
        const before = activeSave.inventories[index];
        const ammo = { ...inventory.ammo };
        inventory.unlocked.forEach((weapon) => { ammo[weapon] = before.unlocked.includes(weapon) ? before.ammo[weapon] : WEAPONS[weapon].magazine; });
        return { ...inventory, ammo };
      }) as SaveGameV1['inventories'];
    }
    const activeCheckpoint = activeSave.checkpoint;
    const retainedCheckpoint = activeCheckpoint?.missionId === result.missionId
      ? result.won ? null : { ...activeCheckpoint, teamPoints: 0, inventories: structuredClone(inventories) }
      : activeCheckpoint;
    let next: SaveGameV1 = {
      ...activeSave,
      points: activeSave.points + result.score,
      lifetimeKills: activeSave.lifetimeKills + result.score,
      bestMissionScore: Math.max(activeSave.bestMissionScore, result.score),
      clears: activeSave.clears + (result.won ? 1 : 0),
      inventories,
      checkpoint: retainedCheckpoint,
    };
    if (result.won) {
      const firstClear = !activeSave.completedMissions.includes(result.missionId);
      setRewardFirstClear(firstClear);
      next = { ...next, completedMissions: firstClear ? [...next.completedMissions, result.missionId] : next.completedMissions };
      if (result.missionId === 'dead-harvest') {
        if (firstClear) next = unlockDisintegrator(next, false);
        else next = { ...next, inventories: next.inventories.map((inventory) => ({ ...inventory, ammo: { ...inventory.ammo, disintegrator: inventory.ammo.disintegrator + 4 } })) as SaveGameV1['inventories'] };
      }
      if (result.missionId === 'zero-hour') {
        if (firstClear) next = unlockMinigun(next);
        else next = { ...next, inventories: next.inventories.map((inventory) => ({ ...inventory, ammo: { ...inventory.ammo, minigun: inventory.ammo.minigun + WEAPONS.minigun.magazine } })) as SaveGameV1['inventories'] };
      }
    }
    setSave(next);
    setScreen('results');
  };

  const toggleLoadout = (player: 0 | 1, weapon: WeaponId) => {
    setSave(toggleWeaponLoadout(save, player, weapon));
  };

  if (!ready) return <main className="command-screen loading-screen"><div className="loading-mark"><Crosshair /> Establishing command link…</div></main>;

  if (screen === 'mission') {
    const interactLabel = missionId === 'zero-hour' ? 'interact / revive' : 'revive';
    return (
      <main className="mission-shell" style={{ '--ui-scale': save.settings.uiScale } as React.CSSProperties}>
        <GameCanvas
          key={missionKey}
          missionId={missionId}
          save={save}
          players={players}
          soloRole={soloRole}
          difficulty={difficulty}
          paused={paused}
          onCheckpoint={(checkpointSave) => setSave({ ...latestSave.current, checkpoint: checkpointSave.checkpoint })}
          onFinish={finishMission}
          onLoadError={() => {
            setPaused(false);
            setNotice('Could not load the battlefield. Check your connection and reload the game.');
            setScreen('title');
          }}
        />
        <div className="field-controls">
          <button
            className="field-btn"
            onClick={() => setPaused(true)}
            aria-label="Pause operation"
          >
            <Pause size={15} /> Pause
          </button>
        </div>
        {sessionOnly && <output className="save-warning">Storage unavailable · progress is temporary</output>}
        <div className="control-legend">
          <span><kbd>{save.settings.bindings.p1Up}/{save.settings.bindings.p1Left}/{save.settings.bindings.p1Down}/{save.settings.bindings.p1Right}</kbd> move</span>
          <span><kbd>{save.settings.bindings.p1Fire}</kbd> fire</span>
          <span><kbd>{save.settings.bindings.p1Ability}</kbd> ability</span>
          <span><kbd>{save.settings.bindings.p1Revive}</kbd> {interactLabel}</span>
          <span><kbd>1–4</kbd> weapons</span>
          <span><kbd>ESC</kbd> pause</span>
        </div>

        {paused && (
          <dialog
            ref={pauseDialogRef}
            className="pause-overlay"
            aria-labelledby="pause-heading"
            onCancel={(event) => {
              event.preventDefault();
              dismissPause();
            }}
          >
            <div className="pause-card">
              <span className="eyebrow">TACTICAL PAUSE</span>
              <h2 id="pause-heading">Operation Suspended</h2>
              <p className="panel-copy">{checkpointAvailable ? 'Progress is saved through the last secured objective.' : 'Secure an objective to create a checkpoint.'}</p>
              {!pauseSettingsOpen ? (
                <div className="pause-actions">
                  <button
                    className="primary-action"
                    style={{ width: '100%' }}
                    onClick={resumeOperation}
                  >
                    Resume Operation <span>→</span>
                  </button>
                  <button
                    className="secondary-action"
                    style={{ width: '100%' }}
                    onClick={() => {
                      if (save.checkpoint?.missionId === missionId) setSave(clearCheckpoint(save));
                      pauseDialogRef.current?.close?.();
                      deploy();
                    }}
                  >
                    <RotateCcw size={16} /> Restart Mission
                  </button>
                  <button
                    className="secondary-action"
                    style={{ width: '100%' }}
                    onClick={() => setPauseSettingsOpen(true)}
                  >
                    <Settings size={16} /> Tactical Settings
                  </button>
                  <button
                    className="secondary-action danger-action"
                    style={{ width: '100%' }}
                    onClick={() => {
                      resumeOperation();
                      setScreen('title');
                    }}
                  >
                    <ChevronLeft size={16} /> Abort Operation
                  </button>
                </div>
              ) : (
                <div className="pause-settings-container">
                  <SettingsPanel save={save} onChange={setSave} inMission />
                  <button
                    className="secondary-action"
                    style={{ width: '100%', marginTop: '16px' }}
                    onClick={() => setPauseSettingsOpen(false)}
                  >
                    <ChevronLeft size={16} /> Return to Pause Menu
                  </button>
                </div>
              )}
            </div>
          </dialog>
        )}
      </main>
    );
  }

  return (
    <main key={screen} className="command-screen">
      <div className="command-art" style={{ backgroundImage: `url(${mission.art})` }} aria-hidden="true" /><div className="command-vignette" aria-hidden="true" /><div className="scanlines" aria-hidden="true" />
      <Header onTitle={() => setScreen('title')} />
      {sessionOnly && <output className="save-warning">Storage unavailable · progress is temporary</output>}

      {screen === 'title' && (
        <section className="title-panel" aria-label="Game menu">
          <div className="operation-code">{mission.operation} · {mission.name}</div>
          <h1>Leave nothing<br /><em>infected.</em></h1>
          <p className="mission-line">{mission.briefing}</p>
          <div className="campaign-select" aria-label="Campaign missions">
            {MISSION_ORDER.map((id, index) => {
              const entry = MISSIONS[id]; const unlocked = isMissionUnlocked(save, id); const complete = save.completedMissions.includes(id);
              return <button key={id} aria-pressed={missionId === id} disabled={!unlocked} className={`${missionId === id ? 'active' : ''} ${complete ? 'complete' : ''}`} onClick={() => setMissionId(id)}><span>{String(index + 1).padStart(2, '0')}</span><b>{entry.name}</b><small>{complete ? 'SECURED' : unlocked ? entry.location : 'LOCKED'}</small>{!unlocked && <LockKeyhole size={14} />}</button>;
            })}
          </div>
          <div className="action-row wrap-actions">
            <button className="primary-action" onClick={() => setScreen('setup')}>{checkpointAvailable ? 'Resume operation' : 'Begin extermination'} <span>↗</span></button>
            {checkpointAvailable && (
              <button
                className="secondary-action"
                onClick={() => {
                  setSave(clearCheckpoint(save));
                  setNotice('CHECKPOINT DISCARDED · FRESH OPERATION READY');
                }}
                title="Discard saved checkpoint and begin from the mission outset"
              >
                <RotateCcw size={16} /> Restart operation
              </button>
            )}
            <button className="secondary-action" onClick={() => setScreen('armory')}><ShoppingCart size={18} /> Armory</button>
            <button className="icon-action" onClick={() => setScreen('settings')} aria-label="Settings"><Settings size={20} /></button>
          </div>
          <div className="intel-strip">
            <div><Shield size={16} /><span><b>{save.points}</b> supply points</span></div>
            <div><Skull size={16} /><span><b>{save.lifetimeKills}</b> exterminated</span></div>
            <div><Radio size={16} /><span><b>{save.clears}</b> clear{save.clears === 1 ? '' : 's'}</span></div>
          </div>
          {notice && <output className="unlock-notice"><LockKeyhole size={18} /> {notice}</output>}
        </section>
      )}

      {screen === 'setup' && (
        <Panel title="Deployment" kicker="Squad configuration" onBack={() => setScreen('title')}>
          <p className="panel-copy"><b>{mission.name}:</b> {mission.objective}. Choose how the strike team enters the exclusion zone.</p>
          {checkpointAvailable && (
            <div className="checkpoint-banner">
              <div>
                <span className="eyebrow">FIELD CHECKPOINT DETECTED</span>
                <p>Objective progress: {save.checkpoint?.completedObjectives ?? save.checkpoint?.destroyedNests ?? 0} / {mission.objectiveCount} secured</p>
              </div>
              <button
                type="button"
                className="secondary-action small-action"
                onClick={() => {
                  setSave(clearCheckpoint(save));
                  setNotice('CHECKPOINT DISCARDED');
                }}
              >
                <RotateCcw size={14} /> Discard Checkpoint
              </button>
            </div>
          )}
          <ChoiceRow label="Operators">
            <Choice active={players === 1} onClick={() => setPlayers(1)} icon={<Shield size={19} />} title="Solo + AI" detail="Your partner acts independently" />
            <Choice active={players === 2} onClick={() => setPlayers(2)} icon={<Users size={19} />} title="Local co-op" detail="Keyboard and gamepads" />
          </ChoiceRow>
          {players === 1 && <ChoiceRow label="Your specialist">
            <Choice active={soloRole === 'heavy'} onClick={() => setSoloRole('heavy')} title="Heavy" detail="135 HP · deployable turret" />
            <Choice active={soloRole === 'scout'} onClick={() => setSoloRole('scout')} title="Scout" detail="Fast · active camouflage" />
          </ChoiceRow>}
          <ChoiceRow label="Threat level">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((value) => <button key={value} aria-pressed={difficulty === value} className={`difficulty-choice ${difficulty === value ? 'active' : ''}`} onClick={() => setDifficulty(value)}>{value}</button>)}
          </ChoiceRow>
          <div className="loadout-preview">
            {deploymentInventories.map((inventory, index) => <div key={index}><span>P{index + 1} LOADOUT</span><b>{inventory.loadout.map((weapon) => WEAPONS[weapon].shortName).join(' · ')}</b></div>)}
          </div>
          <button className="primary-action deploy-action" onClick={deploy}>Deploy squad <span>→</span></button>
        </Panel>
      )}

      {screen === 'armory' && (
        <Panel title="Field Armory" kicker={`${save.points} supply points available`} onBack={() => setScreen('title')} wide>
          <div className="armory-layout">
            <section><h3>Squad upgrades</h3><div className="upgrade-grid">
              {upgradeTracks.map(([track, name, description]) => {
                const level = save.upgrades[track]; const cost = upgradeCost(level);
                return <button key={track} className="upgrade-card" disabled={cost === null || save.points < cost} onClick={() => setSave(purchaseUpgrade(save, track))}><span>{name}</span><small>{description}</small><b>LV {level}/3 {cost !== null && `· ${cost} PTS`}</b></button>;
              })}
            </div></section>
            <section><h3>Weapon mastery & loadouts</h3><p className="armory-hint">Select up to four owned weapons for each operator.</p><div className="weapon-list">
              {(Object.keys(WEAPONS) as WeaponId[]).map((weapon) => {
                const definition = WEAPONS[weapon]; const owned = save.inventories.some((inventory) => inventory.unlocked.includes(weapon)); const level = save.upgrades.weapons[weapon]; const cost = upgradeCost(level);
                return <div className={`weapon-row ${owned ? '' : 'locked'}`} key={weapon}><div><b>{definition.shortName}</b><span>{definition.name}</span></div><span className="ammo-label">DMG {definition.damage}</span><div className="operator-toggles">{([0,1] as const).map((index) => <button key={index} aria-label={`P${index + 1} ${definition.name}`} aria-pressed={save.inventories[index].loadout.includes(weapon)} disabled={!save.inventories[index].unlocked.includes(weapon)} className={save.inventories[index].loadout.includes(weapon) ? 'equipped' : ''} onClick={() => toggleLoadout(index, weapon)}>P{index + 1}</button>)}</div><button className="mastery-button" disabled={!owned || cost === null || save.points < cost} onClick={() => setSave(purchaseWeaponUpgrade(save, weapon))}>{owned ? cost === null ? 'MAX' : `UPGRADE ${cost}` : 'LOCKED'}</button></div>;
              })}
            </div></section>
          </div>
        </Panel>
      )}

      {screen === 'settings' && (
        <Panel title="Tactical Settings" kicker="Accessibility & controls" onBack={() => setScreen('title')}>
          <SettingsPanel save={save} onChange={(next) => {
            setSave(next);
            if (!isMissionUnlocked(next, missionId)) setMissionId(MISSION_ORDER[0]);
          }} />
        </Panel>
      )}

      {screen === 'results' && outcome && (
        <Panel title={outcome.won ? 'Area Secured' : 'Squad Overrun'} kicker={outcome.won ? `${MISSIONS[outcome.missionId].boss.name} terminated` : 'Supplies recovered · ammunition restored'} onBack={() => setScreen('title')}>
          <div className={`result-emblem ${outcome.won ? 'won' : ''}`}><Crosshair size={38} /><b>{outcome.score}</b><span>TEAM POINTS</span></div>
          <div className="results-grid">{[0,1].map((index) => <div key={index}><span>P{index + 1} · {index === 0 ? (players === 1 ? soloRole : 'heavy') : (players === 1 ? (soloRole === 'heavy' ? 'scout' : 'heavy') : 'scout')}</span><b>{outcome.kills[index]} kills</b><small>{outcome.revives[index]} revives · {outcome.accuracy[index]}% accuracy</small></div>)}</div>
          {outcome.won && outcome.missionId === 'dead-harvest' && <div className="reward-line"><LockKeyhole size={18} /><span><b>VX DISINTEGRATOR</b> {rewardFirstClear ? 'unlocked with four energy cells' : 'energy cells recovered'}</span></div>}
          {outcome.won && outcome.missionId === 'broken-convoy' && <div className="reward-line"><Radio size={18} /><span><b>LABORATORY COORDINATES</b> Zero Hour unlocked</span></div>}
          {outcome.won && outcome.missionId === 'zero-hour' && <div className="reward-line"><LockKeyhole size={18} /><span><b>XM-8 MINIGUN</b> {rewardFirstClear ? 'unlocked for mission replay' : 'ammunition recovered'}</span></div>}
          <div className="action-row wrap-actions"><button className="primary-action" onClick={() => setScreen('setup')}>Redeploy <span>→</span></button><button className="secondary-action" onClick={() => setScreen('armory')}>Visit armory</button></div>
        </Panel>
      )}

      <footer className="command-footer"><span>{mission.location.toUpperCase()} · CAMPAIGN {save.completedMissions.length}/3</span><span>{sessionOnly ? 'SESSION ONLY' : 'LOCAL SAVE'} · {save.bestMissionScore.toString().padStart(4, '0')} BEST SCORE</span></footer>
    </main>
  );
}

function Header({ onTitle }: { onTitle: () => void }) {
  return <header className="command-header"><button className="brand-lockup brand-button" onClick={onTitle}><span className="brand-mark"><Crosshair size={17} strokeWidth={2.4} /></span><span><span className="eyebrow">Joint Containment Command</span><span className="wordmark">EXTERMINATION PROTOCOL</span></span></button><div className="status-chip"><span /> Outbreak level: critical</div></header>;
}

function Panel({ title, kicker, onBack, wide, children }: { title: string; kicker: string; onBack: () => void; wide?: boolean; children: React.ReactNode }) {
  return <section className={`game-panel ${wide ? 'wide' : ''}`}><button className="back-button" onClick={onBack}><ChevronLeft size={17} /> Back</button><span className="eyebrow">{kicker}</span><h2>{title}</h2>{children}</section>;
}

function ChoiceRow({ label, children }: { label: string; children: React.ReactNode }) { return <div className="choice-section"><span className="choice-label">{label}</span><div className="choice-row">{children}</div></div>; }

function Choice({ active, onClick, icon, title, detail }: { active: boolean; onClick: () => void; icon?: React.ReactNode; title: string; detail: string }) {
  return <button aria-pressed={active} className={`choice-card ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span><b>{title}</b><small>{detail}</small></span></button>;
}

function SettingsPanel({ save, onChange, inMission = false }: { save: SaveGameV1; onChange: (save: SaveGameV1) => void; inMission?: boolean }) {
  const [authCode, setAuthCode] = useState('');
  const [authNotice, setAuthNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const update = <K extends keyof SaveGameV1['settings']>(key: K, value: SaveGameV1['settings'][K]) => onChange({ ...save, settings: { ...save.settings, [key]: value } });
  const checks = [['screenShake','Screen shake'],['flashes','Bright flashes'],['blood','Stylized blood'],['colorSafe','Color-safe markers'],['subtitles','Radio subtitles']] as const;
  const bindingRows: Array<[keyof KeyBindings, string]> = [
    ['p1Up','P1 up'],['p1Down','P1 down'],['p1Left','P1 left'],['p1Right','P1 right'],['p1Fire','P1 fire'],['p1Ability','P1 ability'],['p1Revive','P1 revive'],
    ['p2Up','P2 up'],['p2Down','P2 down'],['p2Left','P2 left'],['p2Right','P2 right'],['p2Fire','P2 fire'],['p2Ability','P2 ability'],['p2Revive','P2 revive'],
  ];
  const [bindingNotice, setBindingNotice] = useState('');
  const bind = (key: keyof KeyBindings, value: string) => {
    const bindings = rebind(save.settings.bindings, key, value);
    if (bindings === save.settings.bindings) {
      setBindingNotice('That key is reserved or unsupported. Choose another key.');
      return;
    }
    const swapped = bindingRows.find(([other]) => other !== key && save.settings.bindings[other] === value);
    setBindingNotice(swapped ? `Swapped keys with ${swapped[1]}.` : '');
    update('bindings', bindings);
  };

  const handleAuthSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (authCode.trim().toUpperCase() === 'DUST2DUST') {
      onChange(unlockDisintegrator(save));
      setAuthNotice({ text: 'CLASSIFIED WEAPON AUTHORIZED · VX DISINTEGRATOR' });
      setAuthCode('');
    } else {
      setAuthNotice({ text: 'CLEARANCE REJECTED · INVALID CODE', error: true });
    }
  };

  return (
    <div className="settings-list">
      <div className="setting-row">
        <span><b>Aim assist range</b><small>Auto-target acquisition distance</small></span>
        <input aria-label="Aim assist range" type="range" min="0.5" max="1.5" step="0.05" value={save.settings.aimAssist} onChange={(event) => update('aimAssist', Number(event.target.value))} />
        <output>{Math.round(save.settings.aimAssist * 100)}%</output>
      </div>
      <div className="setting-row">
        <span><b>Interface scale</b><small>Mission HUD size</small></span>
        <input aria-label="Interface scale" type="range" min="0.75" max="1.5" step="0.05" value={save.settings.uiScale} onChange={(event) => update('uiScale', Number(event.target.value))} />
        <output>{Math.round(save.settings.uiScale * 100)}%</output>
      </div>
      <div className="setting-row">
        <span><b>Combat sound</b><small>Weapons, impacts, and alerts</small></span>
        <input aria-label="Combat sound volume" type="range" min="0" max="1" step="0.05" value={save.settings.soundVolume} onChange={(event) => update('soundVolume', Number(event.target.value))} />
        <output>{Math.round(save.settings.soundVolume * 100)}%</output>
      </div>
      <div className="setting-row">
        <span><b>Threat music</b><small>Adaptive battlefield pulse</small></span>
        <input aria-label="Threat music volume" type="range" min="0" max="1" step="0.05" value={save.settings.musicVolume} onChange={(event) => update('musicVolume', Number(event.target.value))} />
        <output>{Math.round(save.settings.musicVolume * 100)}%</output>
      </div>
      {checks.map(([key, label]) => (
        <label className="setting-row" key={key} htmlFor={`setting-${key}`}>
          <span><b>{label}</b></span>
          <input
            id={`setting-${key}`}
            aria-label={label}
            type="checkbox"
            checked={save.settings[key]}
            onChange={(event) => update(key, event.target.checked)}
          />
        </label>
      ))}

      <div className="controls-reference">
        <h3>Keyboard bindings</h3>
        <p>Select a binding and press a key. Assigned keys swap places. Weapon slots use 1–4 and Numpad 4–7.</p>
        {bindingNotice && <output>{bindingNotice}</output>}
        <div className="binding-grid">
          {bindingRows.map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <BindingButton label={label} value={save.settings.bindings[key]} onBind={(value) => bind(key, value)} />
            </div>
          ))}
        </div>
        <p className="touch-hint">Drag the left stick to move. Hold Fire to shoot. Hold Use to revive a teammate or shut down a reactor. Tap Swap to change weapons.</p>
        <p><Gamepad2 size={15} /> Gamepad: left stick, A fire, B ability, X revive, D-pad weapons</p>
      </div>

      {!inMission && (
        <>
          <div className="auth-box">
            <h4>Command Clearance</h4>
            <p>Enter tactical override or classified authorization codes.</p>
            <form className="auth-form" onSubmit={handleAuthSubmit}>
              <input
                className="auth-input"
                aria-label="Command clearance code"
                placeholder="ENTER CLEARANCE CODE"
                value={authCode}
                onChange={(e) => {
                  setAuthCode(e.target.value);
                  if (authNotice) setAuthNotice(null);
                }}
              />
              <button type="submit" className="auth-submit">Authorize</button>
            </form>
            {authNotice && (
              <div className={`auth-feedback ${authNotice.error ? 'error' : ''}`}>
                {authNotice.text}
              </div>
            )}
          </div>

          <div className="danger-section">
            <h4>Campaign Data</h4>
            <p>Reset all campaign progress, weapon masteries, and supply points. Custom keyboard bindings and accessibility settings are preserved.</p>
            {!confirmReset ? (
              <button
                type="button"
                className="danger-button"
                onClick={() => setConfirmReset(true)}
              >
                Reset Campaign Progress
              </button>
            ) : (
              <div className="action-row" style={{ marginTop: '8px' }}>
                <button
                  type="button"
                  className="danger-button"
                  onClick={() => {
                    onChange(resetSave(true, save));
                    setConfirmReset(false);
                  }}
                >
                  Confirm Reset Campaign
                </button>
                <button
                  type="button"
                  className="secondary-action small-action"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}


function BindingButton({ label, value, onBind }: { label: string; value: string; onBind: (value: string) => void }) {
  const [listening, setListening] = useState(false);
  return (
    <button
      aria-label={`Change binding for ${label}, currently ${value}`}
      className={listening ? 'listening' : ''}
      onClick={() => setListening(true)}
      onBlur={() => setListening(false)}
      onKeyDown={(event) => {
        if (!listening) return;
        if (event.code === 'Tab') return;
        event.preventDefault();
        if (event.code !== 'Escape') onBind(phaserKey(event.code));
        setListening(false);
      }}
    >
      {listening ? 'PRESS KEY' : value.replaceAll('_', ' ')}
    </button>
  );
}
