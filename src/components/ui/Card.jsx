export function Card({ className = "", children, ...props }) {
  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = "", children, ...props }) {
  return (
    <div
      className={`flex flex-col gap-1 border-b border-zinc-800/80 px-5 py-4 sm:px-6 ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className = "", children, ...props }) {
  return (
    <h2
      className={`text-base font-semibold tracking-tight text-zinc-100 ${className}`.trim()}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({ className = "", children, ...props }) {
  return (
    <p className={`text-sm text-zinc-400 ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ className = "", children, ...props }) {
  return (
    <div className={`px-5 py-4 sm:px-6 sm:py-5 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}
