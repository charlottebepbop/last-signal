// Test hook. Runs a scripted game one frame at a time and prints the full state,
// so the device, the host build and the browser engine can be compared line by line.
// Commands, one per line: t <seed> | k <keys: q w a s _ e h r> | f <frames> | s | c | x
#pragma once
#include <stddef.h>
#include <stdint.h>

#include "game.h"

namespace ls {

struct Probe {
  Game *game = nullptr;
  double *animation = nullptr;
  bool active = false;
  void (*leave)() = nullptr;  // called on x, to hand the game back to the player

  void line(const char *command, void (*out)(const char *));
};

uint32_t crc32(uint32_t crc, const void *data, size_t size);

}  // namespace ls
