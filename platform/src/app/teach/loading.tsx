export default function Loading() {
  return (
    <div className="animate-pulse px-5 py-7 sm:px-8" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-64 rounded-lg bg-line" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-28 rounded-[18px] bg-white" />)}</div>
      <div className="mt-6 h-64 rounded-[18px] bg-white" />
    </div>
  )
}
