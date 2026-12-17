import './style.css'
import { Game, keys, type Sound } from './game'
import { draw, loadArt } from './render'

const game = new Game()
const best = document.querySelector('output')!
const audio = document.querySelector('.audio')!
const status = document.querySelector<HTMLElement>('#status')!
const action = document.querySelector('#action')!
const restart = document.querySelector<HTMLButtonElement>('#restart')!
const replayLabel = document.querySelector('#replay-label')!
const canvas = document.querySelector('canvas')!
const keycaps = Array.from(document.querySelectorAll('kbd'))
let high = 0
let silent = false
let context: AudioContext | undefined
let loaded = false

try {
  high = Number(localStorage.getItem('last-signal-best')) || 0
  silent = localStorage.getItem('last-signal-silent') === 'true'
} catch {
  /* Storage is optional. */
}

function showSettings() {
  best.value = String(high).padStart(6, '0')
  audio.classList.toggle('silent', silent)
  document.querySelector('#sound')!.textContent = silent ? 'Unmute sound' : 'Mute sound'
}
showSettings()

const notes: Record<Sound, number[]> = {
  switch: [425, 600],
  correct: [659, 988, 1319],
  wrong: [294, 220, 147],
  crash: [172, 130, 85, 59],
  express: [740, 880],
  clear: [523, 659, 784, 1046, 1319],
  start: [392, 523, 659, 784],
  repair: [523, 784],
  warning: [784, 523, 784],
  link: [494, 740],
}
game.sound = (cue) => {
  if (!context || silent) return
  const ac = context
  const duration = cue === 'switch' ? 0.034 : cue === 'express' ? 0.16 : 0.09
  notes[cue].forEach((frequency, i) => {
    const oscillator = ac.createOscillator()
    const gain = ac.createGain()
    oscillator.type = cue === 'crash' ? 'sawtooth' : 'square'
    oscillator.frequency.value = frequency
    const at = ac.currentTime + duration * i
    gain.gain.setValueAtTime(0.032, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration * 1.6)
    oscillator.connect(gain).connect(ac.destination)
    oscillator.start(at)
    oscillator.stop(at + duration * 1.6)
  })
}

function fullscreen() {
  // Embedded browsers may only support expanding to the current viewport.
  const expanded = document.body.classList.toggle('expanded')
  if (expanded) document.documentElement.requestFullscreen?.().catch(() => {})
  else if (document.fullscreenElement) void document.exitFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('expanded', !!document.fullscreenElement)
})

function cap(key: string) {
  return keycaps.find((el) => el.textContent?.toUpperCase() === (key === ' ' ? 'SPACE' : key))
}

function playKey(key: string) {
  if (!silent && window.AudioContext) {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  }
  if (key === 'M') game.sound('switch')
  else game.press(key)
}

restart.addEventListener('click', () => {
  canvas.focus({ preventScroll: true })
  playKey('R')
})

window.addEventListener('keydown', (event) => {
  if (!loaded || event.altKey || event.ctrlKey || event.metaKey) return
  const key = event.key === 'Escape' ? event.key : event.key.toUpperCase()
  if (event.target === restart && key === ' ') return
  if (![...keys, ' ', 'Escape', 'H', 'M', 'F', 'R'].includes(key)) return
  event.preventDefault()
  if (event.repeat) return
  if (event.target === restart) canvas.focus({ preventScroll: true })
  cap(key)?.classList.add('down')
  if (key === 'F' || (key === 'Escape' && document.body.classList.contains('expanded'))) {
    fullscreen()
    return
  }
  if (key === 'M') {
    silent = !silent
    showSettings()
    try {
      localStorage.setItem('last-signal-silent', String(silent))
    } catch {
      /* Session only. */
    }
  }
  playKey(key)
})
window.addEventListener('keyup', (e) => cap(e.key.toUpperCase())?.classList.remove('down'))
window.addEventListener('blur', () => {
  keycaps.forEach((k) => k.classList.remove('down'))
  if (game.active) game.paused = true
})

let previous = 0,
  animation = 0
function frame(ms: number) {
  const dt = Math.min(0.1, (ms - previous) / 1000)
  previous = ms
  game.update(dt)
  const locked = !game.canReplay
  if (restart.disabled !== locked) restart.disabled = locked
  const replay = game.replayUsed
    ? 'Replay used'
    : game.active && game.mode === 'run'
      ? 'Pause to replay'
      : 'Restart shift'
  if (replayLabel.textContent !== replay) replayLabel.textContent = replay
  if (!game.paused && !game.help) animation += dt
  if (game.points > high) {
    high = game.points
    showSettings()
    try {
      localStorage.setItem('last-signal-best', String(high))
    } catch {
      /* Session only. */
    }
  }
  const label = game.help
    ? 'Close help'
    : game.paused
      ? 'Resume'
      : game.mode === 'over'
        ? 'New run'
        : game.mode === 'break'
          ? 'Pause timer'
          : game.active
            ? 'Pause'
            : 'Start / Pause'
  if (label !== action.textContent) action.textContent = label
  draw(game, animation)
  requestAnimationFrame(frame)
}

loadArt()
  .then(() => {
    loaded = true
    status.hidden = true
    requestAnimationFrame(frame)
  })
  .catch(() => {
    status.textContent = 'Could not load the rail yard. Reload to try again.'
  })
