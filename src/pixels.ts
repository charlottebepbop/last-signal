const canvas = document.querySelector('canvas')!
export const ctx = canvas.getContext('2d', { alpha: false })!
export const ink = '#0b0c1e',
  white = '#fff3cf',
  gold = '#ffbc42',
  gray = '#b2aecb'

export function box(x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), w, h)
}

// Each column is a bit mask, with the least significant bit at the top.
const alphabet: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126],
  B: [127, 73, 73, 73, 54],
  C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 65, 62],
  E: [127, 73, 73, 73, 65],
  F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1],
  K: [127, 8, 20, 34, 65],
  L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127],
  N: [127, 4, 8, 16, 127],
  O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6],
  Q: [62, 65, 81, 33, 94],
  R: [127, 9, 25, 41, 70],
  S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1],
  U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31],
  W: [63, 64, 56, 64, 63],
  X: [99, 20, 8, 20, 99],
  Y: [7, 8, 112, 8, 7],
  Z: [97, 81, 73, 69, 67],
  0: [62, 81, 73, 69, 62],
  1: [0, 66, 127, 64, 0],
  2: [98, 81, 73, 73, 70],
  3: [34, 65, 73, 73, 54],
  4: [24, 20, 18, 127, 16],
  5: [39, 69, 69, 69, 57],
  6: [62, 73, 73, 73, 50],
  7: [1, 113, 9, 5, 3],
  8: [54, 73, 73, 73, 54],
  9: [38, 73, 73, 73, 62],
  '+': [8, 8, 62, 8, 8],
  '!': [0, 0, 95, 0, 0],
  ':': [0, 0, 36, 0, 0],
  '.': [0, 96, 96, 0, 0],
  '-': [8, 8, 8, 8, 8],
  '/': [96, 16, 8, 4, 3],
}

export function text(str: string, x: number, y: number, color = white, scale = 1) {
  for (const char of str) {
    alphabet[char]?.forEach((col, i) => {
      for (let j = 0; j < 7; j++) {
        if (col & (1 << j)) box(x + i * scale, y + j * scale, scale, scale, color)
      }
    })
    x += 6 * scale
  }
}

export function center(str: string, y: number, color = white, scale = 1, x = 120) {
  text(str, x - 3 * scale * str.length, y, color, scale)
}
