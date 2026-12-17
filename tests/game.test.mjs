import assert from 'node:assert/strict'
import test from 'node:test'
import { Game, coach, keys } from '../src/game.ts'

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

test('restart restores the first shift during pause, help and game over', () => {
  const g = run()
  const cues = []
  g.sound = (cue) => cues.push(cue)
  const fresh = run()
  fresh.sound = g.sound
  for (const mode of ['run', 'pause', 'help', 'over']) {
    g.press('W')
    advance(g, 12)
    assert.equal(g.points, 100)
    if (mode === 'pause') g.press(' ')
    else if (mode === 'help') g.press('H')
    else g.mode = mode
    g.press('R')
    assert.deepEqual(g, fresh)
    assert.equal(cues.at(-1), 'start')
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
  assert.ok(g.points > 0 && g.broken >= 0)
  g.random = () => assert.fail('restart should not generate new departures or jams')
  g.press('R')
  const initial = JSON.stringify(g)
  for (let i = 0; i < 2; i++) {
    g.press(keys[g.broken])
    g.press('Q')
    advance(g, 13)
    assert.notEqual(g.clock, 0)
    g.press('R')
    assert.equal(JSON.stringify(g), initial)
  }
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

test('higher-speed schedules stay routable even with express trains and jams', () => {
  const g = run()
  let seed = 45
  g.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 4000 && g.shift < 15; i++) {
    const key = g.broken === -1 ? coach(g)?.key : keys[g.broken]
    if (key) g.press(key)
    advance(g, 0.25)
    assert.equal(g.lives, 3, `shift ${g.shift}, ${g.clock} seconds`)
  }
  assert.equal(g.shift, 15)
})
