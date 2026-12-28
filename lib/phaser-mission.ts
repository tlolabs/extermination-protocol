import * as Phaser from 'phaser';
import type { GameCanvasProps, MissionOutcome } from '@/components/game-canvas';
import {
  DEFAULT_BINDINGS, ENEMIES, MISSIONS, WEAPONS, recordCheckpoint, restoreInventory, selectAutoTarget, selectNestSites,
  type EnemyId, type GameSettings, type InventoryState, type KeyBindings, type MissionDefinition, type SaveGameV1, type SpecialistId, type WeaponId,
} from './game-model';

interface PlayerRuntime {
  id: 0 | 1;
  specialist: SpecialistId;
  body: Phaser.GameObjects.Container;
  marker: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  downed: boolean;
  downedAt: number;
  camouflagedUntil: number;
  abilityReadyAt: number;
  fireReadyAt: number;
  currentSlot: number;
  inventory: InventoryState;
  kills: number;
  revives: number;
  shots: number;
  hits: number;
}

interface EnemyRuntime {
  uid: string;
  type: EnemyId;
  body: Phaser.GameObjects.Container;
  hp: number;
  maxHp: number;
  hitReadyAt: number;
  rangedReadyAt: number;
  dead: boolean;
}

interface NestRuntime {
  uid: string;
  site: number;
  body: Phaser.GameObjects.Container;
  bar: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  dead: boolean;
  progress: number;
  engaged: boolean;
}

interface BossRuntime {
  uid: string;
  body: Phaser.GameObjects.Container;
  hp: number;
  maxHp: number;
  attackReadyAt: number;
  toxicReadyAt: number;
  dead: boolean;
}

interface PickupRuntime {
  body: Phaser.GameObjects.Container;
  kind: 'medkit' | 'ammo' | 'weapon';
  weapon?: WeaponId;
}

interface HazardRuntime { body: Phaser.GameObjects.Graphics; x: number; y: number; expiresAt: number; tickAt: number; radius: number; damage: number; }

const WORLD_W = 2400;
const WORLD_H = 1500;
const NEST_SITES = [
  [430, 410], [880, 315], [1430, 390], [1970, 390], [510, 1080], [1320, 1090], [1940, 1020],
] as const;

const difficultyScale = { easy: 0.82, normal: 1, hard: 1.3 } as const;

function cloneInventory(inventory: InventoryState): InventoryState {
  return { unlocked: [...inventory.unlocked], loadout: [...inventory.loadout], ammo: { ...inventory.ammo } };
}

function diamond(graphics: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number, color: number, alpha = 1) {
  graphics.fillStyle(color, alpha);
  graphics.fillPoints([
    new Phaser.Math.Vector2(x, y - height / 2), new Phaser.Math.Vector2(x + width / 2, y),
    new Phaser.Math.Vector2(x, y + height / 2), new Phaser.Math.Vector2(x - width / 2, y),
  ], true);
}

function makeUnit(scene: Phaser.Scene, x: number, y: number, color: number, radius: number, accent = 0xffb347) {
  const shadow = scene.add.ellipse(0, 12, radius * 2.25, radius * 0.85, 0x000000, 0.36);
  const legs = scene.add.rectangle(0, 5, radius * 1.05, radius * 1.1, 0x18211e).setAngle(45);
  const torso = scene.add.circle(0, -4, radius, color).setStrokeStyle(2, 0x111816, 0.9);
  const head = scene.add.circle(0, -radius - 5, radius * 0.46, 0x9b7b60).setStrokeStyle(2, 0x141a18);
  const gun = scene.add.rectangle(radius * 0.95, -5, radius * 1.6, Math.max(4, radius * 0.28), accent).setOrigin(0, 0.5);
  return scene.add.container(x, y, [shadow, legs, torso, head, gun]).setDepth(y);
}

class MissionScene extends Phaser.Scene {
  private props: GameCanvasProps;
  private currentSave: SaveGameV1;
  private settings: GameSettings;
  private victoryImmunity = false;
  private players: PlayerRuntime[] = [];
  private enemies: EnemyRuntime[] = [];
  private nests: NestRuntime[] = [];
  private pickups: PickupRuntime[] = [];
  private hazards: HazardRuntime[] = [];
  private boss: BossRuntime | null = null;
  private keys!: Record<keyof KeyBindings | `slot${1 | 2}${1 | 2 | 3 | 4}`, Phaser.Input.Keyboard.Key>;
  private enterKeysDown = new Set<string>();
  private score = 0;
  private destroyedNests = 0;
  private completedSites = new Set<number>();
  private mission: MissionDefinition;
  private missionSeed: number;
  private random: () => number;
  private spawnIndex = 0;
  private wave = 0;
  private ended = false;
  private pausedGame = false;
  private missionTime = 0;
  private lastSpawnAt = 0;
  private statusText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private radioText!: Phaser.GameObjects.Text;
  private playerHud!: Phaser.GameObjects.Text;
  private bossHud!: Phaser.GameObjects.Text;
  private minimap!: Phaser.GameObjects.Graphics;
  private subtitleUntil = 0;
  private audio: AudioContext | null = null;
  private musicReadyAt = 0;

  constructor(props: GameCanvasProps) {
    super('mission');
    this.props = props;
    this.currentSave = structuredClone(props.save);
    this.settings = props.save.settings;
    this.mission = MISSIONS[props.missionId];
    this.missionSeed = props.save.missionSeeds[props.missionId] ?? props.save.seed;
    let state = this.missionSeed || 12345;
    this.random = () => {
      state += 0x6d2b79f5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  create() {
    this.cameras.main.setBackgroundColor('#121a16').setBounds(0, 0, WORLD_W, WORLD_H);
    this.drawWorld();
    this.createPlayers();
    this.createHud();
    this.createInputs();
    this.createNests();
    this.spawnOpeningForce();
    const opening = this.mission.objectiveKind === 'nests'
      ? 'COMMAND: Find the nests. Burn the infection out at the root.'
      : this.mission.objectiveKind === 'rescues'
        ? 'COMMAND: Reach each convoy position and hold the perimeter.'
        : 'COMMAND: Clear each reactor control and hold INTERACT to shut it down.';
    if (!this.boss) this.radio(opening, 5200);
    if (this.pausedGame) this.applyPauseState();
    const advanceMissionTime = (_time: number, delta: number) => {
      if (!this.pausedGame) this.missionTime += delta;
    };
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, advanceMissionTime);
    // Phaser assigns both Enter keys the same numeric key code.
    const updateEnterKeys = (event: KeyboardEvent) => {
      if (event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
      if (event.type === 'keyup') {
        this.enterKeysDown.delete(event.code);
      } else if (!this.pausedGame && !event.defaultPrevented &&
        !(event.target instanceof HTMLElement && event.target.closest('button, input, select, textarea, a[href], [contenteditable]'))) {
        this.enterKeysDown.add(event.code);
      }
    };
    const resetEnterKeys = () => this.enterKeysDown.clear();
    window.addEventListener('keydown', updateEnterKeys);
    window.addEventListener('keyup', updateEnterKeys);
    window.addEventListener('blur', resetEnterKeys);
    const cleanup = () => {
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, advanceMissionTime);
      window.removeEventListener('keydown', updateEnterKeys);
      window.removeEventListener('keyup', updateEnterKeys);
      window.removeEventListener('blur', resetEnterKeys);
      void this.audio?.close();
      this.audio = null;
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private drawWorld() {
    const terrain = this.add.graphics().setDepth(-1000);
    if (this.mission.objectiveKind === 'nests') {
      terrain.fillStyle(0x111915).fillRect(0, 0, WORLD_W, WORLD_H);
      for (let y = 80; y < WORLD_H; y += 72) for (let x = 90; x < WORLD_W; x += 128) diamond(terrain, x, y, 132, 74, ((x / 128 + y / 72) % 2) ? 0x263326 : 0x2c3929, 0.92);
      terrain.fillStyle(0x5a4a31, 0.86).fillRect(0, 720, WORLD_W, 150).lineStyle(3, 0x8d7145, 0.3).lineBetween(0, 755, WORLD_W, 755).lineBetween(0, 832, WORLD_W, 832);
      for (let x = 120; x < WORLD_W; x += 260) terrain.fillStyle(0xc39038, 0.38).fillTriangle(x - 42, 520, x + 47, 520, x, 160);
      this.add.container(350, 560, [this.add.rectangle(0, 40, 260, 150, 0x4b2f24).setStrokeStyle(4, 0x231d19), this.add.polygon(0, -55, [-150, 30, 0, -65, 150, 30], 0x2c2420).setStrokeStyle(4, 0x151716), this.add.rectangle(0, 72, 70, 86, 0x191816).setStrokeStyle(3, 0xb07c42)]).setDepth(560);
    } else if (this.mission.objectiveKind === 'rescues') {
      terrain.fillStyle(0x10171b).fillRect(0, 0, WORLD_W, WORLD_H);
      for (let y = 90; y < WORLD_H; y += 240) {
        terrain.fillStyle(0x293035).fillRect(0, y, WORLD_W, 148).lineStyle(3, 0xd9b15b, 0.35);
        for (let x = 70; x < WORLD_W; x += 150) terrain.lineBetween(x, y + 74, x + 68, y + 74);
      }
      for (let x = 80; x < WORLD_W; x += 310) {
        const h = 150 + (x % 4) * 24;
        this.add.container(x, 130, [this.add.rectangle(0, 0, 230, h, 0x20282b).setStrokeStyle(4, 0x090d0f), this.add.rectangle(-55, 0, 22, 72, 0x8f3f32, 0.55), this.add.rectangle(45, 12, 35, 80, 0x1a6870, 0.38)]).setDepth(130);
      }
      for (let x = 260; x < WORLD_W; x += 560) this.add.container(x, 805, [this.add.rectangle(0, 0, 190, 64, 0x4b544e).setStrokeStyle(3, 0x151a19), this.add.circle(-64, 32, 19, 0x111413), this.add.circle(64, 32, 19, 0x111413)]).setAngle(-6).setDepth(805);
    } else {
      terrain.fillStyle(0x0b1518).fillRect(0, 0, WORLD_W, WORLD_H);
      for (let y = 70; y < WORLD_H; y += 100) for (let x = 70; x < WORLD_W; x += 150) diamond(terrain, x, y, 154, 96, ((x + y) % 3) ? 0x1e2a2e : 0x233338, 0.92);
      terrain.lineStyle(7, 0x5ff4ee, 0.14);
      for (let y = 190; y < WORLD_H; y += 360) terrain.lineBetween(0, y, WORLD_W, y);
      for (let x = 230; x < WORLD_W; x += 470) {
        this.add.container(x, 280 + (x % 3) * 320, [this.add.ellipse(0, 0, 120, 190, 0x102e32).setStrokeStyle(5, 0x66e8e0, 0.45), this.add.ellipse(0, 8, 76, 135, 0x42ddcf, 0.12), this.add.rectangle(0, 101, 144, 22, 0x46575a)]).setDepth(300 + (x % 3) * 320);
      }
    }
  }

  private createPlayers() {
    const healthTier = this.props.save.upgrades.health;
    const heavyFirst = this.props.players === 2 || this.props.soloRole === 'heavy';
    const specialists: SpecialistId[] = heavyFirst ? ['heavy', 'scout'] : ['scout', 'heavy'];
    specialists.forEach((specialist, index) => {
      const maxHp = (specialist === 'heavy' ? 135 : 105) * (1 + healthTier * 0.1);
      const checkpoint = this.props.save.checkpoint?.missionId === this.props.missionId && this.props.save.checkpoint.seed === this.missionSeed ? this.props.save.checkpoint : null;
      const resumeHealth = checkpoint?.health[index] ?? maxHp;
      const resumeInventory = restoreInventory(this.props.save.inventories[index], checkpoint?.inventories[index]);
      const body = makeUnit(this, 1010 + index * 58, 820 + index * 32, specialist === 'heavy' ? 0x456154 : 0x3c6570, 19, specialist === 'heavy' ? 0xffaa32 : 0x55e5d0);
      const marker = this.add.graphics().setDepth(5000);
      this.players.push({
        id: index as 0 | 1, specialist, body, marker, hp: Math.min(maxHp, Math.max(1, resumeHealth)), maxHp, downed: false, downedAt: 0,
        camouflagedUntil: 0, abilityReadyAt: 0, fireReadyAt: 0, currentSlot: 0,
        inventory: resumeInventory, kills: 0, revives: 0, shots: 0, hits: 0,
      });
    });
  }

  private createNests() {
    const checkpoint = this.props.save.checkpoint?.missionId === this.props.missionId && this.props.save.checkpoint.seed === this.missionSeed ? this.props.save.checkpoint : null;
    const checkpointCount = checkpoint?.completedObjectives ?? checkpoint?.destroyedNests ?? 0;
    this.score = checkpoint?.teamPoints ?? 0;
    const choices = selectNestSites(this.missionSeed, this.mission.objectiveCount, this.mission.siteCount);
    const completedSites = checkpoint?.completedSites ?? choices.slice(0, checkpointCount);
    this.completedSites = new Set(choices.filter((site) => completedSites.includes(site)));
    this.destroyedNests = this.completedSites.size;
    choices.forEach((site, index) => {
      if (this.completedSites.has(site)) return;
      const [x, y] = NEST_SITES[site];
      const accent = this.mission.boss.accent;
      const glow = this.add.ellipse(0, 12, 104, 48, accent, 0.18);
      const base = this.mission.objectiveKind === 'nests' ? this.add.ellipse(0, 0, 75, 48, 0x203d34).setStrokeStyle(4, accent, 0.8) : this.add.rectangle(0, 0, 82, 62, this.mission.objectiveKind === 'rescues' ? 0x39433e : 0x263b42).setStrokeStyle(4, accent, 0.8);
      const core = this.mission.objectiveKind === 'rescues' ? this.add.rectangle(0, -22, 48, 13, 0xffb347) : this.add.circle(0, -8, 15, accent).setStrokeStyle(5, 0x174a40);
      const body = this.add.container(x, y, [glow, base, core]).setDepth(y);
      this.tweens.add({ targets: core, scale: 1.25, alpha: 0.65, duration: 760, yoyo: true, repeat: -1 });
      const bar = this.add.graphics().setDepth(y + 25);
      const nest: NestRuntime = { uid: `nest-${index}`, site, body, bar, hp: 320, maxHp: 320, dead: false, progress: 0, engaged: false };
      this.drawNestBar(nest);
      this.nests.push(nest);
    });
    if (this.destroyedNests >= this.mission.objectiveCount) this.spawnBoss();
  }

  private drawNestBar(nest: NestRuntime) {
    if (nest.dead) { nest.bar.clear(); return; }
    const x = nest.body.x - 36;
    const y = nest.body.y - 48;
    nest.bar.clear();
    if (this.mission.objectiveKind === 'nests') {
      const pct = Phaser.Math.Clamp(nest.hp / nest.maxHp, 0, 1);
      nest.bar.fillStyle(0x07100d, 0.85).fillRect(x, y, 72, 7);
      nest.bar.fillStyle(pct > 0.35 ? 0x55e5d0 : 0xff735c, 0.95).fillRect(x + 1, y + 1, 70 * pct, 5);
      nest.bar.lineStyle(1, 0x174a40, 0.9).strokeRect(x, y, 72, 7);
    } else {
      const pct = Phaser.Math.Clamp(nest.progress / 100, 0, 1);
      nest.bar.fillStyle(0x07100d, 0.85).fillRect(x, y, 72, 7);
      nest.bar.fillStyle(pct >= 1 ? 0x55e5d0 : 0xffb347, 0.95).fillRect(x + 1, y + 1, 70 * pct, 5);
      nest.bar.lineStyle(1, 0x8d7145, 0.9).strokeRect(x, y, 72, 7);
    }
  }

  public togglePause(force?: boolean) {
    if (this.ended) return;
    const paused = force ?? !this.pausedGame;
    if (paused === this.pausedGame) return;
    this.pausedGame = paused;
    if (this.keys) this.applyPauseState();
  }

  private applyPauseState() {
    this.time.paused = this.pausedGame;
    this.enterKeysDown.clear();
    if (this.pausedGame) {
      this.tweens.pauseAll();
      this.input.keyboard?.disableGlobalCapture().resetKeys();
    } else {
      // Discard paused wall time before the manager advances its tweens again.
      this.tweens.getDelta(true);
      this.tweens.resumeAll();
      this.input.keyboard?.enableGlobalCapture().resetKeys();
    }
    this.radio(this.pausedGame ? 'PAUSED — Press ESC to return to the field' : 'COMMAND: Operation resumed.', 1800);
  }

  public updateSettings(settings: GameSettings) {
    const previous = this.settings;
    this.settings = settings;
    if (!this.keys) return;
    if (previous.bindings !== settings.bindings) {
      this.input.keyboard?.removeAllKeys(true, true);
      this.createInputs();
      if (this.pausedGame) this.input.keyboard?.disableGlobalCapture();
    }
    if (previous.flashes && !settings.flashes) this.cameras.main.flashEffect.reset();
    if (previous.screenShake && !settings.screenShake) this.cameras.main.shakeEffect.reset();
    if (!settings.subtitles) this.radioText.setVisible(false);
  }

  private createInputs() {
    const keyboard = this.input.keyboard!;
    const keyCodes: Readonly<Record<string, number>> = Phaser.Input.Keyboard.KeyCodes;
    const bindings = Object.fromEntries(Object.entries(DEFAULT_BINDINGS).map(([action, fallback]) => {
      const binding = this.settings.bindings[action as keyof KeyBindings];
      const key = binding === 'NUMPAD_ENTER' ? 'ENTER' : binding;
      return [action, Object.hasOwn(keyCodes, key) ? key : fallback === 'NUMPAD_ENTER' ? 'ENTER' : fallback];
    }));
    this.keys = keyboard.addKeys({
      ...bindings,
      slot11: 'ONE', slot12: 'TWO', slot13: 'THREE', slot14: 'FOUR',
      slot21: 'NUMPAD_FOUR', slot22: 'NUMPAD_FIVE', slot23: 'NUMPAD_SIX', slot24: 'NUMPAD_SEVEN',
    }) as typeof this.keys;
    keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.ENTER);
  }

  private keyPressed(action: keyof KeyBindings) {
    const key = this.keys[action];
    if (key.keyCode !== Phaser.Input.Keyboard.KeyCodes.ENTER) return key.isDown;
    return this.enterKeysDown.has(this.settings.bindings[action] === 'ENTER' ? 'Enter' : 'NumpadEnter');
  }

  private createHud() {
    const hudStyle: Phaser.Types.GameObjects.Text.TextStyle = { fontFamily: 'monospace', fontSize: '15px', color: '#f3f0df', stroke: '#07100d', strokeThickness: 4 };
    this.statusText = this.add.text(28, 24, '', { ...hudStyle, fontSize: '22px', fontStyle: 'bold' }).setScrollFactor(0).setDepth(10000);
    this.objectiveText = this.add.text(28, 57, '', { ...hudStyle, color: '#ffd28a' }).setScrollFactor(0).setDepth(10000);
    this.playerHud = this.add.text(28, 88, '', { ...hudStyle, fontSize: '13px' }).setScrollFactor(0).setDepth(10000);
    this.bossHud = this.add.text(this.scale.width / 2, 28, '', { ...hudStyle, fontSize: '17px', color: '#ff735c', align: 'center' }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10000);
    this.radioText = this.add.text(this.scale.width / 2, this.scale.height - 44, '', { ...hudStyle, backgroundColor: '#07100ddd', padding: { x: 15, y: 9 }, align: 'center' }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(10000);
    this.minimap = this.add.graphics().setScrollFactor(0).setDepth(10000);
  }

  private spawnOpeningForce() {
    const missionPressure = this.props.missionId === 'dead-harvest' ? 24 : this.props.missionId === 'broken-convoy' ? 30 : 36;
    const total = Math.round(missionPressure * difficultyScale[this.props.difficulty]);
    for (let i = 0; i < total; i++) this.spawnEnemy(i < 10 ? 'shambler' : this.randomEnemyType());
  }

  private randomEnemyType(): EnemyId {
    const roll = this.random();
    if (roll < 0.35) return 'shambler';
    if (roll < 0.58) return 'runner';
    if (roll < 0.74) return 'armored';
    if (roll < 0.89) return 'spitter';
    return 'bloated';
  }

  private spawnEnemy(type: EnemyId, at?: { x: number; y: number }) {
    const def = ENEMIES[type];
    const nest = this.nests[Math.floor(this.random() * Math.max(1, this.nests.length))];
    const x = at?.x ?? Phaser.Math.Clamp((nest?.body.x ?? 1200) + (this.random() - 0.5) * 420, 90, WORLD_W - 90);
    const y = at?.y ?? Phaser.Math.Clamp((nest?.body.y ?? 500) + (this.random() - 0.5) * 320, 120, WORLD_H - 90);
    const body = makeUnit(this, x, y, def.color, def.radius, def.ranged ? 0x62f2d3 : 0xb2a66c);
    const scale = difficultyScale[this.props.difficulty];
    this.enemies.push({ uid: `z-${this.spawnIndex++}`, type, body, hp: def.health * scale, maxHp: def.health * scale, hitReadyAt: 0, rangedReadyAt: 0, dead: false });
  }

  private spawnWave(nest: NestRuntime) {
    this.wave++;
    const total = Math.round((10 + this.wave * 4) * difficultyScale[this.props.difficulty]);
    for (let i = 0; i < total; i++) {
      const angle = this.random() * Math.PI * 2;
      const distance = 150 + this.random() * 190;
      this.spawnEnemy(this.randomEnemyType(), { x: Phaser.Math.Clamp(nest.body.x + Math.cos(angle) * distance, 70, WORLD_W - 70), y: Phaser.Math.Clamp(nest.body.y + Math.sin(angle) * distance, 90, WORLD_H - 70) });
    }
  }

  private spawnBoss() {
    if (this.boss) return;
    const x = 1900, y = 760;
    const shadow = this.add.ellipse(0, 24, 130, 50, 0x000000, 0.5);
    const torso = this.add.circle(0, -12, 53, 0x48594e).setStrokeStyle(5, 0x18211d);
    const head = this.add.circle(-5, -70, 24, 0x6a8066).setStrokeStyle(4, 0x17201c);
    const eyes = this.add.rectangle(-4, -74, 26, 6, 0x58f1d5);
    const hub = this.add.circle(62, -8, 24, 0x252b29).setStrokeStyle(5, 0xb68138);
    const barrels: Phaser.GameObjects.Rectangle[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8;
      barrels.push(this.add.rectangle(72 + Math.cos(angle) * 14, -8 + Math.sin(angle) * 14, 44, 5, 0x9a7b46).setOrigin(0, 0.5).setRotation(angle * 0.08));
    }
    const body = this.add.container(x, y, [shadow, torso, head, eyes, hub, ...barrels]).setDepth(y);
    torso.setFillStyle(this.props.missionId === 'dead-harvest' ? 0x48594e : this.props.missionId === 'broken-convoy' ? 0x5d3935 : 0x29484d);
    eyes.setFillStyle(this.mission.boss.accent);
    hub.setStrokeStyle(5, this.mission.boss.accent);
    const hp = this.mission.boss.health * difficultyScale[this.props.difficulty];
    this.boss = { uid: 'boss', body, hp, maxHp: hp, attackReadyAt: this.missionTime + 2600, toxicReadyAt: this.missionTime + 6000, dead: false };
    if (this.settings.flashes) this.cameras.main.flash(350, 100, 235, 205);
    this.radio(`COMMAND: ${this.mission.boss.name.toUpperCase()} CONTACT — eight barrels, heavy armor. Move!`, 5000);
  }

  update(_time: number, delta: number) {
    const time = this.missionTime;
    if (this.ended || this.pausedGame) { this.updateHud(time); return; }
    const seconds = Math.min(delta / 1000, 0.04);
    this.updatePlayers(time, seconds);
    this.updateEnemies(time, seconds);
    this.updateMissionObjectives(time, seconds);
    this.updateBoss(time, seconds);
    this.updateHazards(time);
    this.updatePickups();
    this.updateCamera(time, seconds);
    this.updateHud(time);
    this.updateAdaptiveAudio(time);
    if (!this.boss && this.destroyedNests < this.mission.objectiveCount && time - this.lastSpawnAt > 5200 && this.enemies.filter((e) => !e.dead).length < 52) {
      this.spawnEnemy(this.randomEnemyType());
      this.lastSpawnAt = time;
    }
    if (this.players.every((player) => player.downed)) this.finish(false);
  }

  private updateMissionObjectives(_time: number, seconds: number) {
    if (this.mission.objectiveKind === 'nests' || this.boss) return;
    this.nests.forEach((objective) => {
      if (objective.dead) return;
      const nearby = this.players.filter((player) => !player.downed && Phaser.Math.Distance.Between(player.body.x, player.body.y, objective.body.x, objective.body.y) < 96);
      if (nearby.length && !objective.engaged) {
        objective.engaged = true;
        this.spawnWave(objective);
        this.radio(this.mission.objectiveKind === 'rescues' ? 'COMMAND: Hold the perimeter until the survivors are mobile.' : 'COMMAND: Reactor guards inbound. Clear them and initiate shutdown.', 2600);
      }
      let active = nearby.length > 0;
      if (this.mission.objectiveKind === 'reactors') {
        const guardsClose = this.enemies.some((enemy) => !enemy.dead && Phaser.Math.Distance.Between(enemy.body.x, enemy.body.y, objective.body.x, objective.body.y) < 175);
        active = !guardsClose && nearby.some((player) => this.props.players === 1 && player.id === 1 ? true : this.interactPressed(player));
      }
      objective.progress = Phaser.Math.Clamp(objective.progress + (active ? seconds * 24 : -seconds * 5), 0, 100);
      objective.body.setScale(1 + objective.progress / 850);
      this.drawNestBar(objective);
      if (objective.progress >= 100) this.completeObjective(objective);
    });
  }

  private updatePlayers(time: number, seconds: number) {
    this.players.forEach((player, index) => {
      if (player.downed) {
        player.body.setAlpha(0.48).setAngle(90);
        return;
      }
      const controlled = this.props.players === 2 || index === 0;
      if (controlled) this.controlPlayer(player, time, seconds);
      else this.controlCompanion(player, time, seconds);
      player.body.setDepth(player.body.y);
      player.marker.clear().lineStyle(2, player.specialist === 'heavy' ? 0xffb347 : 0x55e5d0, 0.9).strokeCircle(player.body.x, player.body.y + 8, 29);
      const teammate = this.players[1 - index];
      if (teammate?.downed && Phaser.Math.Distance.Between(player.body.x, player.body.y, teammate.body.x, teammate.body.y) < 64) {
        const wantsRevive = controlled ? this.interactPressed(player) : true;
        if (wantsRevive && time - teammate.downedAt > Math.max(900, 1800 - (this.props.save.upgrades.revive ?? 0) * 300)) this.revive(player, teammate);
      }
    });
  }

  private movement(player: PlayerRuntime) {
    const gamepad = this.input.gamepad?.gamepads[player.id];
    if (gamepad?.connected) {
      const deadzone = 0.15;
      const mag = Math.hypot(gamepad.leftStick.x, gamepad.leftStick.y);
      if (mag > deadzone) return { x: gamepad.leftStick.x, y: gamepad.leftStick.y };
    }
    if (player.id === 0) return { x: Number(this.keyPressed('p1Right')) - Number(this.keyPressed('p1Left')), y: Number(this.keyPressed('p1Down')) - Number(this.keyPressed('p1Up')) };
    return { x: Number(this.keyPressed('p2Right')) - Number(this.keyPressed('p2Left')), y: Number(this.keyPressed('p2Down')) - Number(this.keyPressed('p2Up')) };
  }

  private controlPlayer(player: PlayerRuntime, time: number, seconds: number) {
    const move = new Phaser.Math.Vector2(this.movement(player));
    if (move.lengthSq() > 1) move.normalize();
    const speedTier = this.props.save.upgrades.speed ?? 0;
    const speed = (player.specialist === 'scout' ? 205 : 177) * (1 + speedTier * 0.05);
    player.body.x = Phaser.Math.Clamp(player.body.x + move.x * speed * seconds, 45, WORLD_W - 45);
    player.body.y = Phaser.Math.Clamp(player.body.y + move.y * speed * seconds, 75, WORLD_H - 45);
    if (move.x !== 0) {
      player.body.setScale(move.x < 0 ? -1 : 1, 1);
    }
    this.readSlots(player);
    if (this.firePressed(player)) this.fire(player, time);
    if (this.abilityPressed(player) && time >= player.abilityReadyAt) this.useAbility(player, time);
  }

  private controlCompanion(player: PlayerRuntime, time: number, seconds: number) {
    const leader = this.players[0];
    const nearest = this.nearestHostile(player, 520);
    const isLeaderDown = Boolean(leader?.downed);
    const followDistance = Phaser.Math.Distance.Between(player.body.x, player.body.y, leader.body.x, leader.body.y);

    let destination: { x: number; y: number } | undefined;
    let stopDistance = 110;

    if (isLeaderDown) {
      destination = leader.body;
      stopDistance = 38;
    } else if (followDistance > 185) {
      destination = leader.body;
      stopDistance = 110;
    } else if (nearest) {
      destination = nearest.body;
      stopDistance = 220;
    }

    if (destination) {
      const distance = Phaser.Math.Distance.Between(player.body.x, player.body.y, destination.x, destination.y);
      if (distance > stopDistance) {
        const angle = Phaser.Math.Angle.Between(player.body.x, player.body.y, destination.x, destination.y);
        const speed = player.specialist === 'scout' ? 195 : 170;
        player.body.x += Math.cos(angle) * speed * seconds;
        player.body.y += Math.sin(angle) * speed * seconds;
        if (Math.cos(angle) !== 0) {
          player.body.setScale(Math.cos(angle) < 0 ? -1 : 1, 1);
        }
      }
    }

    player.body.x = Phaser.Math.Clamp(player.body.x, 45, WORLD_W - 45);
    player.body.y = Phaser.Math.Clamp(player.body.y, 75, WORLD_H - 45);

    const currentWeapon = player.inventory.loadout[player.currentSlot] ?? 'pistol';
    if (player.currentSlot < 0 || (currentWeapon !== 'pistol' && player.inventory.ammo[currentWeapon] <= 0)) {
      // A missing slot uses the pistol until an equipped weapon has ammo again.
      player.currentSlot = player.inventory.loadout.findIndex((weapon) => weapon === 'pistol' || player.inventory.ammo[weapon] > 0);
    }

    if (nearest && !isLeaderDown) this.fire(player, time);
    if (time >= player.abilityReadyAt && (this.enemies.filter((enemy) => !enemy.dead && Phaser.Math.Distance.Between(player.body.x, player.body.y, enemy.body.x, enemy.body.y) < 240).length >= 4 || this.boss)) {
      this.useAbility(player, time);
    }
  }

  private firePressed(player: PlayerRuntime) {
    const pad = this.input.gamepad?.gamepads[player.id];
    const mouseFire = player.id === 0 && Boolean(this.input.activePointer?.isDown);
    return Boolean(pad?.buttons[0]?.pressed || this.keyPressed(player.id === 0 ? 'p1Fire' : 'p2Fire') || mouseFire);
  }

  private abilityPressed(player: PlayerRuntime) {
    const pad = this.input.gamepad?.gamepads[player.id];
    return Boolean(pad?.buttons[1]?.pressed || this.keyPressed(player.id === 0 ? 'p1Ability' : 'p2Ability'));
  }

  private interactPressed(player: PlayerRuntime) {
    const pad = this.input.gamepad?.gamepads[player.id];
    return Boolean(pad?.buttons[2]?.pressed || this.keyPressed(player.id === 0 ? 'p1Revive' : 'p2Revive'));
  }

  private readSlots(player: PlayerRuntime) {
    const pad = this.input.gamepad?.gamepads[player.id];
    const keyboardKeys = player.id === 0 ? [this.keys.slot11, this.keys.slot12, this.keys.slot13, this.keys.slot14] : [this.keys.slot21, this.keys.slot22, this.keys.slot23, this.keys.slot24];
    keyboardKeys.forEach((key, index) => { if (Phaser.Input.Keyboard.JustDown(key) && player.inventory.loadout[index]) player.currentSlot = index; });
    if (pad) [12, 15, 13, 14].forEach((button, index) => { if (pad.buttons[button]?.pressed && player.inventory.loadout[index]) player.currentSlot = index; });
  }

  private hostileCandidates(player: PlayerRuntime, range: number) {
    const candidates = [
      ...this.enemies.filter((e) => !e.dead).map((enemy) => ({ runtime: enemy, body: enemy.body, id: enemy.uid, distance: Phaser.Math.Distance.Between(player.body.x, player.body.y, enemy.body.x, enemy.body.y), threat: ENEMIES[enemy.type].threat, lineOfSight: true })),
      ...(this.mission.objectiveKind === 'nests' ? this.nests.filter((n) => !n.dead).map((nest) => ({ runtime: nest, body: nest.body, id: nest.uid, distance: Phaser.Math.Distance.Between(player.body.x, player.body.y, nest.body.x, nest.body.y), threat: 0, lineOfSight: true })) : []),
      ...(this.boss && !this.boss.dead ? [{ runtime: this.boss, body: this.boss.body, id: this.boss.uid, distance: Phaser.Math.Distance.Between(player.body.x, player.body.y, this.boss.body.x, this.boss.body.y), threat: 10, lineOfSight: true, boss: true }] : []),
    ];
    const selected = selectAutoTarget(candidates, range * this.settings.aimAssist);
    return selected ? candidates.find((candidate) => candidate.id === selected.id) ?? null : null;
  }

  private nearestHostile(player: PlayerRuntime, range: number) { return this.hostileCandidates(player, range); }

  private fire(player: PlayerRuntime, time: number) {
    const weaponId = player.inventory.loadout[player.currentSlot] ?? 'pistol';
    const base = WEAPONS[weaponId];
    if (time < player.fireReadyAt || (weaponId !== 'pistol' && player.inventory.ammo[weaponId] <= 0)) return;
    const target = this.hostileCandidates(player, base.range);
    if (!target) return;
    player.fireReadyAt = time + base.fireDelay;
    const shots = base.pellets ?? 1;
    player.shots += shots;
    if (weaponId !== 'pistol') player.inventory.ammo[weaponId]--;
    const mastery = this.props.save.upgrades.weapons[weaponId] ?? 0;
    const damage = base.damage * (1 + mastery * 0.1);
    const maxPierce = base.pierce ?? 1;

    if (target.body.x !== player.body.x) {
      player.body.setScale(target.body.x < player.body.x ? -1 : 1, 1);
    }

    for (let i = 0; i < shots; i++) {
      const spread = (this.random() - 0.5) * (base.spread ?? 0);
      const angle = Phaser.Math.Angle.Between(player.body.x, player.body.y, target.body.x, target.body.y) + spread;
      const endX = target.body.x + Math.cos(angle) * 6;
      const endY = target.body.y + Math.sin(angle) * 6;
      this.tracer(player.body.x, player.body.y - 8, endX, endY, base.color, base.energy ? 5 : base.flame ? 7 : 2);
      if (Math.abs(spread) < 0.12 || shots === 1) {
        this.damageHostile(target.runtime, damage, player, base);
        player.hits++;

        if (maxPierce > 1) {
          let pierced = 1;
          const directionX = Math.cos(angle);
          const directionY = Math.sin(angle);
          for (let eIdx = 0; eIdx < this.enemies.length && pierced < maxPierce; eIdx++) {
            const enemy = this.enemies[eIdx];
            if (enemy.dead || enemy.uid === target.id) continue;
            const offsetX = enemy.body.x - player.body.x;
            const offsetY = enemy.body.y - player.body.y;
            if (offsetX * directionX + offsetY * directionY <= 0) continue;
            if (Math.abs(offsetX * directionY - offsetY * directionX) > 24) continue;
            if (offsetX * offsetX + offsetY * offsetY > base.range * base.range) continue;
            this.damageHostile(enemy, damage * 0.85, player, base);
            pierced++;
          }
        }
      }
    }
    if (base.explosive) this.explosion(target.body.x, target.body.y, 105, 90, player);
    const tone = base.energy ? 720 : base.flame ? 150 : base.explosive ? 72 : base.id === 'sniper' ? 95 : 190;
    this.playTone(tone, base.flame ? 0.07 : 0.045, 0.055, base.energy ? 'sine' : 'square');
  }

  private tracer(x1: number, y1: number, x2: number, y2: number, color: number, width: number) {
    const graphic = this.add.graphics().setDepth(9000).lineStyle(width, color, 0.95).lineBetween(x1, y1, x2, y2);
    this.tweens.add({ targets: graphic, alpha: 0, duration: width > 4 ? 170 : 80, onComplete: () => graphic.destroy() });
  }

  private damageHostile(runtime: EnemyRuntime | NestRuntime | BossRuntime, damage: number, player: PlayerRuntime, weapon: typeof WEAPONS[WeaponId]) {
    if (runtime.dead) return;
    if ('uid' in runtime && runtime.uid.startsWith('z-') && weapon.energy) damage = 9999;
    runtime.hp -= damage;
    runtime.body.setScale(1.08);
    this.time.delayedCall(55, () => { if (runtime.body.active) runtime.body.setScale(1); });
    if ('bar' in runtime && (runtime as NestRuntime).bar) {
      this.drawNestBar(runtime as NestRuntime);
    }
    if (runtime.hp > 0) return;
    if (runtime.uid.startsWith('z-')) this.killEnemy(runtime as EnemyRuntime, player);
    else if (runtime.uid.startsWith('nest-')) this.destroyNest(runtime as NestRuntime);
    else this.killBoss(runtime as BossRuntime, player);
  }

  private killEnemy(enemy: EnemyRuntime, player: PlayerRuntime) {
    if (enemy.dead) return;
    enemy.dead = true;
    this.score++;
    player.kills++;
    const def = ENEMIES[enemy.type];
    if (def.explosive) this.explosion(enemy.body.x, enemy.body.y, 85, 36, player, true);
    if (this.settings.blood) {
      const splat = this.add.ellipse(enemy.body.x, enemy.body.y + 11, 35, 14, 0x5b2822, 0.5).setDepth(enemy.body.y - 2);
      this.tweens.add({ targets: splat, alpha: 0.12, duration: 7000, onComplete: () => splat.destroy() });
    }
    this.tweens.add({ targets: enemy.body, alpha: 0, scale: 0.45, angle: 18, duration: 220, onComplete: () => enemy.body.destroy() });
    if (this.random() < 0.13) this.dropLoot(enemy.body.x, enemy.body.y);
  }

  private dropLoot(x: number, y: number) {
    const roll = this.random();
    let kind: PickupRuntime['kind'] = roll < 0.32 ? 'medkit' : roll < 0.78 ? 'ammo' : 'weapon';
    const locked = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !this.players.some((player) => player.inventory.unlocked.includes(id)) && id !== 'disintegrator' && id !== 'minigun');
    if (kind === 'weapon' && locked.length === 0) kind = 'ammo';
    const weapon = kind === 'weapon' ? locked[Math.floor(this.random() * locked.length)] : undefined;
    const color = kind === 'medkit' ? 0xf6eee2 : kind === 'weapon' ? 0xffb347 : 0x55e5d0;
    const icon = this.add.rectangle(0, 0, 20, 20, color).setStrokeStyle(3, 0x111815).setAngle(45);
    const glow = this.add.circle(0, 0, 24, color, 0.13);
    const body = this.add.container(x, y, [glow, icon]).setDepth(y + 2);
    this.tweens.add({ targets: body, y: y - 7, duration: 600, yoyo: true, repeat: -1 });
    this.pickups.push({ body, kind, weapon });
  }

  private updatePickups() {
    this.pickups = this.pickups.filter((pickup) => {
      const collector = [...this.players].filter((player) => !player.downed).sort((a, b) => Phaser.Math.Distance.Between(a.body.x, a.body.y, pickup.body.x, pickup.body.y) - Phaser.Math.Distance.Between(b.body.x, b.body.y, pickup.body.x, pickup.body.y))[0];
      if (!collector || Phaser.Math.Distance.Between(collector.body.x, collector.body.y, pickup.body.x, pickup.body.y) > 42) return true;
      if (pickup.kind === 'medkit') collector.hp = Math.min(collector.maxHp, collector.hp + 36);
      if (pickup.kind === 'ammo') {
        collector.inventory.loadout.forEach((id) => { if (id !== 'pistol' && id !== 'disintegrator') collector.inventory.ammo[id] += Math.ceil(WEAPONS[id].magazine * 0.65); });
      }
      if (pickup.kind === 'weapon' && pickup.weapon) {
        if (!collector.inventory.unlocked.includes(pickup.weapon)) collector.inventory.unlocked.push(pickup.weapon);
        collector.inventory.ammo[pickup.weapon] += WEAPONS[pickup.weapon].magazine;
        if (collector.inventory.loadout.length < 4) collector.inventory.loadout.push(pickup.weapon);
        this.radio(`P${collector.id + 1} RECOVERED: ${WEAPONS[pickup.weapon].name}`, 2400);
      }
      pickup.body.destroy();
      return false;
    });
  }

  private explosion(x: number, y: number, radius: number, damage: number, player: PlayerRuntime, zombiesOnly = false) {
    const ring = this.add.circle(x, y, 12, 0xff8e2e, 0.75).setDepth(9200);
    this.tweens.add({ targets: ring, scale: radius / 12, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
    this.playTone(58, 0.18, 0.075, 'sawtooth');
    this.enemies.filter((enemy) => !enemy.dead && Phaser.Math.Distance.Between(x, y, enemy.body.x, enemy.body.y) < radius).forEach((enemy) => this.damageHostile(enemy, damage, player, WEAPONS.rocket));
    if (!zombiesOnly && this.mission.objectiveKind === 'nests') {
      this.nests.filter((nest) => !nest.dead && Phaser.Math.Distance.Between(x, y, nest.body.x, nest.body.y) < radius).forEach((nest) => this.damageHostile(nest, damage, player, WEAPONS.rocket));
    }
  }

  private destroyNest(nest: NestRuntime) {
    this.completeObjective(nest);
  }

  private completeObjective(nest: NestRuntime) {
    if (nest.dead) return;
    nest.dead = true;
    nest.bar.destroy();
    this.completedSites.add(nest.site);
    this.destroyedNests = this.completedSites.size;
    if (!nest.engaged) this.spawnWave(nest);
    const blast = this.add.circle(nest.body.x, nest.body.y, 25, this.mission.boss.accent, 0.85).setDepth(9100);
    this.tweens.add({ targets: blast, scale: 5, alpha: 0, duration: 650, onComplete: () => blast.destroy() });
    this.tweens.add({ targets: nest.body, alpha: 0, scale: 1.8, duration: 440, onComplete: () => nest.body.destroy() });
    const noun = this.mission.objectiveKind === 'nests' ? 'Nest neutralized' : this.mission.objectiveKind === 'rescues' ? 'Survivors secured' : 'Reactor shut down';
    this.radio(`COMMAND: ${noun} ${this.destroyedNests}/${this.mission.objectiveCount}. Checkpoint secured.`, 3300);
    this.playTone(420, 0.24, 0.06, 'sawtooth');
    const inventories = this.players.map((player) => cloneInventory(player.inventory)) as [InventoryState, InventoryState];
    this.currentSave = recordCheckpoint(this.currentSave, {
      missionId: this.props.missionId,
      seed: this.missionSeed,
      completedObjectives: this.destroyedNests,
      completedSites: [...this.completedSites],
      destroyedNests: this.mission.objectiveKind === 'nests' ? this.destroyedNests : undefined,
      teamPoints: this.score,
      health: [this.players[0].hp, this.players[1].hp],
      inventories,
    });
    this.props.onCheckpoint(this.currentSave);
    if (this.destroyedNests >= this.mission.objectiveCount) this.time.delayedCall(1800, () => this.spawnBoss());
  }

  private updateEnemies(time: number, seconds: number) {
    if (this.enemies.length > 40) {
      this.enemies = this.enemies.filter((e) => !e.dead);
    }
    this.enemies.forEach((enemy) => {
      if (enemy.dead) return;
      const def = ENEMIES[enemy.type];
      const targets = this.players.filter((player) => !player.downed && player.camouflagedUntil <= time);
      if (!targets.length) return;
      const target = targets.sort((a, b) => Phaser.Math.Distance.Between(enemy.body.x, enemy.body.y, a.body.x, a.body.y) - Phaser.Math.Distance.Between(enemy.body.x, enemy.body.y, b.body.x, b.body.y))[0];
      const distance = Phaser.Math.Distance.Between(enemy.body.x, enemy.body.y, target.body.x, target.body.y);
      if (target.body.x !== enemy.body.x) {
        enemy.body.setScale(target.body.x < enemy.body.x ? -1 : 1, 1);
      }
      if (def.ranged && distance < 330 && time > enemy.rangedReadyAt) {
        enemy.rangedReadyAt = time + 2200;
        this.tracer(enemy.body.x, enemy.body.y, target.body.x, target.body.y, 0x5cf0c5, 4);
        this.damagePlayer(target, def.damage);
      } else if (distance > def.radius + 20 && (!def.ranged || distance > 220)) {
        const angle = Phaser.Math.Angle.Between(enemy.body.x, enemy.body.y, target.body.x, target.body.y);
        enemy.body.x += Math.cos(angle) * def.speed * difficultyScale[this.props.difficulty] * seconds;
        enemy.body.y += Math.sin(angle) * def.speed * difficultyScale[this.props.difficulty] * seconds;
      } else if (distance <= def.radius + 20 && time > enemy.hitReadyAt) {
        enemy.hitReadyAt = time + 900;
        this.damagePlayer(target, def.damage);
      }
      enemy.body.setDepth(enemy.body.y);
    });
  }

  private updateBoss(time: number, seconds: number) {
    const boss = this.boss;
    if (!boss || boss.dead) return;
    const living = this.players.filter((player) => !player.downed);
    if (!living.length) return;
    const target = living.sort((a, b) => Phaser.Math.Distance.Between(boss.body.x, boss.body.y, a.body.x, a.body.y) - Phaser.Math.Distance.Between(boss.body.x, boss.body.y, b.body.x, b.body.y))[0];
    const distance = Phaser.Math.Distance.Between(boss.body.x, boss.body.y, target.body.x, target.body.y);
    if (distance > 360) {
      const angle = Phaser.Math.Angle.Between(boss.body.x, boss.body.y, target.body.x, target.body.y);
      boss.body.x += Math.cos(angle) * this.mission.boss.speed * seconds;
      boss.body.y += Math.sin(angle) * this.mission.boss.speed * seconds;
    }
    if (time >= boss.attackReadyAt) {
      boss.attackReadyAt = time + (boss.hp / boss.maxHp <= this.mission.boss.phaseTwoAt ? 2900 : 3500);
      this.minigunSweep(boss, target);
    }
    if (boss.hp / boss.maxHp <= this.mission.boss.phaseTwoAt && time >= boss.toxicReadyAt) {
      boss.toxicReadyAt = time + 4300;
      if (this.props.missionId === 'dead-harvest') this.toxicBarrage();
      else if (this.props.missionId === 'broken-convoy') this.seismicCharges();
      else this.containmentPulse();
    }
    boss.body.setDepth(boss.body.y);
  }

  private minigunSweep(boss: BossRuntime, target: PlayerRuntime) {
    const originX = boss.body.x;
    const originY = boss.body.y - 10;
    const targetX = target.body.x;
    const targetY = target.body.y;
    const line = this.add.graphics().setDepth(9500).lineStyle(8, 0xffb347, 0.3).lineBetween(originX, originY, targetX, targetY);
    this.radio(`${this.mission.boss.name.toUpperCase()}: MINIGUN SPIN-UP — BREAK THE FIRING LINE`, 1500);
    this.time.delayedCall(780, () => {
      if (boss.dead || this.ended) { line.destroy(); return; }
      line.clear().lineStyle(5, 0xffe0a6, 0.95).lineBetween(originX, originY, targetX, targetY);
      const firingLine = new Phaser.Geom.Line(originX, originY, targetX, targetY);
      const hitArea = new Phaser.Geom.Circle(0, 0, 52);
      this.players.filter((player) => !player.downed).forEach((player) => {
        hitArea.setPosition(player.body.x, player.body.y);
        if (Phaser.Geom.Intersects.LineToCircle(firingLine, hitArea)) this.damagePlayer(player, 30 * difficultyScale[this.props.difficulty]);
      });
      if (this.settings.screenShake) this.cameras.main.shake(220, 0.006);
      this.time.delayedCall(240, () => line.destroy());
    });
  }

  private toxicBarrage() {
    this.radio('PHASE TWO: TOXIC BARRAGE — KEEP MOVING', 1900);
    this.players.filter((player) => !player.downed).forEach((player) => {
      const x = player.body.x + (this.random() - 0.5) * 80;
      const y = player.body.y + (this.random() - 0.5) * 80;
      const body = this.add.graphics().setDepth(y - 1).fillStyle(0x53e4c7, 0.26).fillCircle(x, y, 68).lineStyle(3, 0x5df4d5, 0.8).strokeCircle(x, y, 68);
      this.hazards.push({ body, x, y, expiresAt: this.missionTime + 5200, tickAt: this.missionTime + 750, radius: 68, damage: 8 });
    });
  }

  private seismicCharges() {
    this.radio('PHASE TWO: SEISMIC CHARGES — CLEAR THE ORANGE ZONES', 1900);
    this.players.filter((player) => !player.downed).forEach((player) => {
      const x = player.body.x + (this.random() - 0.5) * 120;
      const y = player.body.y + (this.random() - 0.5) * 120;
      const body = this.add.graphics().setDepth(y - 1).fillStyle(0xff6b3d, 0.18).fillCircle(x, y, 82).lineStyle(4, 0xffa03d, 0.9).strokeCircle(x, y, 82);
      this.hazards.push({ body, x, y, expiresAt: this.missionTime + 3900, tickAt: this.missionTime + 900, radius: 82, damage: 12 });
    });
  }

  private containmentPulse() {
    this.radio('PHASE TWO: CONTAINMENT PULSE — KEEP MOVING', 1900);
    for (let index = 0; index < 4; index++) {
      const living = this.players[index % this.players.length];
      const x = Phaser.Math.Clamp(living.body.x + (this.random() - 0.5) * 360, 80, WORLD_W - 80);
      const y = Phaser.Math.Clamp(living.body.y + (this.random() - 0.5) * 300, 100, WORLD_H - 80);
      const body = this.add.graphics().setDepth(y - 1).fillStyle(0x62efff, 0.15).fillCircle(x, y, 62).lineStyle(4, 0xb7ffff, 0.84).strokeCircle(x, y, 62);
      this.hazards.push({ body, x, y, expiresAt: this.missionTime + 4500, tickAt: this.missionTime + 650, radius: 62, damage: 10 });
    }
    for (let index = 0; index < 3; index++) this.spawnEnemy(index === 2 ? 'armored' : 'runner', { x: 1860 + index * 70, y: 680 + index * 80 });
  }

  private updateHazards(time: number) {
    this.hazards = this.hazards.filter((hazard) => {
      if (time >= hazard.expiresAt) { hazard.body.destroy(); return false; }
      if (time >= hazard.tickAt) {
        hazard.tickAt = time + 700;
        this.players.filter((player) => !player.downed && Phaser.Math.Distance.Between(player.body.x, player.body.y, hazard.x, hazard.y) < hazard.radius).forEach((player) => this.damagePlayer(player, hazard.damage));
      }
      return true;
    });
  }

  private useAbility(player: PlayerRuntime, time: number) {
    if (player.specialist === 'scout') {
      player.camouflagedUntil = time + 4800 + this.props.save.upgrades.camouflage * 600;
      player.abilityReadyAt = time + 16000;
      player.body.setAlpha(0.36);
      this.time.delayedCall(4800 + this.props.save.upgrades.camouflage * 600, () => { if (!player.downed) player.body.setAlpha(1); });
      this.radio('SCOUT: CAMOUFLAGE ACTIVE', 1300);
      return;
    }
    player.abilityReadyAt = time + 18500;
    const turret = makeUnit(this, player.body.x + 34, player.body.y + 18, 0x5d6b5e, 12, 0xffb347).setScale(0.8);
    const tier = this.props.save.upgrades.turret;
    const expires = time + 6500 + tier * 900;
    const turretInventory: InventoryState = {
      unlocked: ['rifle'],
      loadout: ['rifle'],
      ammo: { pistol: Infinity, rifle: Infinity, shotgun: 0, sniper: 0, flamethrower: 0, rocket: 0, disintegrator: 0, minigun: 0 },
    };
    const timer = this.time.addEvent({ delay: Math.max(200, 440 - tier * 55), loop: true, callback: () => {
      if (this.missionTime >= expires) { timer.remove(); turret.destroy(); return; }
      const turretOperator: PlayerRuntime = { ...player, body: turret, fireReadyAt: 0, inventory: turretInventory, currentSlot: 0, kills: 0 };
      this.fire(turretOperator, this.missionTime);
      player.kills += turretOperator.kills;
    } });
    this.radio('HEAVY: TURRET DEPLOYED', 1300);
  }

  private damagePlayer(player: PlayerRuntime, rawDamage: number) {
    if (player.downed || this.victoryImmunity) return;
    const armor = this.props.save.upgrades.armor * 0.05;
    player.hp -= rawDamage * (1 - armor);
    player.body.setAlpha(0.56);
    this.time.delayedCall(80, () => {
      if (!player.downed) {
        const isCamouflaged = player.specialist === 'scout' && this.missionTime < player.camouflagedUntil;
        player.body.setAlpha(isCamouflaged ? 0.36 : 1);
      }
    });
    if (player.hp <= 0) {
      player.hp = 0;
      player.downed = true;
      player.downedAt = this.missionTime;
      this.radio(`P${player.id + 1} DOWN — teammate revive required`, 2600);
    }
  }

  private revive(reviver: PlayerRuntime, target: PlayerRuntime) {
    target.downed = false;
    target.hp = target.maxHp * 0.36;
    target.body.setAlpha(1).setAngle(0);
    reviver.revives++;
    this.radio(`P${reviver.id + 1}: OPERATOR REVIVED`, 1800);
  }

  private killBoss(boss: BossRuntime, player: PlayerRuntime) {
    if (boss.dead) return;
    boss.dead = true;
    this.victoryImmunity = true;
    this.hazards.forEach((hazard) => hazard.body.destroy());
    this.hazards = [];
    player.kills++;
    this.score++;
    for (let i = 0; i < 8; i++) this.time.delayedCall(i * 100, () => this.explosion(boss.body.x + (this.random() - 0.5) * 100, boss.body.y + (this.random() - 0.5) * 80, 75, 0, player, true));
    this.tweens.add({ targets: boss.body, alpha: 0, scale: 1.4, duration: 1200, onComplete: () => boss.body.destroy() });
    const reward = this.props.missionId === 'dead-harvest' ? 'DISINTEGRATOR RECOVERED' : this.props.missionId === 'broken-convoy' ? 'LABORATORY ROUTE OPEN' : 'XM-8 MINIGUN RECOVERED';
    this.radio(`COMMAND: ${this.mission.boss.name.toUpperCase()} TERMINATED. ${reward}.`, 4200);
    this.playTone(82, 0.65, 0.1, 'sawtooth');
    this.time.delayedCall(1800, () => this.finish(true));
  }

  private updateCamera(_time: number, seconds = 0.016) {
    const living = this.players.filter((player) => !player.downed);
    const relevant = living.length ? living : this.players;
    const middleX = relevant.reduce((sum, player) => sum + player.body.x, 0) / relevant.length;
    const middleY = relevant.reduce((sum, player) => sum + player.body.y, 0) / relevant.length;
    const separation = relevant.length > 1 ? Phaser.Math.Distance.Between(relevant[0].body.x, relevant[0].body.y, relevant[1].body.x, relevant[1].body.y) : 0;
    const zoom = Phaser.Math.Clamp(1.04 - separation / 1300, 0.72, 1.03);
    this.cameras.main.zoom = Phaser.Math.Linear(this.cameras.main.zoom, zoom, 0.04);
    this.cameras.main.centerOn(Phaser.Math.Linear(this.cameras.main.midPoint.x, middleX, 0.09), Phaser.Math.Linear(this.cameras.main.midPoint.y, middleY, 0.09));
    if (separation > 690 && relevant.length > 1) {
      const leader = relevant[0], follower = relevant[1];
      const angle = Phaser.Math.Angle.Between(follower.body.x, follower.body.y, leader.body.x, leader.body.y);
      const tetherSpeed = 175 * seconds;
      follower.body.x += Math.cos(angle) * tetherSpeed;
      follower.body.y += Math.sin(angle) * tetherSpeed;
    }
  }

  private updateHud(time: number) {
    this.statusText.setText(`SCORE ${String(this.score).padStart(4, '0')}`);
    const objectiveLabel = this.mission.objectiveKind === 'nests' ? 'NESTS NEUTRALIZED' : this.mission.objectiveKind === 'rescues' ? 'SURVIVORS SECURED' : 'REACTORS SHUT DOWN';
    this.objectiveText.setText(this.boss ? `ELIMINATE ${this.mission.boss.name.toUpperCase()}` : `${objectiveLabel}  ${this.destroyedNests} / ${this.mission.objectiveCount}`);
    this.playerHud.setText(this.players.map((player) => {
      const weapon = player.inventory.loadout[player.currentSlot] ?? 'pistol';
      const ammo = weapon === 'pistol' ? '∞' : player.inventory.ammo[weapon];
      const ability = Math.max(0, Math.ceil((player.abilityReadyAt - time) / 1000));
      return `P${player.id + 1} ${player.specialist.toUpperCase()}  HP ${Math.ceil(player.hp)}/${Math.ceil(player.maxHp)}  ${WEAPONS[weapon].shortName} ${ammo}  ABILITY ${ability || 'READY'}`;
    }).join('\n'));
    this.bossHud.setText(this.boss && !this.boss.dead ? `${this.mission.boss.name.toUpperCase()}  ${Math.max(0, Math.ceil((this.boss.hp / this.boss.maxHp) * 100))}%\n${this.boss.hp / this.boss.maxHp <= this.mission.boss.phaseTwoAt ? `PHASE 2 · ${this.mission.boss.phaseTwoName.toUpperCase()}` : 'PHASE 1 · MINIGUN SWEEP'}` : '');
    if (time > this.subtitleUntil) this.radioText.setText('').setVisible(false);
    this.drawMinimap();
  }

  private drawMinimap() {
    const width = 154, height = 94, x = this.scale.width - width - 24, y = 24;
    this.minimap.clear().fillStyle(0x07100d, 0.82).fillRect(x, y, width, height).lineStyle(2, 0xffb347, 0.65).strokeRect(x, y, width, height);
    const dot = (wx: number, wy: number, color: number, radius: number) => this.minimap.fillStyle(color).fillCircle(x + (wx / WORLD_W) * width, y + (wy / WORLD_H) * height, radius);
    this.nests.filter((nest) => !nest.dead).forEach((nest) => dot(nest.body.x, nest.body.y, 0x55e5d0, 4));
    this.enemies.filter((enemy) => !enemy.dead).slice(0, 60).forEach((enemy) => dot(enemy.body.x, enemy.body.y, 0xdf624b, 1.4));
    if (this.boss && !this.boss.dead) dot(this.boss.body.x, this.boss.body.y, 0xff483e, 5);
    this.players.forEach((player, index) => dot(player.body.x, player.body.y, index ? 0x55e5d0 : 0xffb347, 3));
  }

  private radio(message: string, duration: number) {
    if (!this.settings.subtitles) return;
    this.radioText.setText(message).setVisible(true);
    this.subtitleUntil = this.missionTime + duration;
  }

  private playTone(frequency: number, duration: number, intensity: number, type: OscillatorType, channelVolume = this.settings.soundVolume) {
    if (channelVolume <= 0 || typeof window === 'undefined') return;
    try {
      this.audio ??= new AudioContext();
      if (this.audio.state === 'suspended') void this.audio.resume();
      const oscillator = this.audio.createOscillator();
      const gain = this.audio.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, this.audio.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(32, frequency * 0.72), this.audio.currentTime + duration);
      const volume = Math.max(0.0001, intensity * channelVolume);
      gain.gain.setValueAtTime(volume, this.audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audio.currentTime + duration);
      oscillator.connect(gain).connect(this.audio.destination);
      oscillator.onended = () => {
        try {
          oscillator.disconnect();
          gain.disconnect();
        } catch { /* Audio node disconnect */ }
      };
      oscillator.start();
      oscillator.stop(this.audio.currentTime + duration);
    } catch { /* Audio is optional when browser autoplay policy blocks it. */ }
  }

  private updateAdaptiveAudio(time: number) {
    if (this.settings.musicVolume <= 0 || time < this.musicReadyAt || typeof window === 'undefined') return;
    const pressure = this.boss ? 3 : this.enemies.filter((enemy) => !enemy.dead).length > 30 ? 2 : 1;
    this.musicReadyAt = time + (pressure === 3 ? 520 : pressure === 2 ? 790 : 1280);
    this.playTone(pressure === 3 ? 74 : pressure === 2 ? 92 : 110, 0.16, 0.045, 'sine', this.settings.musicVolume);
  }

  private finish(won: boolean) {
    if (this.ended) return;
    this.ended = true;
    const outcome: MissionOutcome = {
      score: this.score,
      missionId: this.props.missionId,
      kills: [this.players[0].kills, this.players[1].kills],
      revives: [this.players[0].revives, this.players[1].revives],
      accuracy: this.players.map((player) => player.shots ? Math.min(100, Math.round((player.hits / player.shots) * 100)) : 0) as [number, number],
      inventories: this.players.map((player) => cloneInventory(player.inventory)) as [InventoryState, InventoryState],
      won,
    };
    this.time.delayedCall(500, () => this.props.onFinish(outcome));
  }
}

export interface MissionGameController {
  destroy: () => void;
  togglePause: (force?: boolean) => void;
  updateSettings: (settings: GameSettings) => void;
}

export function createMissionGame(host: HTMLElement, props: GameCanvasProps): MissionGameController {
  const scene = new MissionScene(props);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    backgroundColor: '#111915',
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    input: { gamepad: true },
    render: { antialias: true, pixelArt: false },
    scene: [scene],
  });
  return {
    destroy: () => game.destroy(true),
    togglePause: (force?: boolean) => scene.togglePause(force),
    updateSettings: (settings) => scene.updateSettings(settings),
  };
}
