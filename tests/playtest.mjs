import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { Game, keys } from '../src/game.ts'
import { delay, fps, nextShift, play, reactive, rng } from './dispatch.mjs'

const seed = 42
const game = new Game()
game.random = rng(seed)
game.press(' ')
const times = (actions) => actions.map(([f, key]) => `${key}@${(f / fps).toFixed(1)}`).join(' ')
const runs = []
const cases = []
let presses = 0,
  repairs = 0,
  jamCount = 0,
  linkCount = 0
game.sound = (cue) => {
  if (cue === 'repair') repairs++
}

// Re-run logged inputs through the real simulation, not the decision function.
// This checks that the timings alone reproduce every recorded outcome.
function verify(snapshot, result) {
  const copy = restore(snapshot)
  const inputs = new Map(result.actions)
  const replay = play(copy, (_, frame) => inputs.get(frame))
  assert.deepEqual(replay, result)
  assert.ok(result.actions.every(([f, k], i, a) => keys.includes(k) && f - (a[i - 1]?.[0] ?? 0) >= delay))
  return copy
}

function restore(snapshot) {
  const copy = Object.assign(new Game(), JSON.parse(snapshot))
  copy.random = () => assert.fail('No schedule rerolls in an isolated shift')
  return copy
}

for (let shift = 1; shift <= 20; shift++) {
  assert.equal(game.shift, shift)
  const snapshot = JSON.stringify(game)
  const count = game.trains.length + game.queue.length
  const before = game.delivered
  const clean = play(game, reactive)
  assert.deepEqual(clean.losses, [], `Loss in shift ${shift}`)
  assert.equal(game.mode, 'break')
  assert.equal(game.delivered - before, count)
  assert.equal(game.replayUsed, false)
  assert.equal(verify(snapshot, clean).points, game.points)
  presses += clean.actions.length
  jamCount += game.jams.length
  linkCount += game.links.length

  // Branch at every press, skipping exactly one opportunity. Let the bot
  // reassess normally on the following tick, rather than forcing more errors.
  for (const [skip, key] of clean.actions) {
    const probe = restore(snapshot)
    const failed = play(probe, (g, frame) => (frame === skip ? undefined : reactive(g)))
    if (!failed.losses.length) continue
    verify(snapshot, failed)
    const prefix = ([f]) => f < skip
    assert.deepEqual(clean.actions.filter(prefix), failed.actions.filter(prefix))
    const fixed = verify(snapshot, clean)
    assert.equal(fixed.errors, 0)
    assert.equal(fixed.delivered - before, count)
    for (const loss of failed.losses) {
      cases.push({ shift, skip, key, loss, failed })
    }
  }
  runs.push({ shift, count, clean, jams: game.jams, links: game.links })
  if (shift < 20) nextShift(game)
}

// Check the new pattern timings across multiple full runs, without resetting
// switches between shifts or relying on perfect-shift heart restoration.
let delivered = 0
for (let sample = 1; sample <= 100; sample++) {
  const run = new Game()
  run.random = rng(sample)
  run.press(' ')
  for (let shift = 1; shift <= 20; shift++) {
    assert.equal(run.shift, shift)
    const expected = run.delivered + run.trains.length + run.queue.length
    assert.deepEqual(play(run, reactive).losses, [], `Seed ${sample}, shift ${shift}`)
    assert.equal(run.mode, 'break')
    assert.equal(run.delivered, expected)
    assert.equal(run.replayUsed, false)
    if (shift < 20) nextShift(run)
  }
  delivered += run.delivered
}

const crashes = cases.filter((c) => c.loss.kind === 'CRASH!').length
const report = [
  'LAST SIGNAL   /   20-SHIFT INPUT AUDIT',
  '',
  `Seed ${seed}  |  ${fps} frames/s  |  ${delay} frames (${delay / fps}s) from decision to keypress`,
  `20 shifts cleared  |  ${game.delivered} trains delivered  |  ${game.points} points`,
  `${presses} keypresses  |  ${jamCount} jams (${repairs} manual repairs)  |  ${linkCount} interlocks`,
  '0 hearts lost  |  0 replays  |  no pauses',
  '',
  'The bot reads visible engines and current switch/link states, not the queue.',
  'It acts on the earliest wrong route. No simultaneous presses or lookahead.',
  '',
  'SCHEDULE SWEEP   /   seeds 1 through 100, same input delay',
  `Shifts 1-20 cleared in all 100 runs  |  ${delivered} deliveries  |  0 losses or replays`,
  '',
  `STRESS TEST   /   ${presses} separate single-omission trials`,
  `Lost hearts: ${cases.length} (${crashes} crashes, ${cases.length - crashes} misses). All ${cases.length} avoidable.`,
  'Each trial skipped one scheduled key, then let the same bot recover.',
  'For every loss, both the failed and clean traces were replayed from the',
  'identical shift snapshot, including switches, trains, jams and links.',
  'Inputs match up to the omitted key. The clean continuation delivered every',
  'train. These results cover the tested schedules, not every random game.',
  '',
  'Shift    Loss time       Restore key     Verified outcome',
  ...cases.map(
    ({ shift, skip, key, loss }) =>
      `  ${String(shift).padStart(2)}     ${(loss.frame / fps).toFixed(2).padStart(5)}s ${loss.kind.padEnd(7)} ${key} at ${(skip / fps).toFixed(1).padStart(4)}s       0 lost hearts`,
  ),
  '',
  'TIME LOG   /   times in seconds since each shift began',
  'Each clean line is the verified alternative for every loss in that shift.',
  'Jam times mark lockout start (warning 1.4s earlier); fixing ends it early.',
  'Reproduce from source: npm run playtest',
]
for (const { shift, count, clean, jams, links } of runs) {
  report.push('', `Shift ${shift}   /   ${count} of ${count} delivered`)
  for (const j of jams) report.push(`  Jam ${keys[j.key]} ${j.start.toFixed(3)}-${j.end.toFixed(3)}`)
  for (const l of links)
    report.push(`  Link ${l.pair.map((i) => keys[i]).join('+')} ${l.start.toFixed(3)}-${l.end.toFixed(3)}`)
  report.push(`  Clean: ${times(clean.actions)}`)
  for (const c of cases.filter((c) => c.shift === shift)) {
    report.push(`  Skipped ${c.key}@${(c.skip / fps).toFixed(1)}: ${times(c.failed.actions)}`)
  }
}
const output = report.join('\n') + '\n'
if (process.argv[2]) writeFileSync(process.argv[2], output)
console.log(output)
