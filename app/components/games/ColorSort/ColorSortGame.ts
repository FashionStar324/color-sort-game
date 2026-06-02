import { Tube, Color, GameState, GameCallbacks } from './types'
import { generateLevel, getLevelConfig, easeOutQuart, ZONE_BACKGROUNDS, PALETTE_NAMES } from './utils'

interface PourAnimation {
  fromTube: number
  toTube: number
  color: Color
  segmentCount: number
  progress: number
  duration: number
}

interface ShakeState {
  tubeIdx: number
  startTime: number
  duration: number
}

export class ColorSortGame {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private tubes: Tube[] = []
  private selected: number | null = null
  private animation: PourAnimation | null = null
  private shake: ShakeState | null = null
  private history: Tube[][] = []
  private moves = 0
  private level = 1
  private paletteIndex = 0
  private newZoneName: string | null = null  // set when next level enters a new zone
  private callbacks: GameCallbacks
  private rafId = 0
  private lastTime = 0
  private locked = false
  private winState = false
  private dpr = 1

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks, savedState?: GameState) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.callbacks = callbacks
    this.dpr = window.devicePixelRatio || 1

    if (savedState) {
      this.tubes = savedState.tubes
      this.moves = savedState.moves
      this.level = savedState.level
    } else {
      this.tubes = generateLevel(this.level)
    }

    this.paletteIndex = getLevelConfig(this.level).paletteIndex

    this.bindInput()
    this.resize()
    window.addEventListener('resize', this.resize)
    this.lastTime = performance.now()
    this.rafId = requestAnimationFrame(this.loop)
  }

  // ── Input ──────────────────────────────────────────────────────────────

  private bindInput() {
    const getPos = (e: MouseEvent | TouchEvent): { x: number; y: number } => {
      const rect = this.canvas.getBoundingClientRect()
      const scaleX = this.canvas.width / this.dpr / rect.width
      const scaleY = this.canvas.height / this.dpr / rect.height
      if ('touches' in e) {
        return {
          x: (e.touches[0].clientX - rect.left) * scaleX,
          y: (e.touches[0].clientY - rect.top) * scaleY,
        }
      }
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      }
    }

    const handler = (e: MouseEvent | TouchEvent) => {
      if (this.locked) return
      e.preventDefault()
      const { x, y } = getPos(e)
      this.handleTap(x, y)
    }

    this.canvas.addEventListener('mousedown', handler)
    this.canvas.addEventListener('touchstart', handler, { passive: false })
  }

  private handleTap(x: number, y: number) {
    const idx = this.getTubeAt(x, y)
    if (idx === null) { this.selected = null; return }
    if (this.selected === null) {
      if (this.tubes[idx].segments.length > 0) this.selected = idx
      return
    }
    if (this.selected === idx) { this.selected = null; return }
    this.tryPour(this.selected, idx)
  }

  // ── Pour Logic ─────────────────────────────────────────────────────────

  private tryPour(from: number, to: number) {
    const src = this.tubes[from]
    const dst = this.tubes[to]

    if (src.segments.length === 0) { this.selected = null; return }
    if (dst.segments.length >= dst.capacity) { this.triggerShake(to); this.selected = null; return }

    const topColor = src.segments[src.segments.length - 1]
    if (dst.segments.length > 0 && dst.segments[dst.segments.length - 1] !== topColor) {
      this.triggerShake(to); this.selected = null; return
    }

    let count = 0
    for (let i = src.segments.length - 1; i >= 0; i--) {
      if (src.segments[i] === topColor) count++
      else break
    }
    count = Math.min(count, dst.capacity - dst.segments.length)

    this.history.push(this.tubes.map(t => ({ ...t, segments: [...t.segments] })))
    this.locked = true
    this.selected = null
    this.animation = {
      fromTube: from,
      toTube: to,
      color: topColor,
      segmentCount: count,
      progress: 0,
      duration: 180 + count * 60,
    }
  }

  private completePour() {
    if (!this.animation) return
    const { fromTube, toTube, color, segmentCount } = this.animation

    for (let i = 0; i < segmentCount; i++) {
      this.tubes[fromTube].segments.pop()
      this.tubes[toTube].segments.push(color)
    }

    this.moves++
    this.animation = null
    this.locked = false

    this.callbacks.onStateChange(this.getState())
    this.saveState()
    this.checkWin()
  }

  undo() {
    if (this.history.length === 0 || this.locked || this.winState) return
    this.tubes = this.history.pop()!
    this.moves++
    this.selected = null
    this.callbacks.onMilestone('undo')
    this.callbacks.onStateChange(this.getState())
    this.saveState()
  }

  nextLevel() {
    if (!this.winState) return
    this.winState = false
    this.newZoneName = null
    this.level++
    this.paletteIndex = getLevelConfig(this.level).paletteIndex
    this.tubes = generateLevel(this.level)
    this.history = []
    this.moves = 0
    this.callbacks.onStateChange(this.getState())
    this.saveState()
  }

  restart() {
    if (this.winState) return
    this.winState = false
    this.newZoneName = null
    this.tubes = generateLevel(this.level)
    this.history = []
    this.moves = 0
    this.selected = null
    this.animation = null
    this.locked = false
    this.callbacks.onStateChange(this.getState())
    this.saveState()
  }

  // ── Win Check ──────────────────────────────────────────────────────────

  private checkWin() {
    const won = this.tubes.every(t =>
      t.segments.length === 0 ||
      (t.segments.length === t.capacity && t.segments.every(c => c === t.segments[0]))
    )
    if (!won) return

    const score = Math.max(1000 - this.moves * 10, 100)
    this.callbacks.onScore(score)
    this.callbacks.onMilestone('level_complete')

    // Check if next level enters a new zone
    const nextPalette = getLevelConfig(this.level + 1).paletteIndex
    if (nextPalette !== this.paletteIndex) {
      this.newZoneName = PALETTE_NAMES[nextPalette]
    }

    this.winState = true
  }

  // ── Shake ──────────────────────────────────────────────────────────────

  private triggerShake(tubeIdx: number) {
    this.shake = { tubeIdx, startTime: performance.now(), duration: 400 }
  }

  // ── Render ─────────────────────────────────────────────────────────────

  private loop = (time: number) => {
    const dt = time - this.lastTime
    this.lastTime = time

    if (this.animation) {
      this.animation.progress += dt / this.animation.duration
      if (this.animation.progress >= 1) {
        this.animation.progress = 1
        this.completePour()
      }
    }

    this.draw(time)
    this.rafId = requestAnimationFrame(this.loop)
  }

  private draw(time: number) {
    const { canvas, ctx } = this
    const W = canvas.width / this.dpr
    const H = canvas.height / this.dpr

    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.scale(this.dpr, this.dpr)

    // Zone-themed background
    const [bgTop, bgBot] = ZONE_BACKGROUNDS[this.paletteIndex] ?? ZONE_BACKGROUNDS[0]
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, bgTop)
    bg.addColorStop(1, bgBot)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    this.tubes.forEach((tube, i) => this.drawTube(tube, i, time))

    if (this.winState) this.drawWinOverlay(W, H)

    ctx.restore()
  }

  private drawTube(tube: Tube, index: number, time: number) {
    const { ctx } = this
    const { x, y, w, h } = this.tubeRect(index)
    const segH = (h - 8) / tube.capacity

    let offsetX = 0
    if (this.shake && this.shake.tubeIdx === index) {
      const elapsed = time - this.shake.startTime
      if (elapsed < this.shake.duration) {
        const t = elapsed / this.shake.duration
        offsetX = Math.sin(t * Math.PI * 6) * 6 * (1 - t)
      } else {
        this.shake = null
      }
    }

    ctx.save()
    ctx.translate(offsetX, 0)

    const isSelected = this.selected === index
    const isComplete = tube.segments.length === tube.capacity &&
      tube.segments.every(c => c === tube.segments[0])

    // tube shadow
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4

    ctx.strokeStyle = isComplete ? '#4ade80' : isSelected ? '#ffffff' : 'rgba(255,255,255,0.2)'
    ctx.lineWidth = isSelected ? 3 : 2
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, [4, 4, 12, 12])
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.stroke()

    if (isComplete) {
      ctx.shadowColor = '#4ade80'
      ctx.shadowBlur = 16
      ctx.strokeStyle = '#4ade80'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, [4, 4, 12, 12])
      ctx.stroke()
      ctx.shadowBlur = 0
    }

    ctx.beginPath()
    ctx.roundRect(x + 2, y + 2, w - 4, h - 2, [2, 2, 10, 10])
    ctx.clip()

    tube.segments.forEach((color, si) => {
      const segY = y + h - (si + 1) * segH
      this.drawSegment(ctx, x + 2, segY, w - 4, segH, color, si === 0)
    })

    if (this.animation?.toTube === index) {
      const progress = easeOutQuart(this.animation.progress)
      const dstSi = tube.segments.length
      const segY = y + h - (dstSi + 1) * segH
      ctx.globalAlpha = progress
      this.drawSegment(ctx, x + 2, segY, w - 4, segH, this.animation.color, dstSi === 0)
      ctx.globalAlpha = 1
    }

    if (this.animation?.fromTube === index) {
      const progress = easeOutQuart(this.animation.progress)
      const srcSi = tube.segments.length - 1
      if (srcSi >= 0) {
        const segY = y + h - (srcSi + 1) * segH
        ctx.globalAlpha = 1 - progress
        this.drawSegment(ctx, x + 2, segY, w - 4, segH, this.animation.color, srcSi === 0)
        ctx.globalAlpha = 1
      }
    }

    ctx.restore()
  }

  private drawSegment(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number,
    color: Color, isBottom: boolean
  ) {
    const radius = isBottom ? [0, 0, 10, 10] : [0, 0, 0, 0]
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h + 1, radius)
    ctx.fill()

    const shine = ctx.createLinearGradient(x, y, x + w, y)
    shine.addColorStop(0, 'rgba(255,255,255,0.25)')
    shine.addColorStop(0.5, 'rgba(255,255,255,0)')
    ctx.fillStyle = shine
    ctx.beginPath()
    ctx.roundRect(x, y, w * 0.4, h + 1, radius)
    ctx.fill()
  }

  private getWinCardDims(W: number, H: number) {
    const cw = Math.min(W - 48, 320)
    const ch = this.newZoneName ? 240 : 200
    const cx = (W - cw) / 2
    const cy = (H - ch) / 2
    return { cw, ch, cx, cy }
  }

  private drawWinOverlay(W: number, H: number) {
    const { ctx } = this
    const { cw, ch, cx, cy } = this.getWinCardDims(W, H)
    const score = Math.max(1000 - this.moves * 10, 100)

    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = '#1e293b'
    ctx.beginPath()
    ctx.roundRect(cx, cy, cw, ch, 16)
    ctx.fill()

    ctx.strokeStyle = '#4ade80'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(cx, cy, cw, ch, 16)
    ctx.stroke()

    // Title
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText(`Level ${this.level} Complete!`, W / 2, cy + 46)

    // Stats
    ctx.fillStyle = '#94a3b8'
    ctx.font = '15px system-ui'
    ctx.fillText(`Moves: ${this.moves}`, W / 2, cy + 76)

    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 19px system-ui'
    ctx.fillText(`Score: ${score}`, W / 2, cy + 104)

    // Zone unlock banner
    if (this.newZoneName) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.roundRect(cx + 12, cy + 118, cw - 24, 34, 8)
      ctx.fill()

      ctx.fillStyle = '#c77dff'
      ctx.font = 'bold 14px system-ui'
      ctx.fillText(`★  New Zone Unlocked: ${this.newZoneName}  ★`, W / 2, cy + 140)
    }

    // Next Level button
    const btnY = cy + ch - 52
    ctx.fillStyle = '#4ade80'
    ctx.beginPath()
    ctx.roundRect(cx + cw / 2 - 80, btnY, 160, 40, 8)
    ctx.fill()
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 15px system-ui'
    ctx.fillText(`Level ${this.level + 1} →`, W / 2, btnY + 26)
  }

  // ── Layout ─────────────────────────────────────────────────────────────

  private tubeRect(index: number) {
    const W = this.canvas.width / this.dpr
    const H = this.canvas.height / this.dpr
    const count = this.tubes.length
    const cols = Math.ceil(count / 2)
    const row = index < cols ? 0 : 1
    const col = index < cols ? index : index - cols

    const tubeW = Math.min(48, (W - 32) / cols - 12)
    const tubeH = Math.min(180, (H - 80) / 2 - 16)
    const gap = Math.min(14, (W - 32 - cols * tubeW) / (cols - 1 || 1))

    const totalW = cols * tubeW + (cols - 1) * gap
    const startX = (W - totalW) / 2
    const startY = (H - (2 * tubeH + 24)) / 2 + 16

    return {
      x: startX + col * (tubeW + gap),
      y: startY + row * (tubeH + 24),
      w: tubeW,
      h: tubeH,
    }
  }

  private getTubeAt(px: number, py: number): number | null {
    if (this.winState) {
      const W = this.canvas.width / this.dpr
      const H = this.canvas.height / this.dpr
      const { cw, ch, cx, cy } = this.getWinCardDims(W, H)
      const bx = cx + cw / 2 - 80
      const by = cy + ch - 52
      if (px >= bx && px <= bx + 160 && py >= by && py <= by + 40) {
        this.nextLevel()
      }
      return null
    }

    for (let i = 0; i < this.tubes.length; i++) {
      const { x, y, w, h } = this.tubeRect(i)
      const pad = 10
      if (px >= x - pad && px <= x + w + pad && py >= y - pad && py <= y + h + pad) return i
    }
    return null
  }

  resize = () => {
    this.dpr = window.devicePixelRatio || 1
    this.canvas.width = this.canvas.offsetWidth * this.dpr
    this.canvas.height = this.canvas.offsetHeight * this.dpr
  }

  // ── Save / Load ────────────────────────────────────────────────────────

  private saveState() {
    try {
      localStorage.setItem('colorsort_save', JSON.stringify(this.getState()))
    } catch { /* storage unavailable */ }
  }

  static loadState(): GameState | null {
    try {
      const raw = localStorage.getItem('colorsort_save')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  static clearState() {
    try { localStorage.removeItem('colorsort_save') } catch { /* ignore */ }
  }

  private getState(): GameState {
    return {
      tubes: this.tubes.map(t => ({ ...t, segments: [...t.segments] })),
      moves: this.moves,
      level: this.level,
      isComplete: this.winState,
    }
  }

  get isWin(): boolean { return this.winState }

  // ── Teardown ───────────────────────────────────────────────────────────

  destroy() {
    cancelAnimationFrame(this.rafId)
    window.removeEventListener('resize', this.resize)
  }
}
