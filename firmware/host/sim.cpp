// Host build of the firmware's game and drawing code. Reads probe commands on stdin.
// Extra command, host only: p <file.ppm> writes the current frame, enlarged 4x.
#include <cstdio>
#include <cstring>
#include <string>

#include "../src/probe.h"
#include "../src/render.h"

static void print(const char *s) { puts(s); }

int main() {
  static ls::Game game;
  static double animation = 0;
  ls::Probe probe;
  probe.game = &game;
  probe.animation = &animation;
  char line[4096];
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    if (line[0] == 'p' || line[0] == 'P') {
      ls::draw(game, animation);
      if (line[0] == 'P') ls::drawTitleExtras(25000, false);
      FILE *f = fopen(line + 2, "wb");
      if (!f) return 1;
      const int scale = 4;
      fprintf(f, "P6 %d %d 255\n", ls::screenW * scale, ls::screenH * scale);
      for (int y = 0; y < ls::screenH * scale; y++)
        for (int x = 0; x < ls::screenW * scale; x++) {
          const uint16_t p = ls::fb[(y / scale) * ls::screenW + x / scale];
          const int r = p >> 11, g = (p >> 5) & 63, b = p & 31;
          const unsigned char rgb[3] = {(unsigned char)(r << 3 | r >> 2), (unsigned char)(g << 2 | g >> 4),
                                        (unsigned char)(b << 3 | b >> 2)};
          fwrite(rgb, 1, 3, f);
        }
      fclose(f);
      continue;
    }
    probe.line(line, print);
  }
  return 0;
}
