import ColorSortLoader from './components/games/ColorSortLoader'

export default function Home() {
  return (
    <main className="min-h-screen bg-[#1a1a2e] flex flex-col items-center justify-center p-4">
      <div className="mb-4 text-center">
        <h1 className="text-2xl font-bold text-white tracking-tight">Color Sort</h1>
        <p className="text-slate-400 text-xs mt-1">
          Sort the colors — tap a tube, then tap where to pour
        </p>
      </div>

      <div
        className="w-full rounded-3xl overflow-hidden"
        style={{ maxWidth: 420, height: 620 }}
      >
        <ColorSortLoader />
      </div>
    </main>
  )
}
