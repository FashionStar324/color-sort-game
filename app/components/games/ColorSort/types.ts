export type Color = string

export interface Tube {
  id: number
  capacity: number
  segments: Color[]
}

export interface GameState {
  tubes: Tube[]
  moves: number
  level: number
  isComplete: boolean
}

export interface GameCallbacks {
  onScore: (score: number) => void
  onMilestone: (event: 'level_complete' | 'bonus' | 'undo') => void
  onStateChange: (state: GameState) => void
}
