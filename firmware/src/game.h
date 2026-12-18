// Game rules. A line-by-line port of src/game.ts, so both versions play the same.
// All arithmetic is in double, like JavaScript, to keep the two in step.
#pragma once
#include <vector>

namespace ls {

constexpr int cross = 55, merge = 107, forkX = 150, platform = 213;
constexpr double notice = 1.4;
constexpr int firstLinkShift = 5;
extern const char keys[4];
extern const int lines[2];
extern const int stops[4];

enum class Mode { title, run, brk, over };
enum class Sound { sw, correct, wrong, crash, express, clear, start, repair, warning, link };
enum class Key { Q, W, A, S, space, escape, H, R };

struct Departure {
  int from, target;
  bool express;
  double at;
};
struct Train : Departure {
  double x;
  int lane, stop;  // -1 until the train passes the crossover or the fork
  int id;
};
struct Jam {
  double start, end;
  int key;
};
struct Link {
  double start, end;
  int pair[2];
  bool has(int i) const { return pair[0] == i || pair[1] == i; }
};
struct Effect {
  double x, y;
  char text[8];
  double age;
  bool good;
};
struct Hint {
  bool found;
  int key, target;
  double distance;
};

double trackY(const Train &t, double x);
inline double trackY(const Train &t) { return trackY(t, t.x); }

class Game {
 public:
  Mode mode = Mode::title;
  bool paused = false, help = false;
  int points = 0, combo = 0, lives = 3, shift = 1, delivered = 0, errors = 0;
  double clock = 0;
  bool switches[4] = {false, false, false, true};
  int broken = -1;
  bool replayUsed = false;
  std::vector<Jam> jams;
  std::vector<Link> links;
  std::vector<Train> trains;
  std::vector<Effect> effects;
  std::vector<Departure> queue;  // front is the next departure
  void (*sound)(Sound) = nullptr;
  double (*random)() = nullptr;

  double speed() const;
  bool active() const { return !paused && !help && (mode == Mode::run || mode == Mode::brk); }
  bool canReplay() const {
    return !replayUsed && !help && (mode == Mode::over || (mode == Mode::run && paused));
  }
  const Jam *warning() const;
  const Link *link() const;
  const Link *upcomingLink() const;
  int countdown() const;
  Hint coach() const;

  void press(Key key);
  void update(double dt);

 private:
  struct Checkpoint {
    int points, lives, combo, delivered;
    bool switches[4];
    std::vector<Departure> queue;
  } checkpoint;
  size_t jamIndex = 0;
  int nextId = 0;

  void cue(Sound s) {
    if (sound) sound(s);
  }
  void reset();
  void updateSignals(double previous);
  void clearJam();
  void beginShift();
  void restartShift();
  void miss(double x, double y, bool crash);
  void arrive(const Train &train);
};

}  // namespace ls
