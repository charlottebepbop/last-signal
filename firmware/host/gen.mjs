// Writes probe scripts by playing the browser engine: a careful bot, one that slips
// and loses in later shifts, and one that mashes keys to reach every screen.
// Usage: node gen.mjs <dir with patched game.ts> <bot|sloppy|chaos> <first seed> <count>
import { pathToFileURL } from 'node:url'

const [, , source, kind, first, count] = process.argv
const { Game, cross, fork, keys } = await import(pathToFileURL(`${source}/game.ts`).href)
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const letter = { Q: 'q', W: 'w', A: 'a', S: 's', ' ': '_', Escape: 'e', H: 'h', R: 'r' }

// Same player as tests/dispatch.mjs.
function reactive(g) {
  const jobs = []
  for (const t of g.trains) {
    if (t.x < 9 || t.stop !== undefined) continue
    const lane = t.target >> 1
    const speed = g.speed * (t.express ? 1.5 : 1)
    if (t.lane === undefined) jobs.push({ key: t.from * 2, desired: lane !== t.from, due: (cross - t.x) / speed })
    if ((t.lane ?? lane) === lane) jobs.push({ key: lane * 2 + 1, desired: Boolean(t.target % 2), due: (fork - t.x) / speed })
  }
  const reserved = new Set()
  for (const { key, desired } of jobs.sort((a, b) => a.due - b.due)) {
    if (reserved.has(key)) continue
    if (g.switches[key] !== desired) return keys[key]
    reserved.add(key)
    if (g.link?.pair.includes(key)) g.link.pair.forEach((i) => reserved.add(i))
  }
}

const out = []
for (let seed = Number(first); seed < Number(first) + Number(count); seed++) {
  const g = new Game()
  g.random = rng(seed)
  const noise = rng(seed + 7919)
  out.push(`t ${seed}`, 's', 'c')
  let frames = 0
  const step = (n) => {
    for (let i = 0; i < n; i++) g.update(1 / 60)
    frames += n
    out.push(`f ${n}`)
  }
  const press = (key) => {
    g.press(key)
    out.push(`k ${letter[key]}`)
  }
  const look = () => out.push('s', 'c')
  press(' ')
  if (kind === 'bot' || kind === 'sloppy') {
    const sloppy = kind === 'sloppy'
    let pending, wait = 0, runs = 0
    while (frames < 60 * 60 * (sloppy ? 8 : 14) && g.shift <= 20 && runs < 8) {
      if (g.mode === 'over') {
        if (!sloppy) break
        look()
        step(30)
        press(noise() < 0.6 ? 'R' : ' ')
        runs++
      }
      if (g.mode === 'break') pending = undefined, (wait = 0)
      else if (wait <= 0) {
        if (pending) press(pending)
        pending = reactive(g)
        // A slip every so often: a wrong key, or a pause and resume.
        if (sloppy && noise() < 0.07) pending = keys[Math.floor(noise() * 4)]
        if (sloppy && noise() < 0.02) press(' '), step(5), look(), press(noise() < 0.3 ? 'H' : ' '), step(3), look(), g.help && press('H'), g.paused && press(' ')
        wait = 24
      }
      step(1)
      if (g.mode !== 'break') wait--
      if (frames % 97 === 0) look()
    }
  } else {
    const all = ['Q', 'W', 'A', 'S', ' ', 'Escape', 'H', 'R']
    let runs = 0
    while (frames < 60 * 60 * 4 && runs < 6) {
      const roll = noise()
      if (roll < 0.05) press(all[Math.floor(noise() * all.length)])
      else if (roll < 0.09) {
        const wanted = reactive(g)
        if (wanted) press(wanted)
      }
      step(1 + Math.floor(noise() * 12))
      if (noise() < 0.2) look()
      if (g.mode === 'over') {
        look()
        step(20)
        press(noise() < 0.5 ? 'R' : ' ')
        look()
        runs++
      }
    }
  }
  look()
}
console.log(out.join('\n'))
