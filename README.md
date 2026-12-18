# Last Signal

A keyboard-only railway dispatcher arcade game for a 240×135 screen. The browser prototype uses a native 240×135 canvas, enlarged with nearest-neighbor scaling. The game and all art and audio run locally, with only the high score and mute preference stored in this browser.

**[Play it in your browser](https://charlottebepbop.github.io/last-signal/)**

![Title screen: a steam engine waits at a red signal at night](docs/title.png)

![Shift 6: two engines, a linked pair of switches and a jam warning](docs/play.png)

## Play

Press **Space** to start, pause or resume. After game over, **Space** starts a new run at Shift 1 and **R** retries the failed shift if you still have a replay. Route each engine from left to right to the station with its color and symbol. Arrows show where the switches currently lead. The nose of a train commits as it reaches each switch.

| Key | Action |
| --- | --- |
| Q / A | Top / bottom entry: toggle between straight and crossover |
| W / S | Top / bottom exit: toggle the destination fork |
| R | Pause with Space first, then press R or click Restart shift. Also available at game over. One replay per run restores the shift's starting score, hearts, chain, switches, train schedule and signal events. |
| H | Open or close the guide, freezing play |
| M | Toggle sound |
| F | Toggle fullscreen (or fill the available frame) |

The HUD reads **1 RETRY** until the replay is spent, then **R USED** for the rest of the run. Restart is disabled during live play, in the guide, on the title screen and during the countdown between shifts. Closing the game ends your run.

Each wrong delivery or collision costs one heart and breaks your chain. Deliveries earn 100 points times the chain (up to 5×); express trains pay double. A perfect shift adds 500 points and restores one heart, up to three.

## Signals

- Shift 1 suggests switches. Shift 2 adds express trains. There is no last shift. Train count tops out at 12 in Shift 7 and speed stops increasing at Shift 8.
- From Shift 3, a chime, countdown and yellow `!` give 1.4 seconds of warning before a signal jams. Two trains need opposite settings. Wait for the first nose to pass and pre-set the second route before the jam, or spend a tap repairing the red signal and another to flip it. An unrepaired signal unfreezes at the second train's decision deadline.
- The Shift 4 clear screen introduces the purple pair. Starting in Shift 5, **SOON** announces a temporary interlock. During **LINKED**, pressing either purple `+` switch flips both. Normal control returns when the pair separates, without undoing your changes. Entrance pairs appear first, exit pairs from Shift 8 and mixed entrance/exit pairs from Shift 9. There are two link windows from Shift 8 and three from Shift 11.

## Run locally

Use Node.js 22.24+ or 24+ with npm.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. `npm test` exercises the simulation.

## Reproduce the 20-shift play-test

`npm run playtest -- audit.txt` runs the actual simulation at 60 frames per second with a detailed trace for seed 42 and a loss-free check across seeds 1–100. The bot considers only engines on screen and the current switches and interlocks. Each decision takes 24 simulation frames (0.4 seconds) before its key lands. It cannot pause or use a replay.

The audit records the clean run and separately skips each keypress once, letting the bot recover. For every lost heart it verifies both traces from identical shift-start snapshots and checks that the input prefix before the skipped key matches. The report lists the loss time, the key to restore, and the full alternative sequence. This demonstrates avoidability for those trials, not every possible random schedule.

## Standalone HTML

`npm run build` type-checks the game and creates a single `dist/index.html` with embedded graphics, fonts, styles and code. You can rename it `Last-Signal.html` and double-click it to play offline. Only the HTML file is needed to play; no server or Node.js installation is required.

`src/game.ts` is the browser-independent simulation. `src/render.ts` and `src/pixels.ts` draw the game, using the original pixel backgrounds in `src/assets/`. `src/main.ts` handles browser input, sound and timing. No device firmware or flashing steps are included.

## Cardputer

`firmware/` holds a C++ port for the M5Stack Cardputer ADV. It plays the same game on the device's own screen and keys. See [firmware/README.md](firmware/README.md).

## Licence

Code and art are under the [MIT licence](LICENSE). The fonts, IBM Plex Mono and Press Start 2P, are under the SIL Open Font License. The standalone HTML file includes both licence texts.
