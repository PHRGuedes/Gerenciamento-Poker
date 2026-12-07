"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils/formatters";

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function PlayerSearchCombobox({
  players = [],
  value = "",
  onChange,
  label = "Jogador",
  required = false,
  disabled = false,
  placeholder = "Pesquisar por nick, nome ou ID Suprema...",
}) {
  const inputId = useId();
  const listId = useId();
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const indexedPlayers = useMemo(
    () =>
      players.map((p) => ({
        player: p,
        searchText: normalizeText(`${p.nick} ${p.nome} ${p.id_suprema}`),
        saldo: Number(p.saldo_atual ?? 0),
      })),
    [players]
  );

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === value) ?? null,
    [players, value]
  );

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim());
    if (!q) return indexedPlayers.slice(0, 30);
    return indexedPlayers
      .filter((item) => item.searchText.includes(q))
      .slice(0, 30);
  }, [indexedPlayers, query]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function selectPlayer(player) {
    onChange?.(player.id);
    setQuery("");
    setOpen(false);
    setHighlightedIndex(0);
  }

  function clearSelection() {
    onChange?.("");
    setQuery("");
    setOpen(true);
    setHighlightedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function handleKeyDown(event) {
    if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
      setOpen(true);
      return;
    }

    if (!open) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filtered.length === 0 ? 0 : Math.min(prev + 1, filtered.length - 1)
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (filtered[highlightedIndex]) {
        selectPlayer(filtered[highlightedIndex].player);
      }
    } else if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-zinc-300"
        >
          {label}
          {required && <span className="ml-0.5 text-rose-400">*</span>}
        </label>
      )}

      {selectedPlayer ? (
        <div className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-zinc-950 px-3.5 text-sm text-zinc-100">
          <div className="min-w-0 truncate">
            <span className="font-semibold text-zinc-100">
              {selectedPlayer.nick}
            </span>
            <span className="ml-1.5 text-xs text-zinc-400">
              ({selectedPlayer.nome}
              {selectedPlayer.id_suprema
                ? ` • ID ${selectedPlayer.id_suprema}`
                : ""}
              )
            </span>
          </div>

          <button
            type="button"
            onClick={clearSelection}
            disabled={disabled}
            aria-label="Trocar jogador selecionado"
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-100 disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trocar</span>
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            disabled={disabled}
            value={query}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 pr-3.5 pl-10 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-55"
          />
        </div>
      )}

      {open && !selectedPlayer && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-xl"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-3 text-center text-xs text-zinc-400">
              Nenhum jogador encontrado para &ldquo;{query}&rdquo;.
            </li>
          ) : (
            filtered.map(({ player, saldo }, index) => {
              const active = index === highlightedIndex;
              return (
                <li
                  key={player.id}
                  role="option"
                  aria-selected={value === player.id}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectPlayer(player);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
                    active
                      ? "bg-emerald-500/15 text-zinc-100"
                      : "text-zinc-300 hover:bg-zinc-800/80"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-100">
                      {player.nick}
                    </p>
                    <p className="truncate text-xs text-zinc-400">
                      {player.nome}
                      {player.id_suprema ? ` • ID ${player.id_suprema}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {saldo < 0 ? (
                      <span className="money rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                        Deve {formatCurrency(Math.abs(saldo))}
                      </span>
                    ) : saldo > 0 ? (
                      <span className="money rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        Créd. {formatCurrency(saldo)}
                      </span>
                    ) : (
                      <span className="text-[11px] text-zinc-500">Zerado</span>
                    )}
                    {value === player.id && (
                      <Check
                        className="h-4 w-4 text-emerald-400"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
