# Extermination Protocol v2.0.0

An isometric zombie survival campaign for [zombies.tlolabs.com](https://zombies.tlolabs.com/). Godot 4.8 runs the 3D battlefield, movement, AI, combat, objectives and evacuation. The React and TypeScript host handles menus, device input, audio, the HUD and local campaign saves. Vite packages both as a static website.

The orthographic camera sits at 45° yaw and 35.264° elevation. The projected ground axes run at 30° to the horizontal. Camera zoom changes the framing while preserving that angle. Movement follows screen directions, the mouse aims by projecting back into the world, and buildings fade when they obstruct the squad.

![The Heavy and Scout at the farmhouse crossroads in Dead Harvest, captured from the Godot web viewport](docs/isometric-view.png)

## Download a web release

| Edition | DreamHost site | Release files |
| --- | --- | --- |
| Godot v2.0.0 | `zombies.tlolabs.com` | [Web ZIP and checksum](https://github.com/tlolabs/extermination-protocol/releases/tag/v2.0.0) |
| Archived Phaser v1.0.0 | `zombiesv1.tlolabs.com` | [Web ZIP and checksum](https://github.com/tlolabs/extermination-protocol/releases/tag/v1.0.0) |

Download the `-web.zip` file and its `.sha256` file from the appropriate release. For the Godot edition, verify the files in the download directory with `shasum -a 256 -c extermination-protocol-v2.0.0-web.zip.sha256`. Extract the ZIP into the corresponding web root with `index.html` directly inside it. The web ZIP is ready to serve without a build.

## Development

Use Node.js 22.13 or newer, npm, and a **Godot 4.8** editor with the matching standard Web export templates installed. The build looks for `GODOT_BIN`, a project-local Mac editor under `.tools/godot`, `godot` or `godot4` on PATH, and the standard Mac application location. The editor and templates are local build tools and stay out of Git.

```sh
npm ci
npm run dev
```

Open the HTTP address printed by Vite. The dev command imports and exports Godot before starting the server. After changing the Godot project, run `npm run export:godot` again and redeploy the squad. For a standalone field exercise, open [godot/project.godot](godot/project.godot) and press F5. The full campaign and browser saves live in the web build.

## Deploy the website

```sh
npm run build
npm run preview
```

The production files are in `dist/`. On macOS or Linux with `zip` installed, `npm run package:web` also creates `build/Extermination-Protocol-Web.zip`. The archive opens directly at the site root. Neither command uploads anything.

For DreamHost, back up the existing site and transfer the **contents** of `dist/` to the document root assigned to `zombies.tlolabs.com`. Keep `index.html`, the images, the manifest and the `assets/`, `game-assets/` and `engine/` directories together. Serve over HTTPS. Use `application/wasm` for `.wasm` and `application/octet-stream` for `.pck`. Enable HTTP compression for WebAssembly where available. Update the engine HTML, JS, WASM and PCK together and revalidate them on subsequent releases. The single-threaded Compatibility export requires WebGL 2 and WebAssembly and does not require a cross-origin-isolated page. Opening the HTML directly from disk will fail.

If the host runs Apache with directory overrides enabled, [optional engine rules](docs/dreamhost-engine.htaccess) set the two MIME types, compress WebAssembly and scripts, and revalidate the engine files between releases. Merge them into `engine/.htaccess` only if the host needs them. The ZIP leaves your server configuration untouched.

The canonical URL and social metadata are in [index.html](index.html). The Share button uses the canonical address. The 1200 × 630 [link preview](public/share-card.jpg) must be reachable at `https://zombies.tlolabs.com/share-card.jpg`. The [180 × 180 Apple touch icon](public/apple-touch-icon.png), [SVG favicon](public/favicon.svg), 16 and 32 pixel PNG favicons, and [web app manifest](public/site.webmanifest) ship alongside the page. After release, verify the link preview in Messages and Add to Home Screen on iPhone.

## Controls

| Action | Player 1 | Player 2 | Standard controller | Touch |
| --- | --- | --- | --- | --- |
| Move | W A S D | Arrow keys | Left stick | Drag left stick |
| Fire | Space or left mouse | Num 0 | A | Hold crosshair |
| Specialist ability | Q | Num 1 | B | Shield |
| Interact or revive | Hold E | Hold Num Enter | Hold X | Hold hand |
| Weapons | 1–4 | Num 4–7 | D-pad | Cycle arrows |
| Pause or resume | Esc | Esc | Start | Pause, then Resume |

Hold Fire for assisted targeting or click a visible enemy to prioritize it. The Heavy deploys a turret. The Scout moves faster and uses camouflage. Solo play pairs either role with an AI partner. Local co-op supports a shared keyboard or two controllers. Touch controls operate player one. Bindings, camera zoom, interface scale, audio, screen shake, flashes, blood, color-safe markers and subtitles are adjustable from Settings.

## Campaign

1. **Dead Harvest** — destroy three infection nests and survive the Harvester's toxic barrage.
2. **Broken Convoy** — defend three groups of survivors downtown and dodge the Warden's seismic charges.
3. **Zero Hour** — clear infected from each reactor, hold Interact to shut down all three and survive Patient Zero's containment pulses.

Follow the numbered markers. Take cover or move out of the boss's firing line. After the boss falls, gather the surviving squad on the central helipad for three uninterrupted seconds. Walk over crates for weapons, ammunition and medical supplies. Spend points on squad upgrades and weapon mastery in the armory. The first farm clear unlocks the VX Disintegrator. The final mission unlocks the XM-8 minigun. The existing classified code still works from the title screen or Command Clearance in Settings.

Progress stays in each browser's local storage under `extermination-protocol-save-v1`. Existing saves retain their seeds, upgrades, equipment and checkpoints on the same origin. Each secured site updates the checkpoint. If the squad is overrun, points are banked once and spent ammunition is restored. A checkpoint with all objectives complete restarts at the boss. A different device, local preview URL or browser profile has its own save.

## Checks and assets

- `npm test` runs the dependency-free campaign and sharing checks, model tests, and headless React, input and save tests.
- `npm run test:godot` imports the project, runs the simulation and real camera tests, drives 18 seeded missions through the regular control inputs, and starts the main scene headlessly.
- `npm run typecheck` and `npm run lint` check the web host.
- `npm run check:web` checks the built assets, WebAssembly, pack sizes, metadata and icon pixels. It runs automatically after a production build.
- `npm run art` regenerates the branding, compressed mission backgrounds and baked terrain. Keep the PNG masters in `art/`, the title painting in `public/game-assets/dead-harvest.webp` and the source insignia in `public/insignia.svg`. [Art direction](docs/art-prompts.md) records the artwork prompts.

Godot and the host share [catalog.json](godot/catalog.json). Terrain generation, cover geometry and pathfinding share [arena.json](godot/arena.json). The original score loops from `public/game-assets/pulse.mp3`. Combat sounds use Web Audio. Godot and Barlow license notices ship in `engine/`.
