import assert from 'node:assert/strict'
import test from 'node:test'
import { Game, coach, keys, notice } from '../src/game.ts'
import { nextShift, play, reactive, rng } from './dispatch.mjs'

function run() {
  const game = new Game()
  game.press(' ')
  return game
}

function advance(game, seconds) {
  for (let frame = 0; frame < seconds * 60; frame++) game.update(1 / 60)
}

test('help and pause freeze time, including when stacked', () => {
  const g = run()
  g.press(' ')
  g.press('H')
  advance(g, 1)
  g.press('H')
  g.press('Q')
  advance(g, 1)
  assert.equal(g.clock, 0)
  assert.equal(g.switches[0], false)
  g.press(' ')
  advance(g, 1)
  assert.ok(g.clock > 0)
})

test('R is inert on the title, moving trains, help and the intermission, even with pause behind them', () => {
  const g = new Game()
  function blocked() {
    const before = JSON.stringify(g)
    assert.equal(g.canReplay, false)
    g.press('R')
    assert.equal(JSON.stringify(g), before)
  }
  blocked()
  g.press(' ')
  advance(g, 1)
  blocked()
  g.press('H')
  blocked()
  g.press('H')
  g.press(' ')
  g.press('H')
  blocked()
  g.press('H')
  g.press(' ')
  play(g, reactive)
  assert.equal(g.mode, 'break')
  blocked()
  g.press(' ')
  blocked()
})

test('one replay is available while paused or at game over; further presses are ignored', () => {
  for (const mode of ['pause', 'over']) {
    const g = run()
    const cues = []
    g.sound = (cue) => cues.push(cue)
    const fresh = run()
    fresh.sound = g.sound
    fresh.replayUsed = true
    g.press('W')
    advance(g, 12)
    assert.equal(g.points, 100)
    if (mode === 'pause') g.press(' ')
    else advance(g, 21)
    assert.equal(g.canReplay, true)
    g.press('R')
    assert.deepEqual(g, fresh)
    assert.equal(cues.at(-1), 'start')
    advance(g, 1)
    g.press(' ')
    assert.equal(g.canReplay, false)
    g.press('R')
    assert.equal(g.paused, true)
    assert.ok(g.clock > 0)
  }
})

test('later shifts replay the original schedule and starting resources without rerolling', () => {
  const g = run()
  let seed = 56
  g.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 500 && g.shift < 3; i++) {
    const hint = coach(g)
    if (hint) g.press(hint.key)
    advance(g, 0.25)
  }
  assert.equal(g.shift, 3)
  assert.ok(g.points > 0 && g.jams.length === 1)
  assert.equal(g.broken, -1)
  g.random = () => assert.fail('restart should not generate new departures or jams')
  const initial = structuredClone(g.checkpoint)
  const jams = structuredClone(g.jams)
  advance(g, 5)
  g.press(' ')
  g.press('R')
  assert.deepEqual(g.jams, jams)
  assert.deepEqual(g.switches, initial.switches)
  assert.deepEqual(g.queue, initial.queue.slice(1))
  assert.equal(g.points, initial.points)
  play(g, reactive)
  assert.equal(g.mode, 'break')
  assert.equal(g.replayUsed, true)
})

test('a replay after game over restores the hearts brought into Shift 2, Space starts a new run', () => {
  const g = run()
  // Miss the opening train, then follow the hints to clear the shift.
  advance(g, 10)
  while (g.mode === 'run' && g.clock < 40) {
    const hint = coach(g)
    if (hint) g.press(hint.key)
    advance(g, 0.25)
  }
  assert.equal(g.mode, 'break')
  const score = g.points
  const hearts = g.lives
  assert.ok(hearts < 3)
  g.random = () => 0
  advance(g, 3)
  assert.equal(g.shift, 2)
  for (const key of ['R', ' ']) {
    if (!g.switches[0]) g.press('Q')
    advance(g, 32)
    assert.equal(g.mode, 'over')
    g.press(key)
    assert.equal(g.shift, key === 'R' ? 2 : 1)
    assert.equal(g.lives, key === 'R' ? hearts : 3)
    assert.equal(g.points, key === 'R' ? score : 0)
    assert.equal(g.replayUsed, key === 'R')
  }
})

test('the engine commits once at each junction', () => {
  const g = run()
  g.press('W')
  advance(g, 3)
  g.press('Q')
  advance(g, 5)
  g.press('W')
  advance(g, 4)
  assert.equal(g.delivered, 1)
  assert.equal(g.lives, 3)
})

test('the opening hints work with realistic reaction time', () => {
  const g = run()
  while (g.mode === 'run' && g.clock < 40) {
    const key = coach(g)?.key
    advance(g, 0.7)
    if (key) g.press(key)
  }
  assert.equal(g.delivered, 6)
  assert.equal(g.mode, 'break')
  g.press('R')
  assert.equal(g.points, 2500)
  assert.equal(g.mode, 'break')
  const remaining = g.countdown
  g.press(' ')
  advance(g, 3)
  assert.equal(g.countdown, remaining)
  g.press(' ')
  advance(g, 3)
  assert.equal(g.shift, 2)
})

test('a collision costs one heart for the pair', () => {
  const g = run()
  g.trains = [0, 1].map((from) => ({ from, x: 81, lane: 1 - from, at: 0, target: 0, express: false }))
  g.update(0.01)
  assert.equal(g.lives, 2)
  assert.equal(g.trains.length, 0)
  assert.equal(g.effects[0].text, 'CRASH!')
})

test('missing three trains ends a run and retry resets it', () => {
  const g = run()
  advance(g, 32)
  assert.equal(g.mode, 'over')
  g.press(' ')
  assert.deepEqual(g.switches, [false, false, false, true])
  assert.equal(g.lives, 3)
  assert.equal(g.clock, 0)
  assert.equal(g.points, 0)
  assert.equal(g.mode, 'run')
})

function reach(shift, seed = 45) {
  const g = run()
  g.random = rng(seed)
  while (g.shift < shift) {
    play(g, reactive)
    assert.equal(g.errors, 0)
    nextShift(g)
  }
  return g
}

test('the warning precedes a real conflicting route; one tap fixes, the next flips', () => {
  const g = reach(3)
  const { key, start } = g.jams[0]
  const [before, local] = g.queue.slice(4, 6)
  assert.equal(before.from, key / 2)
  assert.equal(local.from, key / 2)
  assert.notEqual(before.target >> 1, local.target >> 1)
  for (let i = 0; i < 100 && g.clock < start - notice; i++) {
    const key = reactive(g)
    advance(g, 0.4)
    if (key) g.press(key)
  }
  assert.equal(g.warning.key, key)
  assert.equal(g.broken, -1)
  g.press(' ')
  advance(g, 2)
  assert.equal(g.warning.key, key)
  g.press(' ')
  advance(g, start - g.clock)
  assert.equal(g.warning, undefined)
  assert.equal(g.broken, key)
  const old = g.switches[key]
  g.press(keys[key])
  assert.equal(g.broken, -1)
  advance(g, 0.4)
  assert.equal(g.switches[key], old)
  g.press(keys[key])
  assert.equal(g.switches[key], !old)
})

test('links flip both ways, expire and replay identically without restoring the token', () => {
  const g = reach(5)
  const initial = JSON.stringify(g)
  const {
    start,
    end,
    pair: [a, b],
  } = g.links[0]
  assert.ok(g.upcomingLink)
  assert.equal(g.link, undefined)
  advance(g, start + 0.1)
  const old = [...g.switches]
  g.press(keys[a])
  assert.equal(g.switches[a], !old[a])
  assert.equal(g.switches[b], !old[b])
  g.press(keys[b])
  assert.deepEqual(g.switches, old)
  advance(g, end - start)
  assert.equal(g.link, undefined)
  g.press(keys[a])
  assert.equal(g.switches[b], old[b])
  g.press(' ')
  g.press('R')
  assert.deepEqual(JSON.parse(JSON.stringify(g)), { ...JSON.parse(initial), replayUsed: true })
  play(g, reactive)
  nextShift(g)
  assert.equal(g.shift, 6)
  advance(g, 1)
  g.press(' ')
  g.press('R')
  assert.ok(g.clock > 0)
})

test('one unassisted 400 ms bot clears 20 shifts with no speedup or conflicting incidents', () => {
  const g = run()
  g.random = rng(42)
  for (let shift = 1; shift <= 20; shift++) {
    assert.equal(g.shift, shift)
    assert.equal(g.speed, Math.min(34, 14 + shift * 2.5))
    assert.equal(g.links.length, shift < 5 ? 0 : shift < 8 ? 1 : shift < 11 ? 2 : 3)
    if (shift >= 5 && shift < 8) assert.deepEqual(g.links[0].pair, [0, 2])
    if (shift === 8)
      assert.deepEqual(
        g.links.map((link) => link.pair),
        [
          [1, 3],
          [0, 2],
        ],
      )
    if (shift === 9) assert.ok(g.links.some(({ pair: [a, b] }) => a % 2 !== b % 2))
    if (shift < 3) assert.deepEqual(g.jams, [])
    for (const link of g.links) {
      for (const jam of g.jams) {
        assert.ok(!link.pair.includes(jam.key) || jam.end <= link.start || link.end <= jam.start)
      }
    }
    assert.deepEqual(play(g, reactive).losses, [])
    assert.equal(g.mode, 'break')
    assert.equal(g.replayUsed, false)
    if (shift !== 20) nextShift(g)
  }
  assert.equal(g.delivered, 219)
})
