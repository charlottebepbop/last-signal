#include "game.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>

namespace ls {

const char keys[4] = {'Q', 'W', 'A', 'S'};
const int lines[2] = {51, 95};
const int stops[4] = {31, 63, 83, 114};

double trackY(const Train &t, double x) {
  if (x < cross || t.lane < 0) return lines[t.from];
  const double y = lines[t.lane];
  if (x < merge) return lines[t.from] + ((y - lines[t.from]) * (x - cross)) / (merge - cross);
  if (x < forkX || t.stop < 0) return y;
  return y + (stops[t.stop] - y) * std::min(1.0, (x - forkX) / 32);
}

// Only the nearest train to a switch may request a change. In particular,
// never undo a correct route to prepare for a train behind it.
Hint Game::coach() const {
  bool pending[4] = {false, false, false, false};
  Hint hint = {false, 0, 0, 0};
  auto check = [&](int i, bool desired, int target, double distance) {
    if (pending[i]) return;
    pending[i] = true;
    if (switches[i] != desired && (!hint.found || hint.distance > distance)) {
      hint = {true, i, target, distance};
    }
  };
  for (const Train &t : trains) {
    const int lane = t.target >> 1;
    if (t.lane < 0) check(t.from * 2, lane != t.from, t.target, cross - t.x);
    if (t.stop < 0 && (t.lane >= 0 ? t.lane : lane) == lane) {
      check(lane * 2 + 1, t.target % 2 != 0, t.target, forkX - t.x);
    }
  }
  return hint;
}

static std::vector<Departure> timetable(int shift, double speed, double (*random)()) {
  std::vector<Departure> list;
  const int count = std::min(12, 5 + shift);
  const double gap = std::max(1.65, 4.25 - shift * 0.39);
  auto pick = [&]() { return (int)std::floor(random() * 2); };
  double at = 0;
  if (shift == 1) {
    // Teach the outer fork first, then the crossover, then both.
    static const int lesson[6][2] = {{0, 1}, {1, 1}, {1, 2}, {0, 3}, {0, 0}, {1, 2}};
    for (const auto &step : lesson) {
      list.push_back({step[0], step[1], false, at});
      at += gap;
    }
    return list;
  }
  while ((int)list.size() < count) {
    const int from = pick();
    if (list.size() % 4 == 2 && count - (int)list.size() > 1) {
      // Express catches its partner near the merge. Correct routes stay on
      // separate lanes; sending either across creates a real collision risk.
      const int local = from * 2 + pick();
      list.push_back({from, local, false, at});
      at += ((merge + 3) / speed) * (1 - 1 / 1.5);
      const int fast = (1 - from) * 2 + pick();
      list.push_back({1 - from, fast, true, at});
    } else {
      const int high = pick();
      const int low = pick();
      list.push_back({from, 2 * high + low, false, at});
    }
    at += gap;
  }
  return list;
}

// Every group ends with a local and an express on opposite tracks. Schedule
// incidents against their actual arrival times, not a random wall-clock timer.
static void incidents(std::vector<Departure> &queue, int shift, double speed, std::vector<Jam> &jams,
                      std::vector<Link> &links) {
  jams.clear();
  links.clear();
  if (shift < 3) return;
  const int stage = shift - firstLinkShift;
  const int linkCount = stage < 0 ? 0 : stage < 3 ? 1 : stage < 6 ? 2 : 3;
  const int kinds = stage < 3 ? 1 : stage < 4 ? 2 : 3;
  for (size_t i = 0; i + 3 < queue.size(); i += 4) {
    Departure &first = queue[i], &second = queue[i + 1], &local = queue[i + 2], &express = queue[i + 3];
    const int block = (int)(i / 4);
    if (block == 1 || (block == 0 && shift >= 6) || (block == 2 && shift >= 15)) {
      // The preceding train must cross; the local needs the same points straight.
      // Pre-set after the first nose passes, or spend two presses fixing and flipping.
      second.from = local.from;
      second.target = 2 * (1 - local.from) + (second.target % 2);
      const double due = local.at + (cross + 3) / speed;
      jams.push_back({due - 1.05, due, 2 * local.from});
    }
    if (block >= linkCount) continue;
    // Separate the two decisions on a linked pair. Never couple both express
    // exits at their nearly simultaneous deadlines, or link a frozen signal.
    const int kind = (stage + block) % kinds;
    if (kind == 0) {
      links.push_back({first.at + 0.65, first.at + 3.6, {0, 2}});
    } else if (kind == 1) {
      links.push_back({first.at + 3.6, first.at + 6.45, {1, 3}});
    } else {
      links.push_back({first.at + 3.6, first.at + 6.45, {express.from * 2, (first.target >> 1) * 2 + 1}});
    }
  }
}

double Game::speed() const { return std::min(34.0, 14 + shift * 2.5); }

const Jam *Game::warning() const {
  if (jamIndex >= jams.size()) return nullptr;
  const Jam &jam = jams[jamIndex];
  return clock >= jam.start - notice && clock < jam.start ? &jam : nullptr;
}

const Link *Game::link() const {
  for (const Link &event : links)
    if (clock >= event.start && clock < event.end) return &event;
  return nullptr;
}

const Link *Game::upcomingLink() const {
  for (const Link &event : links)
    if (clock >= event.start - notice && clock < event.start) return &event;
  return nullptr;
}

int Game::countdown() const { return (int)std::ceil(2.6 - clock); }

void Game::updateSignals(double previous) {
  if (jamIndex < jams.size()) {
    const Jam jam = jams[jamIndex];
    if (previous < jam.start - notice && warning()) cue(Sound::warning);
    if (clock >= jam.start) broken = jam.key;
    if (clock >= jam.end) clearJam();
  }
  const Link *now = link();
  if (now && previous < now->start) cue(Sound::link);
}

void Game::clearJam() {
  broken = -1;
  jamIndex++;
}

void Game::beginShift() {
  // Keep the original schedule intact, including the first departure at time zero.
  checkpoint.points = points;
  checkpoint.lives = lives;
  checkpoint.combo = combo;
  checkpoint.delivered = delivered;
  memcpy(checkpoint.switches, switches, sizeof switches);
  checkpoint.queue = timetable(shift, speed(), random);
  incidents(checkpoint.queue, shift, speed(), jams, links);
  restartShift();
}

void Game::restartShift() {
  points = checkpoint.points;
  lives = checkpoint.lives;
  combo = checkpoint.combo;
  delivered = checkpoint.delivered;
  memcpy(switches, checkpoint.switches, sizeof switches);
  queue = checkpoint.queue;
  jamIndex = 0;
  broken = -1;
  trains.clear();
  effects.clear();
  paused = false;
  help = false;
  clock = 0;
  errors = 0;
  mode = Mode::run;
  cue(Sound::start);
  update(0);
}

void Game::reset() {
  mode = Mode::title;
  paused = help = false;
  points = combo = delivered = errors = 0;
  lives = 3;
  shift = 1;
  clock = 0;
  switches[0] = switches[1] = switches[2] = false;
  switches[3] = true;
  broken = -1;
  replayUsed = false;
  jams.clear();
  links.clear();
  jamIndex = 0;
  trains.clear();
  effects.clear();
  queue.clear();
}

void Game::press(Key key) {
  if (key == Key::R) {
    if (!canReplay()) return;
    replayUsed = true;
    restartShift();
    return;
  }
  if (key == Key::space && !help && (mode == Mode::title || mode == Mode::over)) {
    reset();
    beginShift();
    return;
  }
  if (key == Key::H || (help && (key == Key::escape || key == Key::space))) {
    help = !help;
    return;
  }
  if (help) return;
  if (key == Key::space || key == Key::escape) {
    if (mode == Mode::run || mode == Mode::brk) paused = !paused;
    return;
  }
  const int index = (int)key;  // Q, W, A, S are 0 to 3
  if (index > 3 || !active() || mode != Mode::run) return;
  if (broken == index) {
    clearJam();
    cue(Sound::repair);
  } else {
    const Link *now = link();
    if (now && now->has(index)) {
      for (int signal : now->pair) switches[signal] = !switches[signal];
    } else {
      switches[index] = !switches[index];
    }
    cue(Sound::sw);
  }
}

void Game::miss(double x, double y, bool crash) {
  errors++;
  combo = 0;
  lives--;
  cue(crash ? Sound::crash : Sound::wrong);
  Effect e = {x, y, "", 0, false};
  strcpy(e.text, crash ? "CRASH!" : "MISS");
  effects.push_back(e);
  if (!lives) mode = Mode::over;
}

void Game::arrive(const Train &train) {
  const double y = trackY(train);
  if (train.stop != train.target) {
    miss(195, y, false);
    return;
  }
  delivered++;
  combo++;
  const int reward = std::min(5, combo) * (train.express ? 200 : 100);
  points += reward;
  cue(Sound::correct);
  Effect e = {195, y, "", 0, true};
  snprintf(e.text, sizeof e.text, "+%d", reward);
  effects.push_back(e);
}

void Game::update(double dt) {
  if (!active()) return;
  const double previous = clock;
  clock += dt;
  effects.erase(std::remove_if(effects.begin(), effects.end(), [dt](Effect &e) { return !((e.age += dt) < 1.15); }),
                effects.end());
  if (mode == Mode::brk) {
    if (countdown() <= 0) {
      shift++;
      beginShift();
    }
    return;
  }
  updateSignals(previous);
  while (!queue.empty() && clock >= queue.front().at) {
    const Departure departure = queue.front();
    queue.erase(queue.begin());
    Train t;
    static_cast<Departure &>(t) = departure;
    t.x = shift == 1 && departure.at == 0 ? 22 : -3;
    t.lane = t.stop = -1;
    t.id = nextId++;
    trains.push_back(t);
    if (departure.express) cue(Sound::express);
  }
  for (Train &t : trains) {
    t.x += dt * speed() * (t.express ? 1.5 : 1.0);
    if (t.lane < 0 && t.x >= cross) t.lane = switches[t.from * 2] ? 1 - t.from : t.from;
    if (t.stop < 0 && t.lane >= 0 && t.x >= forkX) t.stop = 2 * t.lane + (switches[t.lane * 2 + 1] ? 1 : 0);
  }
  std::vector<int> order;
  for (const Train &t : trains) order.push_back(t.id);
  for (int id : order) {
    auto self = std::find_if(trains.begin(), trains.end(), [id](const Train &o) { return o.id == id; });
    if (self == trains.end()) continue;
    const Train t = *self;
    auto hit = std::find_if(trains.begin(), trains.end(), [&t](const Train &o) {
      return o.id != t.id && std::fabs(t.x - o.x) < 16 && std::fabs(trackY(t) - trackY(o)) < 8;
    });
    if (hit != trains.end()) {
      const int other = hit->id;
      trains.erase(std::remove_if(trains.begin(), trains.end(),
                                  [&](const Train &o) { return o.id == other || o.id == t.id; }),
                   trains.end());
      miss(t.x, trackY(t), true);
    } else if (t.x >= platform) {
      trains.erase(self);
      arrive(t);
    }
    if (!lives) return;
  }
  if (queue.empty() && trains.empty()) {
    if (errors == 0) {
      points += 500;
      lives = std::min(3, lives + 1);
    }
    clock = 0;
    mode = Mode::brk;
    cue(Sound::clear);
  }
}

}  // namespace ls
