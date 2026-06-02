import { Color, Tube } from './types'

export interface LevelConfig {
  colorCount: number
  emptyCount: number
  paletteIndex: number
}

export const PALETTE_NAMES = ['Candy', 'Ocean', 'Neon', 'Sunset', 'Forest', 'Galaxy']

// 6 themed palettes × 8 visually distinct colors each
export const COLOR_PALETTES: Color[][] = [
  // 0 Candy — warm pastels
  ['#FF6B6B', '#4ECDC4', '#FFE66D', '#A8E6CF', '#FF8B94', '#B4A7D6', '#FFD3A5', '#7ECECA'],
  // 1 Ocean — cool blues and teals
  ['#0077B6', '#0096C7', '#00B4D8', '#48CAE4', '#1ABC9C', '#16A085', '#52B788', '#80ED99'],
  // 2 Neon — vibrant electric
  ['#FF006E', '#FB5607', '#FFBE0B', '#06D6A0', '#3A86FF', '#8338EC', '#FF4D6D', '#C77DFF'],
  // 3 Sunset — warm oranges, reds, pinks
  ['#FF4800', '#FF6D00', '#FF9E00', '#FFBD00', '#FF5D73', '#FF477E', '#EF476F', '#FCBF49'],
  // 4 Forest — greens and earth browns
  ['#2D6A4F', '#40916C', '#52B788', '#74C69D', '#6B4226', '#A0522D', '#CD853F', '#DEB887'],
  // 5 Galaxy — purples, violets, magentas
  ['#7B2FBE', '#9D4EDD', '#C77DFF', '#E0AAFF', '#5390D9', '#4361EE', '#4CC9F0', '#B5179E'],
]

// Background gradient colors [top, bottom] per palette zone
export const ZONE_BACKGROUNDS: Array<[string, string]> = [
  ['#1a1a2e', '#16213e'],  // Candy
  ['#071620', '#0c2a3e'],  // Ocean
  ['#0d0010', '#1a0030'],  // Neon
  ['#1a0800', '#2d1205'],  // Sunset
  ['#071207', '#0d200d'],  // Forest
  ['#050015', '#0f0028'],  // Galaxy
]

// 20 hand-tuned level configs — difficulty ramps via colorCount and emptyCount
const LEVEL_CONFIGS: LevelConfig[] = [
  { colorCount: 3, emptyCount: 3, paletteIndex: 0 }, //  1 — tutorial
  { colorCount: 3, emptyCount: 2, paletteIndex: 0 }, //  2
  { colorCount: 4, emptyCount: 2, paletteIndex: 0 }, //  3
  { colorCount: 4, emptyCount: 2, paletteIndex: 0 }, //  4
  { colorCount: 5, emptyCount: 2, paletteIndex: 1 }, //  5 — Ocean zone
  { colorCount: 5, emptyCount: 2, paletteIndex: 1 }, //  6
  { colorCount: 6, emptyCount: 2, paletteIndex: 1 }, //  7
  { colorCount: 6, emptyCount: 2, paletteIndex: 1 }, //  8
  { colorCount: 6, emptyCount: 1, paletteIndex: 2 }, //  9 — Neon zone + first 1-empty
  { colorCount: 7, emptyCount: 2, paletteIndex: 2 }, // 10
  { colorCount: 7, emptyCount: 2, paletteIndex: 2 }, // 11
  { colorCount: 7, emptyCount: 1, paletteIndex: 2 }, // 12
  { colorCount: 8, emptyCount: 2, paletteIndex: 3 }, // 13 — Sunset zone
  { colorCount: 8, emptyCount: 2, paletteIndex: 3 }, // 14
  { colorCount: 8, emptyCount: 1, paletteIndex: 3 }, // 15
  { colorCount: 6, emptyCount: 1, paletteIndex: 4 }, // 16 — Forest zone
  { colorCount: 7, emptyCount: 1, paletteIndex: 4 }, // 17
  { colorCount: 8, emptyCount: 1, paletteIndex: 4 }, // 18
  { colorCount: 7, emptyCount: 1, paletteIndex: 5 }, // 19 — Galaxy zone
  { colorCount: 8, emptyCount: 1, paletteIndex: 5 }, // 20
]

export function getLevelConfig(level: number): LevelConfig {
  if (level <= LEVEL_CONFIGS.length) return LEVEL_CONFIGS[level - 1]
  // Beyond level 20: expert difficulty, cycle palettes
  return {
    colorCount: 8,
    emptyCount: 1,
    paletteIndex: (level - 1) % COLOR_PALETTES.length,
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function countPreSolved(tubes: Tube[]): number {
  return tubes.filter(t =>
    t.segments.length === 4 && t.segments.every(c => c === t.segments[0])
  ).length
}

function maxConsecutive(segments: Color[]): number {
  if (segments.length === 0) return 0
  let max = 1, cur = 1
  for (let i = 1; i < segments.length; i++) {
    cur = segments[i] === segments[i - 1] ? cur + 1 : 1
    if (cur > max) max = cur
  }
  return max
}

function meetsMinDifficulty(tubes: Tube[], level: number): boolean {
  if (level <= 2) return true

  const filledTubes = tubes.filter(t => t.segments.length > 0)
  const preSolved = countPreSolved(filledTubes)

  // Hard levels require zero pre-solved tubes
  const maxPreSolved = level <= 4 ? 2 : level <= 8 ? 1 : 0
  if (preSolved > maxPreSolved) return false

  // Expert levels (9+): no tube should have 3+ consecutive same color
  if (level >= 9) {
    const hasLongRun = filledTubes.some(t => maxConsecutive(t.segments) >= 3)
    if (hasLongRun) return false
  }

  return true
}

export function generateLevel(level: number): Tube[] {
  const { colorCount, emptyCount, paletteIndex } = getLevelConfig(level)
  const colors = COLOR_PALETTES[paletteIndex].slice(0, colorCount)

  let tubes: Tube[] = []

  for (let attempt = 0; attempt < 40; attempt++) {
    const pool: Color[] = colors.flatMap(c => [c, c, c, c])
    shuffle(pool)

    tubes = []
    for (let i = 0; i < colorCount; i++) {
      tubes.push({ id: i, capacity: 4, segments: pool.splice(0, 4) })
    }
    for (let i = 0; i < emptyCount; i++) {
      tubes.push({ id: colorCount + i, capacity: 4, segments: [] })
    }

    if (meetsMinDifficulty(tubes, level)) break
  }

  return tubes
}

export function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4)
}
