import { useId } from "react";

export function Textarea({
  id,
  label,
  error,
  hint,
  rows = 3,
  className = "",
  textareaClassName = "",
  ...props
}) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;

  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={`w-full space-y-1.5 ${className}`.trim()}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-zinc-300"
        >
          {label}
        </label>
      )}

      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`w-full resize-y rounded-xl border bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition disabled:cursor-not-allowed disabled:opacity-55 ${
          error
            ? "border-rose-500/70 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            : "border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        } ${textareaClassName}`.trim()}
        {...props}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
