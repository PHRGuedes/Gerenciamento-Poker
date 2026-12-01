import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:bg-emerald-600 focus-visible:ring-emerald-500 shadow-sm shadow-emerald-500/10",
  secondary:
    "border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 hover:border-zinc-600 active:bg-zinc-800 focus-visible:ring-zinc-500",
  danger:
    "bg-rose-500 text-zinc-950 hover:bg-rose-400 active:bg-rose-600 focus-visible:ring-rose-500 shadow-sm shadow-rose-500/10",
  ghost:
    "bg-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100 active:bg-zinc-800 focus-visible:ring-zinc-500",
};

const SIZE_CLASSES = {
  sm: "h-9 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-5 text-base gap-2 rounded-xl",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] ?? SIZE_CLASSES.md;
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex cursor-pointer items-center justify-center font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:opacity-55 ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {loading && (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}
