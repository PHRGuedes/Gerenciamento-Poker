import { useId } from "react";
import { ChevronDown } from "lucide-react";

export function Select({
  id,
  label,
  error,
  hint,
  options,
  placeholder,
  className = "",
  selectClassName = "",
  children,
  ...props
}) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;

  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={`w-full space-y-1.5 ${className}`.trim()}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-zinc-300"
        >
          {label}
        </label>
      )}

      <div className="relative">
        <select
          id={selectId}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`h-11 w-full appearance-none rounded-xl border bg-zinc-950 pl-3.5 pr-10 text-sm text-zinc-100 outline-none transition disabled:cursor-not-allowed disabled:opacity-55 ${
            error
              ? "border-rose-500/70 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
              : "border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          } ${selectClassName}`.trim()}
          {...props}
        >
          {placeholder && (
            <option value="" disabled={props.required}>
              {placeholder}
            </option>
          )}

          {Array.isArray(options)
            ? options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))
            : children}
        </select>

        <ChevronDown
          className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          aria-hidden="true"
        />
      </div>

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
