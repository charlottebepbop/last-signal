import {
  coach,
  cross,
  firstLinkShift,
  fork,
  keys,
  lines,
  merge,
  notice,
  stops,
  trackY,
  type Game,
  type Train,
} from './game'
import { box, center, ctx, gold, gray, ink, text, white } from './pixels'
import nightUrl from './assets/night.png'
import yardUrl from './assets/yard.png'

const night = new Image(),
  yard = new Image()
export async function loadArt() {
  night.src = nightUrl
  yard.src = yardUrl
  await Promise.all([night.decode(), yard.decode()])
}

const colors = ['#ff6054', '#54c3ff', '#ffbd32', '#52edac']
const names = ['RED', 'BLUE', 'GOLD', 'GREEN']
const violet = '#d99aff'
const symbols = [
  [14, 31, 31, 31, 14],
  [31, 31, 31, 31, 31],
  [4, 14, 14, 31, 31],
  [4, 14, 31, 14, 4],
]
function badge(x: number, y: number, id: number) {
  box(x - 5, y - 5, 11, 11, ink)
  box(x - 4, y - 4, 9, 9, colors[id])
  symbols[id].forEach((row, j) => {
    for (let i = 0; i < 5; i++) if (row & (1 << i)) box(x - 2 + i, y - 2 + j, 1, 1, ink)
  })
}

function title(now: number) {
  ctx.drawImage(night, 0, 0)
  for (const [i, [x, y]] of [
    [33, 8],
    [107, 33],
    [134, 19],
    [9, 21],
    [230, 30],
    [86, 11],
    [220, 12],
  ].entries()) {
    if (Math.sin(now * 2.6 + i * 4) > 0.8) {
      box(x - 1, y, 3, 1, white)
      box(x, y - 1, 1, 3, white)
    }
  }
  for (let i = 0; i < 20; i++) {
    const t = (now * 0.7 + i * 0.27) % 1
    const x = 148 + t * (18 + i * 1.9)
    const y = 46 - t * (5 + ((i * 7) % 14)) - Math.sin(i + now * 5)
    box(x, y, 1, 1, t > 0.75 ? '#ad5755' : i % 2 ? '#ff9b3b' : '#ffe581')
  }
  const offset = Math.floor(now * 2) % 2
  for (let i = 0; i < 4; i++) box(14 + i + offset, 81 + i, 1, 7 - 2 * i, gold)
  text('SPACE TO START', 23, 82, ink)
  text('SPACE TO START', 23, 81, white)
}

function rail(x: number, y: number, end: number, to: number, layer: number) {
  for (let i = x; i <= end; i++) {
    const j = Math.round(y + ((to - y) * (i - x)) / (end - x))
    if (layer === 0) {
      box(i, j - 4, 1, 9, ink)
    } else if (layer === 1) {
      if (i % 4 === 0) box(i, j - 4, 2, 9, '#704756')
    } else {
      box(i, j - 2, 1, 1, '#998699')
      box(i, j + 2, 1, 1, '#79647d')
    }
  }
}

function station(id: number) {
  const y = stops[id],
    c = colors[id]
  box(210, y - 11, 30, 17, ink)
  box(211, y - 8, 29, 13, '#43405a')
  box(212, y - 4, 10, 9, ink)
  box(213, y - 6, 8, 2, ink)
  box(209, y - 12, 31, 4, ink)
  box(210, y - 11, 30, 2, c)
  box(210, y + 4, 30, 2, ink)
  box(224, y + 3, 16, 1, c)
  badge(230, y - 3, id)
  box(237, y - 5, 2, 4, '#ffb040')
}

function tracks(g: Game) {
  for (let layer = 0; layer < 3; layer++) {
    for (const [lane, y] of lines.entries()) {
      rail(0, y, fork, y, layer)
      rail(cross, y, merge, lines[1 - lane], layer)
      for (const to of stops.slice(lane * 2, lane * 2 + 2)) {
        rail(fork, y, fork + 32, to, layer)
        rail(fork + 32, to, 216, to, layer)
      }
    }
  }
  stops.forEach((_, i) => station(i))
  for (const [i, on] of g.switches.entries()) {
    const lane = i >> 1,
      x = i % 2 ? fork : cross,
      y = lines[lane]
    const to = i % 2 ? stops[lane * 2 + Number(on)] : lines[on ? 1 - lane : lane]
    const slope = (to - y) / (i % 2 ? 32 : merge - cross)
    const cy = lane ? y + 13 : y - 18
    const jammed = i === g.broken
    const warning = g.warning
    const linked = g.link?.pair.includes(i)
    const light = jammed ? colors[0] : linked ? violet : gold
    box(x, Math.min(y, cy), 1, Math.abs(y - cy), ink)
    box(x - 3, y - 3, 7, 7, ink)
    for (let j = 0; j <= 17; j++) {
      box(x + j, y + slope * j - 1, 1, 3, ink)
      box(x + j, y + slope * j, 1, 1, light)
    }
    box(x - 2, y - 2, 5, 5, light)
    box(x - 1, y - 1, 3, 3, ink)
    const arrow = y + slope * 17
    for (let j = 0; j <= 3; j++) {
      box(x + 17 - j, arrow - j, 1, 1, light)
      box(x + 17 - j, arrow + j, 1, 1, light)
    }
    box(x - 8, cy - 8, 17, 17, ink)
    box(x - 7, cy - 7, 15, 14, light)
    box(x - 6, cy - 6, 13, 12, '#1a1933')
    text(keys[i], x - 2, cy - 4, white)
    if (linked) {
      box(x - 13, cy - 5, 7, 9, ink)
      text('+', x - 12, cy - 4, violet)
    }
    if (jammed || warning?.key === i) {
      box(x + 6, cy - 10, 7, 10, jammed ? colors[0] : gold)
      text('!', x + 7, cy - 9, ink)
      if (warning) {
        box(x - 7, cy + 4, 15, 2, ink)
        box(x - 7, cy + 4, Math.ceil((15 * (warning.start - g.clock)) / notice), 2, colors[0])
      }
    }
  }
}

function train(t: Train, now: number) {
  const x = Math.round(t.x),
    y = Math.round(trackY(t)),
    c = colors[t.target]
  for (let i = 0; i < 4; i++) {
    const a = (now * 1.7 + i * 0.25) % 1
    box(x - 4 - a * 9, y - 11 - a * 6, 2, 2, a > 0.55 ? '#746080' : '#ccadbc')
  }
  box(x - 11, y - 8, 12, 9, ink)
  box(x - 10, y - 7, 9, 5, c)
  box(x - 10, y - 7, 8, 1, white)
  box(x - 6, y - 11, 3, 5, ink)
  box(x - 7, y - 11, 5, 1, c)
  box(x - 1, y - 6, 2, 2, '#fff294')
  for (let i = 0; i <= 20; i++) {
    const py = i < 9 ? y : Math.round(trackY(t, t.x - i))
    box(x - i, py - 3, 1, 4, ink)
    box(x - i, py - 2, 1, 1, '#ff8445')
    if ([3, 9, 16].includes(i)) {
      box(x - i - 2, py - 1, 5, 3, ink)
      box(x - i - 1, py, 2, 1, gray)
    }
  }
  badge(x - 15, Math.round(trackY(t, t.x - 15)) - 6, t.target)
  if (t.express) text('!', x - 10, y - 16, white)
}

function status(g: Game) {
  const link = g.link ?? g.upcomingLink
  if (link) {
    const label = link.pair.map((i) => keys[i]).join('+')
    text(`${g.link ? 'LINKED' : 'SOON'} ${label}`, 6, 125, g.link ? violet : gray)
  }
  const warning = g.warning
  const jamActive = g.broken !== -1 || !!warning
  if (jamActive) {
    const alert = warning
      ? `${keys[warning.key]} JAM IN ${(Math.ceil(10 * (warning.start - g.clock)) / 10).toFixed(1)}S`
      : `JAM! TAP ${keys[g.broken]}`
    center(alert, 125, warning ? gold : colors[0], 1, 112)
  }
  if (g.shift === 1) {
    const hint = coach(g)
    if (hint) {
      center(`TAP ${hint.key} TO ROUTE TO ${names[hint.target]}`, 125, colors[hint.target])
      return
    }
  }
  if (!link) text(`CHAIN X${Math.min(5, g.combo || 1)}`, 6, 125, g.combo > 1 ? gold : gray)
  const next = g.queue[0]
  if (next) {
    const prefix = jamActive ? (next.express ? '! ' : '') : next.express ? 'EXPRESS ' : 'NEXT '
    const label = `${prefix}${next.from ? 'LOW' : 'TOP'}: ${names[next.target]}`
    text(label, 234 - 6 * label.length, 125, colors[next.target])
  } else text('LAST TRAIN', 174, 125, gold)
}

function hud(g: Game) {
  text(String(g.points).padStart(6, '0'), 6, 3, gold)
  center('SHIFT ' + String(g.shift).padStart(2, '0'), 3)
  text(g.replayUsed ? 'R USED' : '1 RETRY', 152, 3, g.replayUsed ? gray : colors[3])
  for (let i = 0; i < 3; i++) {
    const x = 201 + i * 12,
      c = i < g.lives ? '#ff5753' : '#44324a'
    box(x, 3, 3, 1, c)
    box(x + 4, 3, 3, 1, c)
    box(x - 1, 4, 9, 3, c)
    for (let j = 0; j < 4; j++) box(x + j, 7 + j, 7 - 2 * j, 1, c)
    if (i < g.lives) box(x, 4, 2, 1, '#ffb091')
  }
}

function panel(y: number, h: number, w = 184) {
  box(0, 0, 240, 135, '#06041a99')
  box(120 - w / 2, y, w, h, ink)
  box(122 - w / 2, y + 2, w - 4, h - 4, '#826088')
  box(123 - w / 2, y + 3, w - 6, h - 6, '#16132a')
}

function help() {
  panel(0, 135, 240)
  center('HOW TO PLAY      H TO RETURN', 9, gold)
  center('MATCH TRAIN AND STATION SIGNS', 22)
  for (let i = 0; i < 4; i++) badge(90 + 20 * i, 38, i)
  center('Q / A    CROSS OR GO STRAIGHT', 50)
  center('W / S    PICK UPPER OR LOWER ', 61)
  center('SWITCH BEFORE THE ENGINE PASSES', 73, gray)
  center('EACH MISS OR CRASH COSTS A HEART', 84, gray)
  center('PURPLE PAIR FLIPS TOGETHER', 95, violet)
  center('TAP A JAMMED KEY ONCE TO FIX IT', 106, gray)
  center('R ONCE PER RUN: PAUSED OR GAME OVER', 119, gold)
}

export function draw(g: Game, now: number) {
  if (g.help) return help()
  if (g.mode === 'title') title(now)
  else {
    ctx.drawImage(yard, 0, 0)
    tracks(g)
    hud(g)
    for (const t of g.trains) train(t, now)
    for (const e of g.effects) {
      const y = Math.max(14, e.y - 13 - e.age * 9)
      box(e.x - e.text.length * 3 - 2, y - 2, e.text.length * 6 + 3, 11, ink)
      center(e.text, y, e.good ? colors[3] : colors[0], 1, e.x)
    }
    status(g)
  }
  if (g.paused) {
    panel(34, 66)
    center('PAUSED', 44, gold, 2)
    center('SPACE TO RESUME', 69)
    if (g.mode === 'run')
      center(g.canReplay ? 'R TO REPLAY SHIFT' : 'REPLAY USED', 83, g.canReplay ? gold : gray)
  } else if (g.mode === 'over') {
    panel(23, 89)
    center('SHIFT OVER', 34, gold, 2)
    center(`${g.delivered} DELIVERED`, 58)
    center(`SCORE ${g.points}`, 71)
    center(g.replayUsed ? 'REPLAY USED' : `R TO REPLAY SHIFT ${g.shift}`, 86, gold)
    center('SPACE FOR NEW RUN', 98, white)
  } else if (g.mode === 'break') {
    panel(31, 73)
    center(`SHIFT ${g.shift} CLEAR`, 41, gold)
    center(g.errors ? `${g.errors} INCIDENTS` : 'PERFECT! +500', 55)
    const linksNext = g.shift + 1 >= firstLinkShift
    const message =
      g.shift === 1
        ? 'HINTS OFF - MATCH THE SIGNS'
        : linksNext
          ? 'PURPLE PAIR FLIPS TOGETHER'
          : 'WATCH FOR JAMMED SIGNALS'
    center(message, 72, linksNext ? violet : gray)
    center(`NEXT SHIFT IN ${g.countdown}`, 87, gold)
  }
}
