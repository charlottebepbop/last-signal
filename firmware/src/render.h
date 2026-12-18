// Drawing. A port of src/render.ts and src/pixels.ts onto a 240x135 RGB565 buffer.
#pragma once
#include <stdint.h>

#include "game.h"

namespace ls {

constexpr int screenW = 240, screenH = 135;
extern uint16_t fb[screenW * screenH];  // r in the top 5 bits, b in the low 5

void draw(const Game &g, double now);
// Device only: the browser page shows these outside the canvas.
void drawTitleExtras(unsigned best, bool silent);

}  // namespace ls
