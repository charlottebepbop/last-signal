// Last Signal on the M5Stack Cardputer ADV: keys, sound, saved settings and the frame loop.
// The rules are in game.cpp and the drawing in render.cpp, both ported from the browser game.
#include <M5Cardputer.h>
#include <Preferences.h>

#include <algorithm>

#include "game.h"
#include "probe.h"
#include "render.h"

static auto &screen = M5Cardputer.Display;
static ls::Game game;
static ls::Probe probe;
static Preferences store;
static double animation = 0;
static uint32_t best = 0, savedBest = 0;
static bool silent = false;
static float fps = 0;

// ---- Sound: each cue is a short run of notes on one of four speaker channels.

struct Note {
  uint32_t at;
  uint16_t hz, ms;
  uint8_t voice;
  bool saw;
};
static Note notes[24];
static int noteCount = 0;
static uint8_t nextVoice = 0;
static const uint8_t squareWave[16] = {176, 176, 176, 176, 176, 176, 176, 176, 80, 80, 80, 80, 80, 80, 80, 80};
static const uint8_t sawWave[16] = {80, 86, 93, 99, 106, 112, 118, 125, 131, 138, 144, 150, 157, 163, 170, 176};

static void playCue(ls::Sound cue) {
  if (silent) return;
  static const uint16_t tunes[10][5] = {
      {425, 600},                  // switch
      {659, 988, 1319},            // correct
      {294, 220, 147},             // wrong
      {172, 130, 85, 59},          // crash
      {740, 880},                  // express
      {523, 659, 784, 1046, 1319}, // clear
      {392, 523, 659, 784},        // start
      {523, 784},                  // repair
      {784, 523, 784},             // warning
      {494, 740},                  // link
  };
  const uint16_t step = cue == ls::Sound::sw ? 34 : cue == ls::Sound::express ? 160 : 90;
  const uint8_t voice = nextVoice++ % 4;
  const uint32_t now = millis();
  for (int i = 0; i < 5 && tunes[(int)cue][i] && noteCount < 24; i++) {
    notes[noteCount++] = {now + step * i, tunes[(int)cue][i], (uint16_t)(step * 6 / 5), voice, cue == ls::Sound::crash};
  }
}

static void tickSound() {
  const uint32_t now = millis();
  int kept = 0;
  for (int i = 0; i < noteCount; i++) {
    const Note &n = notes[i];
    if ((int32_t)(now - n.at) >= 0) {
      M5Cardputer.Speaker.tone(n.hz, n.ms, n.voice, true, n.saw ? sawWave : squareWave, 16);
    } else {
      notes[kept++] = n;
    }
  }
  noteCount = kept;
}

// ---- Keys

static double deviceRandom() { return esp_random() / 4294967296.0; }

static void handle(char c) {
  switch (c) {
    case 'm':
      silent = !silent;
      store.putBool("silent", silent);
      if (silent) {
        noteCount = 0;
        M5Cardputer.Speaker.stop();
      } else {
        playCue(ls::Sound::sw);
      }
      break;
    case 'q': game.press(ls::Key::Q); break;
    case 'w': game.press(ls::Key::W); break;
    case 'a': game.press(ls::Key::A); break;
    case 's': game.press(ls::Key::S); break;
    case ' ': game.press(ls::Key::space); break;
    case '`': game.press(ls::Key::escape); break;
    case 'h': game.press(ls::Key::H); break;
    case 'r': game.press(ls::Key::R); break;
  }
}

// A key acts once when it goes down. Holding it does nothing more.
static void readKeys() {
  static const char watched[] = {'q', 'w', 'a', 's', ' ', '`', 'h', 'm', 'r'};
  static bool held[sizeof watched];
  bool down[sizeof watched] = {};
  for (const auto &at : M5Cardputer.Keyboard.keyList()) {
    if (at.x < 0 || at.x > 13 || at.y < 0 || at.y > 3) continue;
    const char value = M5Cardputer.Keyboard.getKeyValue(at).value_first;
    for (size_t k = 0; k < sizeof watched; k++)
      if (value == watched[k]) down[k] = true;
  }
  for (size_t k = 0; k < sizeof watched; k++) {
    if (down[k] && !held[k] && !probe.active) handle(watched[k]);
    held[k] = down[k];
  }
}

// ---- Test hook over USB serial. See probe.h. "i" prints build and frame rate.

static void say(const char *s) { Serial.println(s); }

static void backToPlayer() {
  game = ls::Game();
  game.sound = playCue;
  game.random = deviceRandom;
  animation = 0;
}

static void readSerial() {
  static char line[200];
  static size_t used = 0;
  while (Serial.available()) {
    const char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (!used) continue;
      line[used] = 0;
      used = 0;
      if (line[0] == 'i') {
        Serial.printf("I last-signal %s %s fps=%.1f heap=%u best=%u silent=%d test=%d\n", __DATE__, __TIME__, fps,
                      (unsigned)ESP.getFreeHeap(), (unsigned)best, silent, probe.active);
      } else {
        probe.line(line, say);
      }
    } else if (used < sizeof line - 1) {
      line[used++] = c;
    }
  }
}

void setup() {
  auto config = M5.config();
  M5Cardputer.begin(config, true);
  screen.setRotation(1);
  Serial.begin(115200);
  store.begin("lastsignal", false);
  best = savedBest = store.getUInt("best", 0);
  silent = store.getBool("silent", false);
  M5Cardputer.Speaker.begin();
  M5Cardputer.Speaker.setVolume(130);
  probe.game = &game;
  probe.animation = &animation;
  probe.leave = backToPlayer;
  backToPlayer();
}

void loop() {
  static uint32_t previous = micros(), counted = 0, since = millis();
  M5Cardputer.update();
  readKeys();
  readSerial();
  const uint32_t now = micros();
  const double dt = std::min(0.1, (now - previous) / 1e6);
  previous = now;
  if (!probe.active) {
    game.update(dt);
    if (!game.paused && !game.help) animation += dt;
    if (game.points > (int)best) best = game.points;
  }
  // Flash writes stall the loop for a few ms, so save between shifts, not on every point.
  if (best != savedBest && (game.mode != ls::Mode::run || game.paused)) {
    store.putUInt("best", best);
    savedBest = best;
  }
  ls::draw(game, animation);
  if (game.mode == ls::Mode::title && !game.help) ls::drawTitleExtras(best, silent);
  screen.pushImage(0, 0, ls::screenW, ls::screenH, (const lgfx::rgb565_t *)ls::fb);
  tickSound();
  if (++counted == 60) {
    fps = 60000.0f / (millis() - since);
    since = millis();
    counted = 0;
  }
  const uint32_t spent = micros() - now;
  if (spent < 16000) delay((16000 - spent) / 1000);
}
