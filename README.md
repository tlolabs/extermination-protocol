# Extermination Protocol

A local-first 2.5D military zombie shooter built with Phaser, TypeScript, React, and Vite/Vinext.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by the development server. Use `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` for verification.

## Deploy to DreamHost

Create the static production package:

```bash
npm run build:dreamhost
```

Upload **the contents** of `dist-dreamhost/` to the website directory assigned to your domain in DreamHost—not the enclosing `dist-dreamhost` folder. Connect with SFTP on port 22 using the credentials shown under **Manage Websites → Content** in the DreamHost panel. After uploading, `index.html` should be directly inside a path such as `/home/username/example.com/`.

The build expects to be served from the root of a domain or subdomain. If the site already contains files, back them up before replacing anything. Game saves remain local to each visitor's browser.

## Controls

- Player 1: WASD to move, Space to fire, Q for the specialist ability, E to revive, and 1–4 to select weapons.
- Player 2: Arrow keys to move, Numpad 0 to fire, Numpad 1 for the ability, Numpad Enter to revive, and Numpad 4–7 to select weapons.
- Gamepad: Left stick to move, A to fire, B for the ability, X to revive, and the D-pad to select weapons.
- Escape pauses the mission.

Keyboard actions can be rebound from Tactical Settings. In solo mode, the second specialist follows, fights, revives, and uses abilities automatically.

## Campaign

The three-mission campaign unlocks in order:

1. **Dead Harvest** — destroy three randomized countryside infection nests, survive their counterattack waves, and defeat the Harvester. Its second phase adds toxic barrages.
2. **Broken Convoy** — hold three randomized city survivor positions, then defeat the Warden. Its second phase adds seismic charge fields.
3. **Zero Hour** — clear and shut down three randomized laboratory reactor controls, then defeat Patient Zero. Its second phase adds containment pulses and reinforcements.

Every boss uses telegraphed sweeps from a visible eight-barrel minigun. The first countryside clear unlocks the VX Disintegrator; repeat clears award energy cells. Completing Zero Hour unlocks the XM-8 minigun for replay.

Progress, upgrades, loadouts, checkpoints, settings, and statistics are stored in the browser. Type the classified code on the title screen to unlock the VX Disintegrator early.
