# Extermination Protocol v1.0.0

This branch archives the Phaser edition of Extermination Protocol. Play the three-mission campaign solo with an AI partner or in local co-op. The game runs as a static site built with React, TypeScript, Phaser and Vite.

## Deploy the web release

1. Download **extermination-protocol-v1.0.0-web.zip** and its **.sha256** file from the [v1.0.0 release](https://github.com/tlolabs/extermination-protocol/releases/tag/v1.0.0).
2. In the download directory, run `shasum -a 256 -c extermination-protocol-v1.0.0-web.zip.sha256`. Extract the ZIP after the check passes.
3. Back up the existing site. Upload the extracted files to the DreamHost web directory for `zombiesv1.tlolabs.com` over SFTP. Keep the directory structure intact, with `index.html` at the web root. Upload assets before replacing the HTML.
4. Check the HTTPS home page, start a mission and confirm that `/share-card.jpg` and `/apple-touch-icon.png` load without authentication.

The ZIP contains the built game. It needs no server-side JavaScript or game engine installation. Use an HTTP server for local testing. Opening the HTML as a file can block module loading.

Game assets use relative links for staging under a directory. The canonical URL and social previews point to `https://zombiesv1.tlolabs.com/`. The release includes a 1200 × 630 share card, a 180 × 180 Apple touch icon, SVG and PNG favicons, and web app icons. On iOS, use Safari’s **Add to Home Screen** to create a shortcut.

## Build from source

Use Node.js 22.13 or later on the 22.x LTS line, or a compatible newer LTS release.

```sh
npm ci
npm run dev
```

For a release build, run the following checks.

```sh
npm run typecheck
npm run lint
npm test
npm run package:web
```

`npm run package:web` builds `dist/`, checks the share metadata and icon dimensions, verifies the ZIP contents and writes the archive and SHA-256 file to `release/`. Use `npm run preview` to serve `dist/` locally. For a directory build alone, run `npm run build`.

## Controls

| Input | Move | Fire | Ability | Revive or interact | Weapons |
| --- | --- | --- | --- | --- | --- |
| Player 1 | WASD | Space or hold the mouse button | Q | E | 1–4 |
| Player 2 | Arrow keys | Numpad 0 | Numpad 1 | Numpad Enter | Numpad 4–7 |
| Gamepad | Left stick | A | B | X | D-pad |
| Touch, player 1 | Drag the left stick | Fire | Ability | Use | Swap |

Use **Pause** or Escape to pause. Switching away pauses the mission. Change keyboard bindings in Tactical Settings. Assigning an occupied key swaps the two actions. A service pistol remains available when all equipped weapons run dry.

## Campaign

1. **Dead Harvest** — Destroy three infection nests and defeat the Harvester. Watch for toxic barrages.
2. **Broken Convoy** — Hold three survivor positions and defeat the Warden. Avoid seismic charges.
3. **Zero Hour** — Clear the guards, hold the interact control near each reactor and defeat Patient Zero. Watch for containment pulses and reinforcements.

The first countryside clear unlocks the VX Disintegrator. Repeat clears grant more energy cells. Completing Zero Hour unlocks the XM-8 minigun for replay.

Campaign progress, upgrades, loadouts, a single field checkpoint, settings and statistics stay in local browser storage for the current site. A checkpoint is recorded after each objective. If storage is unavailable, the game warns you and keeps progress in memory for that session.
