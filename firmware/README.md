# Last Signal firmware for the M5Stack Cardputer ADV

The browser game, ported to C++. Same rules, same pictures, same 240x135 screen.

| File | What it holds |
| --- | --- |
| `src/game.cpp` | The rules. A line-by-line port of `../src/game.ts`. |
| `src/render.cpp` | The drawing. A port of `../src/render.ts` and `../src/pixels.ts`. |
| `src/art.h` | The two background pictures as RGB565. Made by `tools/art.py`. |
| `src/main.cpp` | Keys, sound, saved best score, the frame loop. |
| `src/probe.cpp` | A test hook over USB serial. |

## Keys

| Key | Action |
| --- | --- |
| `Q` `A` | Cross or go straight |
| `W` `S` | Pick the upper or lower station |
| `Space` | Start, pause, resume |
| `` ` `` (Esc) | Pause, or close help |
| `H` | Help |
| `R` | Replay the shift. Once per run, while paused or at game over. |
| `M` | Sound on or off |

## What differs from the browser

- The title screen shows the best score and the `H` and `M` keys. The web page shows them outside the canvas.
- No fullscreen key.
- Sounds are plain square and saw tones with no fade.
- The best score is saved between shifts, not on every point.

## Build and flash

Needs [PlatformIO](https://platformio.org/). Plug the Cardputer in and switch it on.

```sh
cd firmware
pio run -t upload
```

Flashing replaces the firmware on the device. It keeps the saved settings of other firmware
that uses the same partition table.

Tested with M5Cardputer 1.1.1, M5Unified 0.2.26 and M5GFX 0.2.33. A fresh install may pull
newer M5Unified and M5GFX versions. Those are not tested.

## Check the port against the browser game

```sh
host/check.sh 40
```

This builds the rules and the drawing for your computer. Three scripted players then run on
both the port and the original TypeScript. Every frame must give the same state, and every
sampled frame the same pixels. Needs Node 22.6 or later, Python 3 and a C++17 compiler.

To run a script on the device itself, see `host/device.py`.

## Change a background picture

Edit the PNG in `../src/assets`, then:

```sh
python3 tools/art.py ../src/assets src/art.h
```
