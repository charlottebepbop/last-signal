#include "render.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>

#include "art.h"

namespace ls {

uint16_t fb[screenW * screenH];

static constexpr uint16_t rgb(uint32_t c) {
  return (uint16_t)((((c >> 16) & 0xff) >> 3) << 11 | (((c >> 8) & 0xff) >> 2) << 5 | ((c & 0xff) >> 3));
}
static constexpr uint16_t ink = rgb(0x0b0c1e), white = rgb(0xfff3cf), gold = rgb(0xffbc42), gray = rgb(0xb2aecb),
                          violet = rgb(0xd99aff);
static constexpr uint16_t colors[4] = {rgb(0xff6054), rgb(0x54c3ff), rgb(0xffbd32), rgb(0x52edac)};
static const char *const names[4] = {"RED", "BLUE", "GOLD", "GREEN"};
static const uint8_t symbols[4][5] = {{14, 31, 31, 31, 14}, {31, 31, 31, 31, 31}, {4, 14, 14, 31, 31}, {4, 14, 31, 14, 4}};

// JavaScript's Math.round: halves go up.
static int jsRound(double v) { return (int)std::floor(v + 0.5); }

static void box(int x, int y, int w, int h, uint16_t color) {
  if (x < 0) w += x, x = 0;
  if (y < 0) h += y, y = 0;
  if (x + w > screenW) w = screenW - x;
  if (y + h > screenH) h = screenH - y;
  if (w <= 0 || h <= 0) return;
  for (int j = 0; j < h; j++) {
    uint16_t *row = fb + (y + j) * screenW + x;
    for (int i = 0; i < w; i++) row[i] = color;
  }
}

// For the few callers with fractions. The ESP32-S3 has no hardware double,
// so everything else stays on the integer box above.
static void boxf(double x, double y, int w, int h, uint16_t color) { box(jsRound(x), jsRound(y), w, h, color); }

// The browser fills the screen with #06041a at 60% before a panel.
static void shade() {
  for (uint16_t &p : fb) {
    const int r = ((0x06 >> 3) * 153 + (p >> 11) * 102 + 127) / 255;
    const int g = ((0x04 >> 2) * 153 + ((p >> 5) & 63) * 102 + 127) / 255;
    const int b = ((0x1a >> 3) * 153 + (p & 31) * 102 + 127) / 255;
    p = (uint16_t)(r << 11 | g << 5 | b);
  }
}

// Each column is a bit mask, with the least significant bit at the top.
static const uint8_t *glyph(char c) {
  static const uint8_t letters[26][5] = {
      {126, 9, 9, 9, 126},  {127, 73, 73, 73, 54}, {62, 65, 65, 65, 34},  {127, 65, 65, 65, 62}, {127, 73, 73, 73, 65},
      {127, 9, 9, 9, 1},    {62, 65, 73, 73, 122}, {127, 8, 8, 8, 127},   {65, 65, 127, 65, 65}, {32, 64, 65, 63, 1},
      {127, 8, 20, 34, 65}, {127, 64, 64, 64, 64}, {127, 2, 12, 2, 127},  {127, 4, 8, 16, 127},  {62, 65, 65, 65, 62},
      {127, 9, 9, 9, 6},    {62, 65, 81, 33, 94},  {127, 9, 25, 41, 70},  {38, 73, 73, 73, 50},  {1, 1, 127, 1, 1},
      {63, 64, 64, 64, 63}, {31, 32, 64, 32, 31},  {63, 64, 56, 64, 63},  {99, 20, 8, 20, 99},   {7, 8, 112, 8, 7},
      {97, 81, 73, 69, 67}};
  static const uint8_t digits[10][5] = {{62, 81, 73, 69, 62}, {0, 66, 127, 64, 0},  {98, 81, 73, 73, 70}, {34, 65, 73, 73, 54},
                                        {24, 20, 18, 127, 16}, {39, 69, 69, 69, 57}, {62, 73, 73, 73, 50}, {1, 113, 9, 5, 3},
                                        {54, 73, 73, 73, 54},  {38, 73, 73, 73, 62}};
  static const uint8_t plus[5] = {8, 8, 62, 8, 8}, bang[5] = {0, 0, 95, 0, 0}, colon[5] = {0, 0, 36, 0, 0},
                       dot[5] = {0, 96, 96, 0, 0}, dash[5] = {8, 8, 8, 8, 8}, slash[5] = {96, 16, 8, 4, 3};
  if (c >= 'A' && c <= 'Z') return letters[c - 'A'];
  if (c >= '0' && c <= '9') return digits[c - '0'];
  switch (c) {
    case '+': return plus;
    case '!': return bang;
    case ':': return colon;
    case '.': return dot;
    case '-': return dash;
    case '/': return slash;
  }
  return nullptr;
}

static void text(const char *str, int x, int y, uint16_t color = white, int scale = 1) {
  for (; *str; str++) {
    if (const uint8_t *cols = glyph(*str)) {
      for (int i = 0; i < 5; i++)
        for (int j = 0; j < 7; j++)
          if (cols[i] & (1 << j)) box(x + i * scale, y + j * scale, scale, scale, color);
    }
    x += 6 * scale;
  }
}

static void center(const char *str, int y, uint16_t color = white, int scale = 1, int x = 120) {
  text(str, x - 3 * scale * (int)strlen(str), y, color, scale);
}

// Score labels float at fractional positions. Round each pixel like the browser does.
static void centerf(const char *str, double y, uint16_t color, double cx) {
  double x = cx - 3 * (int)strlen(str);
  for (; *str; str++) {
    if (const uint8_t *cols = glyph(*str)) {
      for (int i = 0; i < 5; i++)
        for (int j = 0; j < 7; j++)
          if (cols[i] & (1 << j)) boxf(x + i, y + j, 1, 1, color);
    }
    x += 6;
  }
}

static void badge(int x, int y, int id) {
  box(x - 5, y - 5, 11, 11, ink);
  box(x - 4, y - 4, 9, 9, colors[id]);
  for (int j = 0; j < 5; j++)
    for (int i = 0; i < 5; i++)
      if (symbols[id][j] & (1 << i)) box(x - 2 + i, y - 2 + j, 1, 1, ink);
}

static void title(double now) {
  memcpy(fb, art_night, sizeof fb);
  static const int stars[7][2] = {{33, 8}, {107, 33}, {134, 19}, {9, 21}, {230, 30}, {86, 11}, {220, 12}};
  for (int i = 0; i < 7; i++) {
    if (std::sin(now * 2.6 + i * 4) > 0.8) {
      box(stars[i][0] - 1, stars[i][1], 3, 1, white);
      box(stars[i][0], stars[i][1] - 1, 1, 3, white);
    }
  }
  for (int i = 0; i < 20; i++) {
    const double t = std::fmod(now * 0.7 + i * 0.27, 1.0);
    const double x = 148 + t * (18 + i * 1.9);
    const double y = 46 - t * (5 + ((i * 7) % 14)) - std::sin(i + now * 5);
    boxf(x, y, 1, 1, t > 0.75 ? rgb(0xad5755) : i % 2 ? rgb(0xff9b3b) : rgb(0xffe581));
  }
  const int offset = (int)std::fmod(std::floor(now * 2), 2.0);
  for (int i = 0; i < 4; i++) box(14 + i + offset, 81 + i, 1, 7 - 2 * i, gold);
  text("SPACE TO START", 23, 82, ink);
  text("SPACE TO START", 23, 81, white);
}

static void rail(int x, double y, int end, double to, int layer) {
  for (int i = x; i <= end; i++) {
    const int j = jsRound(y + ((to - y) * (i - x)) / (end - x));
    if (layer == 0) {
      box(i, j - 4, 1, 9, ink);
    } else if (layer == 1) {
      if (i % 4 == 0) box(i, j - 4, 2, 9, rgb(0x704756));
    } else {
      box(i, j - 2, 1, 1, rgb(0x998699));
      box(i, j + 2, 1, 1, rgb(0x79647d));
    }
  }
}

static void station(int id) {
  const int y = stops[id];
  const uint16_t c = colors[id];
  box(210, y - 11, 30, 17, ink);
  box(211, y - 8, 29, 13, rgb(0x43405a));
  box(212, y - 4, 10, 9, ink);
  box(213, y - 6, 8, 2, ink);
  box(209, y - 12, 31, 4, ink);
  box(210, y - 11, 30, 2, c);
  box(210, y + 4, 30, 2, ink);
  box(224, y + 3, 16, 1, c);
  badge(230, y - 3, id);
  box(237, y - 5, 2, 4, rgb(0xffb040));
}

// The yard, rails and stations never change, and the rails cost the most to draw.
// Draw them once and copy the result at the start of every frame.
static uint16_t yard[screenW * screenH];
static bool yardReady = false;

static void buildYard() {
  memcpy(fb, art_yard, sizeof fb);
  for (int layer = 0; layer < 3; layer++) {
    for (int lane = 0; lane < 2; lane++) {
      const int y = lines[lane];
      rail(0, y, forkX, y, layer);
      rail(cross, y, merge, lines[1 - lane], layer);
      for (int k = 0; k < 2; k++) {
        const int to = stops[lane * 2 + k];
        rail(forkX, y, forkX + 32, to, layer);
        rail(forkX + 32, to, 216, to, layer);
      }
    }
  }
  for (int i = 0; i < 4; i++) station(i);
  memcpy(yard, fb, sizeof yard);
  yardReady = true;
}

static void signals(const Game &g) {
  const Jam *warning = g.warning();
  const Link *link = g.link();
  for (int i = 0; i < 4; i++) {
    const bool on = g.switches[i];
    const int lane = i >> 1, x = i % 2 ? forkX : cross, y = lines[lane];
    const int to = i % 2 ? stops[lane * 2 + (on ? 1 : 0)] : lines[on ? 1 - lane : lane];
    const double slope = (double)(to - y) / (i % 2 ? 32 : merge - cross);
    const int cy = lane ? y + 13 : y - 18;
    const bool jammed = i == g.broken;
    const bool linked = link && link->has(i);
    const uint16_t light = jammed ? colors[0] : linked ? violet : gold;
    box(x, std::min(y, cy), 1, std::abs(y - cy), ink);
    box(x - 3, y - 3, 7, 7, ink);
    for (int j = 0; j <= 17; j++) {
      boxf(x + j, y + slope * j - 1, 1, 3, ink);
      boxf(x + j, y + slope * j, 1, 1, light);
    }
    box(x - 2, y - 2, 5, 5, light);
    box(x - 1, y - 1, 3, 3, ink);
    const double arrow = y + slope * 17;
    for (int j = 0; j <= 3; j++) {
      boxf(x + 17 - j, arrow - j, 1, 1, light);
      boxf(x + 17 - j, arrow + j, 1, 1, light);
    }
    box(x - 8, cy - 8, 17, 17, ink);
    box(x - 7, cy - 7, 15, 14, light);
    box(x - 6, cy - 6, 13, 12, rgb(0x1a1933));
    const char key[2] = {keys[i], 0};
    text(key, x - 2, cy - 4, white);
    if (linked) {
      box(x - 13, cy - 5, 7, 9, ink);
      text("+", x - 12, cy - 4, violet);
    }
    if (jammed || (warning && warning->key == i)) {
      box(x + 6, cy - 10, 7, 10, jammed ? colors[0] : gold);
      text("!", x + 7, cy - 9, ink);
      if (warning) {
        box(x - 7, cy + 4, 15, 2, ink);
        box(x - 7, cy + 4, (int)std::ceil((15 * (warning->start - g.clock)) / notice), 2, colors[0]);
      }
    }
  }
}

static void train(const Train &t, double now) {
  const int x = jsRound(t.x), y = jsRound(trackY(t));
  const uint16_t c = colors[t.target];
  for (int i = 0; i < 4; i++) {
    const double a = std::fmod(now * 1.7 + i * 0.25, 1.0);
    boxf(x - 4 - a * 9, y - 11 - a * 6, 2, 2, a > 0.55 ? rgb(0x746080) : rgb(0xccadbc));
  }
  box(x - 11, y - 8, 12, 9, ink);
  box(x - 10, y - 7, 9, 5, c);
  box(x - 10, y - 7, 8, 1, white);
  box(x - 6, y - 11, 3, 5, ink);
  box(x - 7, y - 11, 5, 1, c);
  box(x - 1, y - 6, 2, 2, rgb(0xfff294));
  for (int i = 0; i <= 20; i++) {
    const int py = i < 9 ? y : jsRound(trackY(t, t.x - i));
    box(x - i, py - 3, 1, 4, ink);
    box(x - i, py - 2, 1, 1, rgb(0xff8445));
    if (i == 3 || i == 9 || i == 16) {
      box(x - i - 2, py - 1, 5, 3, ink);
      box(x - i - 1, py, 2, 1, gray);
    }
  }
  badge(x - 15, jsRound(trackY(t, t.x - 15)) - 6, t.target);
  if (t.express) text("!", x - 10, y - 16, white);
}

static void status(const Game &g) {
  char line[48];
  const Link *now = g.link();
  const Link *link = now ? now : g.upcomingLink();
  if (link) {
    snprintf(line, sizeof line, "%s %c+%c", now ? "LINKED" : "SOON", keys[link->pair[0]], keys[link->pair[1]]);
    text(line, 6, 125, now ? violet : gray);
  }
  const Jam *warning = g.warning();
  const bool jamActive = g.broken != -1 || warning;
  if (jamActive) {
    if (warning) {
      const int tenths = (int)std::ceil(10 * (warning->start - g.clock));
      snprintf(line, sizeof line, "%c JAM IN %d.%dS", keys[warning->key], tenths / 10, tenths % 10);
    } else {
      snprintf(line, sizeof line, "JAM! TAP %c", keys[g.broken]);
    }
    center(line, 125, warning ? gold : colors[0], 1, 112);
  }
  if (g.shift == 1) {
    const Hint hint = g.coach();
    if (hint.found) {
      snprintf(line, sizeof line, "TAP %c TO ROUTE TO %s", keys[hint.key], names[hint.target]);
      center(line, 125, colors[hint.target]);
      return;
    }
  }
  if (!link) {
    snprintf(line, sizeof line, "CHAIN X%d", std::min(5, g.combo ? g.combo : 1));
    text(line, 6, 125, g.combo > 1 ? gold : gray);
  }
  if (!g.queue.empty()) {
    const Departure &next = g.queue.front();
    const char *prefix = jamActive ? (next.express ? "! " : "") : next.express ? "EXPRESS " : "NEXT ";
    snprintf(line, sizeof line, "%s%s: %s", prefix, next.from ? "LOW" : "TOP", names[next.target]);
    text(line, 234 - 6 * (int)strlen(line), 125, colors[next.target]);
  } else {
    text("LAST TRAIN", 174, 125, gold);
  }
}

static void hud(const Game &g) {
  char line[24];
  snprintf(line, sizeof line, "%06d", g.points);
  text(line, 6, 3, gold);
  snprintf(line, sizeof line, "SHIFT %02d", g.shift);
  center(line, 3);
  text(g.replayUsed ? "R USED" : "1 RETRY", 152, 3, g.replayUsed ? gray : colors[3]);
  for (int i = 0; i < 3; i++) {
    const int x = 201 + i * 12;
    const uint16_t c = i < g.lives ? rgb(0xff5753) : rgb(0x44324a);
    box(x, 3, 3, 1, c);
    box(x + 4, 3, 3, 1, c);
    box(x - 1, 4, 9, 3, c);
    for (int j = 0; j < 4; j++) box(x + j, 7 + j, 7 - 2 * j, 1, c);
    if (i < g.lives) box(x, 4, 2, 1, rgb(0xffb091));
  }
}

static void panel(int y, int h, int w = 184) {
  shade();
  box(120 - w / 2, y, w, h, ink);
  box(122 - w / 2, y + 2, w - 4, h - 4, rgb(0x826088));
  box(123 - w / 2, y + 3, w - 6, h - 6, rgb(0x16132a));
}

static void help() {
  panel(0, 135, 240);
  center("HOW TO PLAY      H TO RETURN", 9, gold);
  center("MATCH TRAIN AND STATION SIGNS", 22);
  for (int i = 0; i < 4; i++) badge(90 + 20 * i, 38, i);
  center("Q / A    CROSS OR GO STRAIGHT", 50);
  center("W / S    PICK UPPER OR LOWER ", 61);
  center("SWITCH BEFORE THE ENGINE PASSES", 73, gray);
  center("EACH MISS OR CRASH COSTS A HEART", 84, gray);
  center("PURPLE PAIR FLIPS TOGETHER", 95, violet);
  center("TAP A JAMMED KEY ONCE TO FIX IT", 106, gray);
  center("R ONCE PER RUN: PAUSED OR GAME OVER", 119, gold);
}

void draw(const Game &g, double now) {
  char line[40];
  if (g.help) return help();
  if (g.mode == Mode::title) {
    title(now);
  } else {
    if (!yardReady) buildYard();
    memcpy(fb, yard, sizeof fb);
    signals(g);
    hud(g);
    for (const Train &t : g.trains) train(t, now);
    for (const Effect &e : g.effects) {
      const double y = std::max(14.0, e.y - 13 - e.age * 9);
      const int length = (int)strlen(e.text);
      boxf(e.x - length * 3 - 2, y - 2, length * 6 + 3, 11, ink);
      centerf(e.text, y, e.good ? colors[3] : colors[0], e.x);
    }
    status(g);
  }
  if (g.paused) {
    panel(34, 66);
    center("PAUSED", 44, gold, 2);
    center("SPACE TO RESUME", 69);
    if (g.mode == Mode::run)
      center(g.canReplay() ? "R TO REPLAY SHIFT" : "REPLAY USED", 83, g.canReplay() ? gold : gray);
  } else if (g.mode == Mode::over) {
    panel(23, 89);
    center("SHIFT OVER", 34, gold, 2);
    snprintf(line, sizeof line, "%d DELIVERED", g.delivered);
    center(line, 58);
    snprintf(line, sizeof line, "SCORE %d", g.points);
    center(line, 71);
    snprintf(line, sizeof line, "R TO REPLAY SHIFT %d", g.shift);
    center(g.replayUsed ? "REPLAY USED" : line, 86, gold);
    center("SPACE FOR NEW RUN", 98, white);
  } else if (g.mode == Mode::brk) {
    panel(31, 73);
    snprintf(line, sizeof line, "SHIFT %d CLEAR", g.shift);
    center(line, 41, gold);
    snprintf(line, sizeof line, "%d INCIDENTS", g.errors);
    center(g.errors ? line : "PERFECT! +500", 55);
    const bool linksNext = g.shift + 1 >= firstLinkShift;
    const char *message = g.shift == 1 ? "HINTS OFF - MATCH THE SIGNS"
                          : linksNext  ? "PURPLE PAIR FLIPS TOGETHER"
                                       : "WATCH FOR JAMMED SIGNALS";
    center(message, 72, linksNext ? violet : gray);
    snprintf(line, sizeof line, "NEXT SHIFT IN %d", g.countdown());
    center(line, 87, gold);
  }
}

void drawTitleExtras(unsigned best, bool silent) {
  char line[40];
  snprintf(line, sizeof line, "BEST %06u", best);
  text(line, 23, 93, ink);
  text(line, 23, 92, gold);
  const char *hint = silent ? "H: HELP   M: SOUND OFF" : "H: HELP   M: SOUND ON";
  center(hint, 126, ink);
  center(hint, 125, gray);
}

}  // namespace ls
