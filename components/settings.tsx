import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { keyLabel } from '@/lib/controls';
import {
  resetSave,
  bindingName,
  unlockDisintegrator,
  type KeyBindings,
  type SaveGameV1,
} from '@/lib/game-model';

export function SettingsPanel({
  save,
  onChange,
  inMission = false,
}: {
  save: SaveGameV1;
  onChange: (save: SaveGameV1) => void;
  inMission?: boolean;
}) {
  const [authCode, setAuthCode] = useState('');
  const [authNotice, setAuthNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const update = <K extends keyof SaveGameV1['settings']>(key: K, value: SaveGameV1['settings'][K]) =>
    onChange({ ...save, settings: { ...save.settings, [key]: value } });
  const checks = [
    ['muted', 'Mute all sound'],
    ['screenShake', 'Screen shake'],
    ['flashes', 'Bright flashes'],
    ['blood', 'Stylized blood'],
    ['colorSafe', 'Color-safe markers'],
    ['subtitles', 'Radio subtitles'],
  ] as const;
  const bindingRows: Array<[keyof KeyBindings, string]> = [
    ['p1Up', 'P1 up'],
    ['p1Down', 'P1 down'],
    ['p1Left', 'P1 left'],
    ['p1Right', 'P1 right'],
    ['p1Fire', 'P1 fire'],
    ['p1Ability', 'P1 ability'],
    ['p1Revive', 'P1 interact'],
    ['p2Up', 'P2 up'],
    ['p2Down', 'P2 down'],
    ['p2Left', 'P2 left'],
    ['p2Right', 'P2 right'],
    ['p2Fire', 'P2 fire'],
    ['p2Ability', 'P2 ability'],
    ['p2Revive', 'P2 interact'],
  ];
  const bind = (key: keyof KeyBindings, value: string) =>
    update('bindings', { ...save.settings.bindings, [key]: value });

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
        <span>
          <b>Camera zoom</b>
          <small>Adjust the view without changing the angle</small>
        </span>
        <input
          aria-label="Camera zoom"
          type="range"
          min="0.8"
          max="1.35"
          step="0.05"
          value={save.settings.cameraZoom}
          onChange={(event) => update('cameraZoom', Number(event.target.value))}
        />
        <output>{Math.round(save.settings.cameraZoom * 100)}%</output>
      </div>
      <div className="setting-row">
        <span>
          <b>Aim assist range</b>
          <small>Auto-target acquisition distance</small>
        </span>
        <input
          aria-label="Aim assist range"
          type="range"
          min="0.5"
          max="1.5"
          step="0.05"
          value={save.settings.aimAssist}
          onChange={(event) => update('aimAssist', Number(event.target.value))}
        />
        <output>{Math.round(save.settings.aimAssist * 100)}%</output>
      </div>
      <div className="setting-row">
        <span>
          <b>Interface scale</b>
          <small>Mission HUD size</small>
        </span>
        <input
          aria-label="Interface scale"
          type="range"
          min="0.75"
          max="1.5"
          step="0.05"
          value={save.settings.uiScale}
          onChange={(event) => update('uiScale', Number(event.target.value))}
        />
        <output>{Math.round(save.settings.uiScale * 100)}%</output>
      </div>
      <div className="setting-row">
        <span>
          <b>Combat sound</b>
          <small>Weapons, impacts, and alerts</small>
        </span>
        <input
          aria-label="Combat sound volume"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={save.settings.soundVolume}
          onChange={(event) => update('soundVolume', Number(event.target.value))}
        />
        <output>{Math.round(save.settings.soundVolume * 100)}%</output>
      </div>
      <div className="setting-row">
        <span>
          <b>Threat music</b>
          <small>Battlefield soundtrack</small>
        </span>
        <input
          aria-label="Threat music volume"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={save.settings.musicVolume}
          onChange={(event) => update('musicVolume', Number(event.target.value))}
        />
        <output>{Math.round(save.settings.musicVolume * 100)}%</output>
      </div>
      {checks.map(([key, label]) => (
        <label className="setting-row" key={key} htmlFor={`setting-${key}`}>
          <span>
            <b>{label}</b>
          </span>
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
        <p>
          Click a key, then press its replacement. Reserved weapon slots are <kbd>1–4</kbd> and{' '}
          <kbd>Num 4–7</kbd>.
        </p>
        <div className="binding-grid">
          {bindingRows.map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <BindingButton
                label={label}
                value={save.settings.bindings[key]}
                onBind={(value) => bind(key, value)}
              />
            </div>
          ))}
        </div>
        <p>
          <Gamepad2 size={15} /> Gamepad: left stick, A fire, B ability, X revive, D-pad weapons
        </p>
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
              <button type="submit" className="auth-submit">
                Authorize
              </button>
            </form>
            {authNotice && (
              <div className={`auth-feedback ${authNotice.error ? 'error' : ''}`}>{authNotice.text}</div>
            )}
          </div>

          <div className="danger-section">
            <h4>Campaign Data</h4>
            <p>
              Reset all campaign progress, weapon masteries, and supply points. Custom keyboard bindings
              and accessibility settings are preserved.
            </p>
            {!confirmReset ? (
              <button type="button" className="danger-button" onClick={() => setConfirmReset(true)}>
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

function BindingButton({
  label,
  value,
  onBind,
}: {
  label: string;
  value: string;
  onBind: (value: string) => void;
}) {
  const [listening, setListening] = useState(false);
  return (
    <button
      aria-label={`Change binding for ${label}, currently ${keyLabel(value)}`}
      className={listening ? 'listening' : ''}
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        setListening(true);
      }}
      onBlur={() => setListening(false)}
      onKeyDown={(event) => {
        if (!listening) return;
        event.preventDefault();
        if (
          event.code !== 'Escape' &&
          !/^(Digit[1-4]|Numpad[4-7]|Alt(Left|Right)|Meta(Left|Right)|Control(Left|Right))$/.test(
            event.code,
          )
        )
          onBind(bindingName(event.code));
        setListening(false);
      }}
    >
      {listening ? 'PRESS KEY' : keyLabel(value)}
    </button>
  );
}
