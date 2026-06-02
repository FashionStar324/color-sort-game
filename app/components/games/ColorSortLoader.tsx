'use client'

import dynamic from 'next/dynamic'

const ColorSort = dynamic(
  () => import('./ColorSort'),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center w-full h-full text-slate-400 text-sm">
        Loading game…
      </div>
    ),
  }
)

export default function ColorSortLoader() {
  return (
    <ColorSort
      onScore={(score) => {
        console.log('[leaderboard] score:', score)
      }}
      onMilestone={(event) => {
        console.log('[rewards] milestone:', event)
      }}
    />
  )
}
