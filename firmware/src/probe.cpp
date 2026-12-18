#include "probe.h"

#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

#include "render.h"

namespace ls {

uint32_t crc32(uint32_t crc, const void *data, size_t size) {
  const uint8_t *p = (const uint8_t *)data;
  crc = ~crc;
  while (size--) {
    crc ^= *p++;
    for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320u & (0u - (crc & 1)));
  }
  return ~crc;
}

static uint64_t seed = 1;
static double lcg() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647.0;
}

static std::string heard;
static void record(Sound s) { heard += (char)('0' + (int)s); }

static uint32_t trace = 0;

static void add(std::string &s, const char *format, ...) {
  char part[256];
  va_list args;
  va_start(args, format);
  vsnprintf(part, sizeof part, format, args);
  va_end(args);
  s += part;
}

static const char *bits(double v) {
  static char ring[8][17];
  static int next = 0;
  uint64_t raw;
  memcpy(&raw, &v, 8);
  char *slot = ring[next++ & 7];
  snprintf(slot, 17, "%08x%08x", (unsigned)(raw >> 32), (unsigned)raw);
  return slot;
}

static std::string state(const Game &g) {
  std::string s;
  add(s, "m%d p%d h%d sh%d pt%d lv%d cb%d dl%d er%d ck%s sw%d%d%d%d br%d ru%d cr%d cd%d sp%s", (int)g.mode, g.paused, g.help,
      g.shift, g.points, g.lives, g.combo, g.delivered, g.errors, bits(g.clock), g.switches[0], g.switches[1],
      g.switches[2], g.switches[3], g.broken, g.replayUsed, g.canReplay(), g.countdown(), bits(g.speed()));
  const Jam *w = g.warning();
  const Link *l = g.link(), *u = g.upcomingLink();
  if (w) add(s, " W%d", w->key); else s += " W-";
  if (l) add(s, " L%d%d", l->pair[0], l->pair[1]); else s += " L-";
  if (u) add(s, " U%d%d", u->pair[0], u->pair[1]); else s += " U-";
  const Hint hint = g.coach();
  if (hint.found) add(s, " H%c,%d,%s", keys[hint.key], hint.target, bits(hint.distance)); else s += " H-";
  add(s, " J%d", (int)g.jams.size());
  for (const Jam &j : g.jams) add(s, ":%s,%s,%d", bits(j.start), bits(j.end), j.key);
  add(s, " K%d", (int)g.links.size());
  for (const Link &k : g.links) add(s, ":%s,%s,%d,%d", bits(k.start), bits(k.end), k.pair[0], k.pair[1]);
  add(s, " Q%d", (int)g.queue.size());
  for (const Departure &d : g.queue) add(s, ":%d,%d,%d,%s", d.from, d.target, d.express, bits(d.at));
  add(s, " T%d", (int)g.trains.size());
  for (const Train &t : g.trains) add(s, ":%s,%d,%d,%d,%d,%d", bits(t.x), t.lane, t.stop, t.target, t.express, t.from);
  add(s, " E%d", (int)g.effects.size());
  for (const Effect &e : g.effects) add(s, ":%s,%s,%s,%s,%d", bits(e.x), bits(e.y), e.text, bits(e.age), e.good);
  s += " N" + heard;
  heard.clear();
  return s;
}

void Probe::line(const char *command, void (*out)(const char *)) {
  Game &g = *game;
  const char *arg = command[0] && command[1] == ' ' ? command + 2 : "";
  char reply[40];
  switch (command[0]) {
    case 't':
      g = Game();
      seed = strtoull(arg, nullptr, 10);
      g.random = lcg;
      g.sound = record;
      *animation = 0;
      trace = 0;
      heard.clear();
      active = true;
      out("T ok");
      break;
    case 'k':
      for (; *arg; arg++) {
        switch (*arg) {
          case 'q': g.press(Key::Q); break;
          case 'w': g.press(Key::W); break;
          case 'a': g.press(Key::A); break;
          case 's': g.press(Key::S); break;
          case '_': g.press(Key::space); break;
          case 'e': g.press(Key::escape); break;
          case 'h': g.press(Key::H); break;
          case 'r': g.press(Key::R); break;
        }
      }
      break;
    case 'f':
      for (long n = strtol(arg, nullptr, 10); n > 0; n--) {
        g.update(1.0 / 60);
        if (!g.paused && !g.help) *animation += 1.0 / 60;
        const std::string s = state(g);
        trace = crc32(trace, s.data(), s.size());
      }
      break;
    case 's': {
      std::string s = "S " + state(g);
      add(s, " trace=%08x", (unsigned)trace);
      out(s.c_str());
      break;
    }
    case 'c':
      draw(g, *animation);
      snprintf(reply, sizeof reply, "C %08x", (unsigned)crc32(0, fb, sizeof fb));
      out(reply);
      break;
    case 'x':
      active = false;
      if (leave) leave();
      out("X ok");
      break;
  }
}

}  // namespace ls
