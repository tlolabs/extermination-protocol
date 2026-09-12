# Engineering Review and Remediation Record

Persistent working record for the autonomous review, repair, refactor, and optimization of **Extermination Protocol**.

---

## 1. Repository Assessment

* **Product Description**: A local-first 2.5D military zombie survival shooter with local co-op, AI companion, 3-mission campaign, weapon unlocks, upgrades, tactical retro-military UI styling, and procedural Web Audio synthesis.
* **Technology Stack**:
  * Engine: Phaser 3.90 (canvas/WebGL rendering, custom vector/audio simulation)
  * Framework: React 19, TypeScript 5.9, Vite 8, Vinext 1.0 (Next.js-compatible app router)
  * Styling: Tailwind CSS 4, custom CSS with responsive design and military theme variables
  * Audio: Web Audio API procedural oscillator synthesis (zero external audio assets)
* **Targets & Deployments**:
  * Cloudflare Pages / Workers (via Vinext / Wrangler)
  * Static deployment (DreamHost / Apache / Nginx static hosting via `npm run build:dreamhost`)
  * Browser local-first persistence via `localStorage`
* **Test & Quality Infrastructure**:
  * Vitest 3.2 for unit tests
  * TypeScript 5.9 strict type checking
  * Oxlint 1.76 + Oxfmt 0.61 for high-performance static analysis and formatting

---

## 2. Baseline Build and Test Status

* **`git status`**: Initialized clean git tracking at baseline commit `0f338df`.
* **`npm run typecheck` (`tsc --noEmit`)**: Pass (0 errors).
* **`npm test` (`vitest run`)**: Pass (1 test file, 8 tests passed in 166ms).
* **`npm run lint` (`oxlint`)**: Passed on existing narrow subset (5 files), but **failed with 19 errors** when run on the whole repository due to unused UI scaffolding files in `components/ui/` and missing ignore patterns for `dist-dreamhost/`.
* **`npm run build:dreamhost`**: Succeeded in 379ms.
* **`npm run build` (`vinext build`)**: Succeeded in ~4.3s.

---

## 3. Problems Discovered & Prioritization

| ID | Category | Severity | Priority | Description | Root Cause |
|---|---|---|---|---|---|
| **BUG-01** | Correctness | Critical | P1 | Boss minigun sweep cannot be dodged ("break the firing line") | Damage line is recomputed with live player coordinates at T+780ms instead of locked telegraph vector. |
| **BUG-02** | Correctness | Critical | P1 | Solo AI companion stops shooting permanently when initial weapon ammo runs out | Companion AI lacks weapon switching logic; gets stuck on an empty weapon slot. |
| **BUG-03** | Reliability | High | P1 | Solo AI companion stops 110px away and fails to revive downed player | Companion stopping distance to leader is 110px, but revive trigger distance requires < 64px. |
| **BUG-04** | Correctness | High | P1 | Companion wanders outside world bounds | Companion velocity is not clamped to map boundaries (`WORLD_W`, `WORLD_H`). |
| **BUG-05** | Logic / Exploit | High | P1 | Explosive weapons instantly complete non-nest objectives (hostages & reactors) | `damageHostile` called on all `nests` within explosion radius without checking `objectiveKind === 'nests'`. |
| **BUG-06** | Correctness | Medium | P2 | Heavy sentry turret consumes personal player ammunition at 5 rps | Turret dummy player references real player inventory; fires whatever weapon player is holding. |
| **BUG-07** | Correctness | Medium | P2 | Shotgun fires produce accuracy values over 100% (up to 700%) on results screen | Trigger pull increments `player.shots` by 1, but pellet hits increment `player.hits` up to 7 times. |
| **BUG-08** | Feature Gap | Medium | P2 | Weapon `pierce` mechanic defined but never implemented | Anti-Materiel Rifle, Minigun, and VX Disintegrator have `pierce` stats but bullet loop only damages 1 target. |
| **BUG-09** | Reliability | Medium | P2 | Post-boss victory wipe during 1.8s delay | Living enemies and hazards still damage players after boss death before `finish(true)` fires. |
| **BUG-10** | Data Integrity | High | P2 | Checkpoint saves use stale initial save snapshot | `onCheckpoint` in `PhaserScene` calls `recordCheckpoint(this.props.save)` using initial prop snapshot instead of latest state. |
| **BUG-11** | UX / Trap | High | P2 | Players trapped in unwinnable checkpoints cannot restart mission | No option in UI or game model to clear checkpoint or restart mission from beginning. |
| **BUG-12** | Input Bug | High | P2 | Gamepad locks out keyboard WASD movement | `movement()` unconditionally returns stick values when gamepad is connected, even if stick is centered. |
| **BUG-13** | Input Bug | Medium | P2 | Gamepad stick drift | No deadzone threshold on analog sticks. |
| **BUG-14** | Input Bug | Medium | P2 | Key remapping fails for number keys | `phaserKey` doesn't map `Digit1..9` to Phaser's `ONE..NINE` KeyCodes. |
| **BUG-15** | Audio Bug | Medium | P3 | AudioContext suspended / volume clamp DOMException / node memory leak | Browser autoplay policies suspend AudioContext without resume; zero volume throws on exponential ramp; nodes not disconnected. |
| **BUG-16** | Performance | High | P3 | Memory leak: `this.enemies` array never prunes dead enemies | Hundreds of dead enemy containers accumulate in `this.enemies`, evaluated 8 times per frame in 60fps loops. |
| **BUG-17** | Dead Code | Medium | P4 | 55 unused scaffolding UI components in `components/ui/` and 14 unused npm packages | Leftover from initial template setup; causes oxlint failures and package bloat. |
| **BUG-18** | UI / A11y | Medium | P4 | Missing objective visual indicators, in-game pause modal, and accessible input labels | No visual progress bars on objectives; ESC only shows small text subtitle; setting checkboxes lack label association. |

---

## 4. Planned Remediation Order

1. **Clean Project Scaffolding & Dependencies**:
   - Prune unused UI files and unneeded dependencies.
   - Update `.gitignore`, `.oxlintrc.json`, and lint scripts for full project coverage.
2. **Core Game Model & State**:
   - Improve `migrateSave` sanitization.
   - Add mission restart / checkpoint reset utility functions.
   - Optimize `selectAutoTarget` to $O(N)$ single pass.
   - Add unit test coverage in `lib/game-model.test.ts`.
3. **Phaser Game Engine & Combat Simulation**:
   - Fix boss telegraph dodge mechanic.
   - Implement weapon penetration (`pierce`).
   - Fix shotgun accuracy calculation.
   - Fix companion AI (weapon management, revive navigation, map clamping).
   - Fix turret ammunition independence.
   - Fix objective damage validation (non-nests unaffected by explosives).
   - Implement dead enemy pruning to eliminate memory leaks.
   - Fix AudioContext lifecycle, node disconnects, and auto-resume.
   - Fix gamepad deadzones, keyboard concurrency, and mouse fire support.
4. **UI, Shell & Usability**:
   - Fix checkpoint state snapshot freshness.
   - Add interactive in-game Pause Modal with Resume, Restart, Settings, and Abort.
   - Add visual objective indicators (HP / hold progress).
   - Add "Restart Operation" button on title/deployment when checkpoint is present.
   - Add "Reset Campaign" in Tactical Settings.
   - Fix accessibility on settings checkboxes and keybindings.
5. **Continuous Verification & Optimization**:
   - Run typecheck, full linting, unit tests, and both build targets.
   - Re-audit for regressions or remaining issues.

---

## 5. Work Completed & Validation Log

*(In Progress)*
