const VARIANT_CLASSES = {
  success:
    "bg-emerald-500/10 text-emerald-400 ring-1 ring-inset ring-emerald-500/30",
  warning:
    "bg-amber-400/10 text-amber-400 ring-1 ring-inset ring-amber-400/30",
  danger: "bg-rose-500/10 text-rose-400 ring-1 ring-inset ring-rose-500/30",
  neutral: "bg-zinc-800 text-zinc-300 ring-1 ring-inset ring-zinc-700",
};

export function Badge({
  variant = "neutral",
  className = "",
  children,
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${variantClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
