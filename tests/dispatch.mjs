import { cross, fork, keys } from '../src/game.ts'

export const fps = 60
export const delay = 24

// Only consider locomotives already visible on the board, never queued trains.
function demands(g) {
  const jobs = []
  for (const t of g.trains) {
    if (t.x < 9 || t.stop !== undefined) continue
    const lane = t.target >> 1
    const speed = g.speed * (t.express ? 1.5 : 1)
    if (t.lane === undefined) {
      jobs.push({ key: t.from * 2, desired: lane !== t.from, due: (cross - t.x) / speed })
    }
    if ((t.lane ?? lane) === lane) {
      jobs.push({ key: lane * 2 + 1, desired: Boolean(t.target % 2), due: (fork - t.x) / speed })
    }
  }
  return jobs.sort((a, b) => a.due - b.due)
}

// A simple player: aim at the earliest wrong signal, respecting the current
// pair, without predicting where a train will be when the press lands.
export function reactive(g) {
  const reserved = new Set()
  for (const { key, desired } of demands(g)) {
    if (reserved.has(key)) continue
    if (g.switches[key] !== desired) return keys[key]
    reserved.add(key)
    if (g.link?.pair.includes(key)) g.link.pair.forEach((i) => reserved.add(i))
  }
}

// A decision made at frame f cannot be acted on before f+24. No key
// buffering, pausing, or spending the run's replay to erase a mistake.
export function play(g, decide) {
  const actions = [],
    losses = []
  let frame = 0
  while (g.mode === 'run' && frame < fps * 60) {
    const key = decide(g, frame + delay)
    for (let tick = 0; tick < delay && g.mode === 'run'; tick++) {
      frame++
      const before = g.errors
      g.update(1 / fps)
      if (g.errors > before) {
        for (const effect of g.effects.filter((e) => !e.good && e.age === 0)) {
          losses.push({ frame, kind: effect.text })
        }
      }
    }
    if (key && g.mode === 'run') {
      actions.push([frame, key])
      g.press(key)
    }
  }
  if (frame >= fps * 60 || g.errors !== losses.length) throw Error('Incomplete shift or event log')
  return { actions, losses }
}

export function nextShift(g) {
  while (g.mode === 'break') g.update(1 / fps)
}

export function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
