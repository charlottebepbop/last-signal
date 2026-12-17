export const keys = ['Q', 'W', 'A', 'S']
export const lines = [51, 95]
export const stops = [31, 63, 83, 114]
export const cross = 55,
  merge = 107,
  fork = 150,
  platform = 213

export type Mode = 'title' | 'run' | 'break' | 'over'
export type Sound =
  'switch' | 'correct' | 'wrong' | 'crash' | 'express' | 'clear' | 'start' | 'repair' | 'warning' | 'link'
type Departure = { from: number; target: number; express: boolean; at: number }
type Window = { start: number; end: number }
type Jam = Window & { key: number }
type Link = Window & { pair: [number, number] }
export const notice = 1.4
export const firstLinkShift = 5
export type Train = Departure & { x: number; lane?: number; stop?: number }
export type Effect = { x: number; y: number; text: string; age: number; good: boolean }

export function trackY(t: Train, x = t.x) {
  if (x < cross || t.lane === undefined) return lines[t.from]
  const y = lines[t.lane]
  if (x < merge) return lines[t.from] + ((y - lines[t.from]) * (x - cross)) / (merge - cross)
  if (x < fork || t.stop === undefined) return y
  return y + (stops[t.stop] - y) * Math.min(1, (x - fork) / 32)
}

// Only the nearest train to a switch may request a change. In particular,
// never undo a correct route to prepare for a train behind it.
export function coach(g: Game) {
  const pending = new Set<number>()
  let hint: { key: string; target: number; distance: number } | undefined
  function check(i: number, desired: boolean, target: number, distance: number) {
    if (pending.has(i)) return
    pending.add(i)
    if (g.switches[i] !== desired && (!hint || hint.distance > distance)) {
      hint = { key: keys[i], target, distance }
    }
  }
  for (const t of g.trains) {
    const lane = t.target >> 1
    if (t.lane === undefined) check(t.from * 2, lane !== t.from, t.target, cross - t.x)
    if (t.stop === undefined && (t.lane ?? lane) === lane) {
      check(lane * 2 + 1, !!(t.target % 2), t.target, fork - t.x)
    }
  }
  return hint
}

function timetable(shift: number, speed: number, random: () => number) {
  const list: Departure[] = []
  const count = Math.min(12, 5 + shift)
  const gap = Math.max(1.65, 4.25 - shift * 0.39)
  const pick = () => Math.floor(random() * 2)
  let at = 0
  if (shift === 1) {
    // Teach the outer fork first, then the crossover, then both.
    for (const [from, target] of [
      [0, 1],
      [1, 1],
      [1, 2],
      [0, 3],
      [0, 0],
      [1, 2],
    ]) {
      list.push({ at, from, target, express: false })
      at += gap
    }
    return list
  }
  while (list.length < count) {
    const from = pick()
    if (list.length % 4 === 2 && count - list.length > 1) {
      // Express catches its partner near the merge. Correct routes stay on
      // separate lanes; sending either across creates a real collision risk.
      list.push({ at, from, target: from * 2 + pick(), express: false })
      at += ((merge + 3) / speed) * (1 - 1 / 1.5)
      list.push({ at, from: 1 - from, target: (1 - from) * 2 + pick(), express: true })
    } else {
      list.push({ at, from, target: 2 * pick() + pick(), express: false })
    }
    at += gap
  }
  return list
}

// Every group ends with a local and an express on opposite tracks. Schedule
// incidents against their actual arrival times, not a random wall-clock timer.
function incidents(queue: Departure[], shift: number, speed: number) {
  const jams: Jam[] = []
  const links: Link[] = []
  if (shift < 3) return { jams, links }
  const stage = shift - firstLinkShift
  const linkCount = stage < 0 ? 0 : stage < 3 ? 1 : stage < 6 ? 2 : 3
  const kinds = stage < 3 ? 1 : stage < 4 ? 2 : 3
  for (let i = 0; i + 3 < queue.length; i += 4) {
    const [first, second, local, express] = queue.slice(i, i + 4)
    const block = i / 4
    if (block === 1 || (block === 0 && shift >= 6) || (block === 2 && shift >= 15)) {
      // The preceding train must cross; the local needs the same points straight.
      // Pre-set after the first nose passes, or spend two presses fixing and flipping.
      second.from = local.from
      second.target = 2 * (1 - local.from) + (second.target % 2)
      const due = local.at + (cross + 3) / speed
      jams.push({ key: 2 * local.from, start: due - 1.05, end: due })
    }
    if (block >= linkCount) continue
    // Separate the two decisions on a linked pair. Never couple both express
    // exits at their nearly simultaneous deadlines, or link a frozen signal.
    const kind = (stage + block) % kinds
    if (kind === 0) {
      links.push({ pair: [0, 2], start: first.at + 0.65, end: first.at + 3.6 })
    } else {
      const pair: Link['pair'] = kind === 1 ? [1, 3] : [express.from * 2, (first.target >> 1) * 2 + 1]
      links.push({ pair, start: first.at + 3.6, end: first.at + 6.45 })
    }
  }
  return { jams, links }
}

export class Game {
  mode: Mode = 'title'
  paused = false
  help = false
  points = 0
  combo = 0
  lives = 3
  shift = 1
  delivered = 0
  errors = 0
  clock = 0
  switches = [false, false, false, true]
  broken = -1
  replayUsed = false
  jams: Jam[] = []
  links: Link[] = []
  private jamIndex = 0
  trains: Train[] = []
  effects: Effect[] = []
  queue: Departure[] = []
  private checkpoint?: Pick<Game, 'points' | 'lives' | 'combo' | 'delivered' | 'switches' | 'queue'>
  sound: (cue: Sound) => void = () => {}
  random = Math.random

  get speed() {
    return Math.min(34, 14 + this.shift * 2.5)
  }
  get active() {
    return !this.paused && !this.help && (this.mode === 'run' || this.mode === 'break')
  }
  get canReplay() {
    return !this.replayUsed && !this.help && (this.mode === 'over' || (this.mode === 'run' && this.paused))
  }
  get warning() {
    const jam = this.jams[this.jamIndex]
    return jam && this.clock >= jam.start - notice && this.clock < jam.start ? jam : undefined
  }
  get link() {
    return this.links.find((event) => this.clock >= event.start && this.clock < event.end)
  }
  get upcomingLink() {
    return this.links.find((event) => this.clock >= event.start - notice && this.clock < event.start)
  }

  private updateSignals(previous: number) {
    const jam = this.jams[this.jamIndex]
    if (jam) {
      if (previous < jam.start - notice && this.warning) this.sound('warning')
      if (this.clock >= jam.start) this.broken = jam.key
      if (this.clock >= jam.end) this.clearJam()
    }
    const link = this.link
    if (link && previous < link.start) this.sound('link')
  }

  private clearJam() {
    this.broken = -1
    this.jamIndex++
  }

  private beginShift() {
    // Keep the original schedule intact, including the first departure at time zero.
    this.checkpoint = {
      points: this.points,
      lives: this.lives,
      combo: this.combo,
      delivered: this.delivered,
      switches: this.switches,
      queue: timetable(this.shift, this.speed, this.random),
    }
    const events = incidents(this.checkpoint.queue, this.shift, this.speed)
    this.jams = events.jams
    this.links = events.links
    this.restartShift()
  }

  private restartShift() {
    const start = this.checkpoint!
    Object.assign(this, start)
    this.switches = [...start.switches]
    this.queue = [...start.queue]
    this.jamIndex = 0
    this.broken = -1
    this.trains = []
    this.effects = []
    this.paused = false
    this.help = false
    this.clock = 0
    this.errors = 0
    this.mode = 'run'
    this.sound('start')
    this.update(0)
  }

  press(key: string) {
    if (key === 'R') {
      if (!this.canReplay) return
      this.replayUsed = true
      this.restartShift()
      return
    }
    if (key === ' ' && !this.help && (this.mode === 'title' || this.mode === 'over')) {
      Object.assign(this, new Game(), { sound: this.sound, random: this.random })
      this.beginShift()
      return
    }
    if (key === 'H' || (this.help && (key === 'Escape' || key === ' '))) {
      this.help = !this.help
      return
    }
    if (this.help) return
    if (key === ' ' || key === 'Escape') {
      if (this.mode === 'run' || this.mode === 'break') this.paused = !this.paused
      return
    }
    const index = keys.indexOf(key)
    if (index === -1 || !this.active || this.mode !== 'run') return
    if (this.broken === index) {
      this.clearJam()
      this.sound('repair')
    } else {
      const pair = this.link?.pair
      const affected = pair?.includes(index) ? pair : [index]
      for (const signal of affected) this.switches[signal] = !this.switches[signal]
      this.sound('switch')
    }
  }

  private miss(x: number, y: number, crash: boolean) {
    this.errors++
    this.combo = 0
    this.lives--
    this.sound(crash ? 'crash' : 'wrong')
    this.effects.push({ x, y, text: crash ? 'CRASH!' : 'MISS', age: 0, good: false })
    if (!this.lives) this.mode = 'over'
  }

  private arrive(train: Train) {
    const y = trackY(train)
    if (train.stop !== train.target) {
      this.miss(195, y, false)
      return
    }
    this.delivered++
    this.combo++
    const reward = Math.min(5, this.combo) * (train.express ? 200 : 100)
    this.points += reward
    this.sound('correct')
    this.effects.push({ x: 195, y, text: `+${reward}`, age: 0, good: true })
  }

  get countdown() {
    return Math.ceil(2.6 - this.clock)
  }

  update(dt: number) {
    if (!this.active) return
    const previous = this.clock
    this.clock += dt
    this.effects = this.effects.filter((e) => (e.age += dt) < 1.15)
    if (this.mode === 'break') {
      if (this.countdown <= 0) {
        this.shift++
        this.beginShift()
      }
      return
    }
    this.updateSignals(previous)
    while (this.queue.length && this.clock >= this.queue[0].at) {
      const departure = this.queue.shift()!
      this.trains.push({ ...departure, x: this.shift === 1 && departure.at === 0 ? 22 : -3 })
      if (departure.express) this.sound('express')
    }
    for (const t of this.trains) {
      t.x += dt * this.speed * (t.express ? 1.5 : 1)
      if (t.lane === undefined && t.x >= cross) {
        t.lane = this.switches[t.from * 2] ? 1 - t.from : t.from
      }
      if (t.stop === undefined && t.lane !== undefined && t.x >= fork) {
        t.stop = 2 * t.lane + Number(this.switches[t.lane * 2 + 1])
      }
    }
    for (const t of [...this.trains]) {
      if (!this.trains.includes(t)) continue
      const hit = this.trains.find(
        (o) => o !== t && Math.abs(t.x - o.x) < 16 && Math.abs(trackY(t) - trackY(o)) < 8,
      )
      if (hit) {
        this.trains = this.trains.filter((o) => o !== hit && o !== t)
        this.miss(t.x, trackY(t), true)
      } else if (t.x >= platform) {
        this.trains.splice(this.trains.indexOf(t), 1)
        this.arrive(t)
      }
      if (!this.lives) return
    }
    if (!this.queue.length && !this.trains.length) {
      if (this.errors === 0) {
        this.points += 500
        this.lives = Math.min(3, this.lives + 1)
      }
      this.clock = 0
      this.mode = 'break'
      this.sound('clear')
    }
  }
}
