export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="space-y-6"
    >
      <span className="sr-only">Carregando conteúdo...</span>

      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-zinc-900" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-zinc-900" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900"
          />
        ))}
      </div>

      <div className="h-40 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900" />
        <div className="h-64 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900" />
      </div>
    </div>
  );
}
