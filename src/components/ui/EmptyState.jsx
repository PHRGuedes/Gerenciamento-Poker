import { isValidElement } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/60 px-6 py-12 text-center ${className}`.trim()}
    >
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800/80 text-emerald-500 ring-1 ring-zinc-700/80">
          {isValidElement(Icon) ? (
            Icon
          ) : (
            <Icon className="h-6 w-6" aria-hidden="true" />
          )}
        </div>
      )}

      <h3 className="text-base font-semibold text-zinc-100">{title}</h3>

      {description && (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-400">
          {description}
        </p>
      )}

      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
