# Last Signal

A keyboard-only railway dispatcher arcade game for a 240×135 screen. The browser prototype uses a native 240×135 canvas, enlarged with nearest-neighbor scaling. The game and all art and audio run locally, with only the high score and mute preference stored in this browser.

## Play

Press **Space** to start, pause or resume. After game over, **Space** starts a new run at Shift 1 and **R** retries the failed shift. Route each engine from left to right to the station with its color and symbol. Gold arrows show where the switches currently lead. The nose of a train commits as it reaches each switch.

| Key | Action |
| --- | --- |
| Q / A | Top / bottom entry: toggle between straight and crossover |
| W / S | Top / bottom exit: toggle the destination fork |
| R | Restart the current shift, just like the Restart shift button. Restores its starting score, hearts, chain, switches, jam and train schedule. |
| H | Open or close the guide, freezing play |
| M | Toggle sound |
| F | Toggle fullscreen (or fill the available frame) |

The first shift suggests switches. Later shifts add faster express trains and jammed signals. Tap a jammed switch once to repair it, then again if needed to change its direction. Each wrong delivery or collision costs one heart and breaks your chain. Deliveries earn 100 points times the chain (up to 5×); express trains pay double. A perfect shift adds 500 points and restores one heart, up to three.

There is no last shift. Shifts have 12 trains from Shift 7 onward, and speed reaches its maximum at Shift 8. The schedules keep changing. Restart is disabled during the countdown between shifts to protect the points you just earned. Only the current shift is kept in memory; closing the game ends your run.

## Run locally

Use Node.js 22.24+ or 24+ with npm.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. `npm test` exercises the simulation.

## Standalone HTML

`npm run build` type-checks the game and creates a single `dist/index.html` with embedded graphics, fonts, styles and code. You can rename it `Last-Signal.html` and double-click it to play offline. Only the HTML file is needed to play; no server or Node.js installation is required.

`src/game.ts` is the browser-independent simulation. `src/render.ts` and `src/pixels.ts` draw the game, using the original pixel backgrounds in `src/assets/`. `src/main.ts` handles browser input, sound and timing. No device firmware or flashing steps are included.
