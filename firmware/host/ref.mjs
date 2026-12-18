// The browser game's own engine and drawing code, driven by the same probe commands
// as the firmware. Output must match host/build/sim line for line.
// Usage: node ref.mjs <dir with patched game.ts, render.ts, pixels.ts> <dir with night.rgb, yard.rgb>
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { crc32 } from 'node:zlib'

const [, , source, raw] = process.argv
const W = 240,
  H = 135
const fb = new Uint16Array(W * H)
const to565 = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
const art = {}
for (const name of ['night', 'yard']) {
  const rgb = readFileSync(`${raw}/${name}.rgb`)
  art[name] = Uint16Array.from({ length: W * H }, (_, i) => to565(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]))
}
const ctx = {
  fillStyle: '#000000',
  fillRect(x, y, w, h) {
    for (const v of [x, y, w, h]) if (!Number.isInteger(v)) throw Error(`fractional rect ${[x, y, w, h]}`)
    const s = this.fillStyle
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    const a = s.length > 7 ? parseInt(s.slice(7, 9), 16) : 255
    if (w < 0 || h < 0) throw Error(`negative rect ${[x, y, w, h]}`)
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) {
        const p = fb[j * W + i]
        fb[j * W + i] =
          a === 255
            ? to565(r, g, b)
            : (Math.floor(((r >> 3) * a + (p >> 11) * (255 - a) + 127) / 255) << 11) |
              (Math.floor(((g >> 2) * a + ((p >> 5) & 63) * (255 - a) + 127) / 255) << 5) |
              Math.floor(((b >> 3) * a + (p & 31) * (255 - a) + 127) / 255)
      }
    }
  },
  drawImage(image) {
    fb.set(art[image.src])
  },
}
globalThis.document = { querySelector: () => ({ getContext: () => ctx }) }
globalThis.Image = class {
  decode() {
    return Promise.resolve()
  }
}
const at = (file) => pathToFileURL(`${source}/${file}`).href
const { Game, coach } = await import(at('game.ts'))
const { draw, loadArt } = await import(at('render.ts'))
await loadArt()

const view = new DataView(new ArrayBuffer(8))
const bits = (v) => (view.setFloat64(0, v), view.getBigUint64(0).toString(16).padStart(16, '0'))
const n = (v) => Number(v)
const modes = { title: 0, run: 1, break: 2, over: 3 }
const sounds = ['switch', 'correct', 'wrong', 'crash', 'express', 'clear', 'start', 'repair', 'warning', 'link']
const presses = { q: 'Q', w: 'W', a: 'A', s: 'S', _: ' ', e: 'Escape', h: 'H', r: 'R' }

let game = new Game(),
  animation = 0,
  trace = 0,
  heard = ''

function state(g) {
  let s =
    `m${modes[g.mode]} p${n(g.paused)} h${n(g.help)} sh${g.shift} pt${g.points} lv${g.lives} cb${g.combo}` +
    ` dl${g.delivered} er${g.errors} ck${bits(g.clock)} sw${g.switches.map(n).join('')} br${g.broken}` +
    ` ru${n(g.replayUsed)} cr${n(g.canReplay)} cd${g.countdown + 0} sp${bits(g.speed)}`
  const w = g.warning,
    l = g.link,
    u = g.upcomingLink,
    hint = coach(g)
  s += w ? ` W${w.key}` : ' W-'
  s += l ? ` L${l.pair.join('')}` : ' L-'
  s += u ? ` U${u.pair.join('')}` : ' U-'
  s += hint ? ` H${hint.key},${hint.target},${bits(hint.distance)}` : ' H-'
  s += ` J${g.jams.length}` + g.jams.map((j) => `:${bits(j.start)},${bits(j.end)},${j.key}`).join('')
  s += ` K${g.links.length}` + g.links.map((k) => `:${bits(k.start)},${bits(k.end)},${k.pair.join(',')}`).join('')
  s += ` Q${g.queue.length}` + g.queue.map((d) => `:${d.from},${d.target},${n(d.express)},${bits(d.at)}`).join('')
  s +=
    ` T${g.trains.length}` +
    g.trains.map((t) => `:${bits(t.x)},${t.lane ?? -1},${t.stop ?? -1},${t.target},${n(t.express)},${t.from}`).join('')
  s +=
    ` E${g.effects.length}` +
    g.effects.map((e) => `:${bits(e.x)},${bits(e.y)},${e.text},${bits(e.age)},${n(e.good)}`).join('')
  s += ` N${heard}`
  heard = ''
  return s
}

for await (const line of createInterface({ input: process.stdin })) {
  const arg = line.slice(2)
  switch (line[0]) {
    case 't': {
      game = new Game()
      let seed = Number(arg)
      game.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      game.sound = (cue) => (heard += sounds.indexOf(cue))
      animation = 0
      trace = 0
      heard = ''
      console.log('T ok')
      break
    }
    case 'k':
      for (const c of arg) if (presses[c]) game.press(presses[c])
      break
    case 'f':
      for (let i = Number(arg); i > 0; i--) {
        game.update(1 / 60)
        if (!game.paused && !game.help) animation += 1 / 60
        trace = crc32(state(game), trace)
      }
      break
    case 's':
      console.log(`S ${state(game)} trace=${trace.toString(16).padStart(8, '0')}`)
      break
    case 'c':
      draw(game, animation)
      console.log(`C ${crc32(new Uint8Array(fb.buffer)).toString(16).padStart(8, '0')}`)
      break
    case 'x':
      console.log('X ok')
      break
  }
}
