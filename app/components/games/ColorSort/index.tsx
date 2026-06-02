'use client'

import { useEffect, useRef, useState } from 'react'
import { ColorSortGame } from './ColorSortGame'
import type { GameCallbacks, GameState } from './types'

interface Props {
  onScore?: (score: number) => void
  onMilestone?: (event: 'level_complete' | 'bonus' | 'undo') => void
}

export default function ColorSort({ onScore, onMilestone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef   = useRef<ColorSortGame | null>(null)
  const [score, setScore] = useState(0)
  const [level, setLevel] = useState(1)
  const [moves, setMoves] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const savedState = ColorSortGame.loadState()

    const callbacks: GameCallbacks = {
      onScore: (s) => {
        setScore(s)
        onScore?.(s)
      },
      onMilestone: (e) => {
        onMilestone?.(e)
      },
      onStateChange: (state: GameState) => {
        setLevel(state.level)
        setMoves(state.moves)
      },
    }

    gameRef.current = new ColorSortGame(canvas, callbacks, savedState ?? undefined)

    return () => {
      gameRef.current?.destroy()
      gameRef.current = null
    }
  }, [])

  const handleUndo = () => gameRef.current?.undo()

  const handleRestart = () => {
    if (gameRef.current?.isWin) return
    ColorSortGame.clearState()
    gameRef.current?.restart()
    setMoves(0)
    setScore(0)
  }

  return (
    <div className="flex flex-col items-center gap-3 w-full h-full select-none">
      {/* HUD */}
      <div className="flex items-center justify-between w-full px-2 text-sm font-semibold text-slate-300">
        <span className="bg-slate-800 px-3 py-1 rounded-full">Lv {level}</span>
        <span className="bg-slate-800 px-3 py-1 rounded-full">Moves {moves}</span>
        <span className="bg-amber-500/20 text-amber-300 px-3 py-1 rounded-full">
          {score > 0 ? `Score ${score}` : 'Score —'}
        </span>
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full flex-1 rounded-2xl touch-none"
        style={{ display: 'block' }}
      />

      {/* Controls */}
      <div className="flex gap-3 w-full">
        <button
          onClick={handleUndo}
          className="flex-1 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 active:scale-95
                     text-white text-sm font-semibold transition-all"
        >
          ↩ Undo
        </button>
        <button
          onClick={handleRestart}
          className="flex-1 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 active:scale-95
                     text-white text-sm font-semibold transition-all"
        >
          ↺ Restart
        </button>
      </div>
    </div>
  )
}
