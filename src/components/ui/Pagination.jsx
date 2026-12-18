"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function Pagination({
  currentPage,
  totalPages,
  totalCount,
  pageSize,
  itemLabel = "registros",
  isPending = false,
  onPageChange,
}) {
  if (totalCount <= 0 || totalPages <= 1) {
    return null;
  }

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalCount, currentPage * pageSize);

  return (
    <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 sm:flex-row">
      <p className="text-xs text-zinc-400">
        Mostrando{" "}
        <span className="font-semibold text-zinc-200">
          {startItem}–{endItem}
        </span>{" "}
        de <span className="font-semibold text-zinc-200">{totalCount}</span>{" "}
        {itemLabel}
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={isPending || currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Página anterior"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Anterior</span>
        </Button>

        <span className="px-2 text-xs font-medium text-zinc-300">
          Página <strong className="text-zinc-100">{currentPage}</strong> de{" "}
          <strong className="text-zinc-100">{totalPages}</strong>
        </span>

        <Button
          variant="secondary"
          size="sm"
          disabled={isPending || currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Próxima página"
        >
          <span>Próxima</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
