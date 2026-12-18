import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent } from "@/lib/monitoring/sentry-scrub";

/**
 * Reporta exceções operacionais ao Sentry (quando configurado) enviando apenas
 * metadados técnicos seguros (sem valores financeiros, nomes ou PII).
 */
export function captureSafeException(error, context = {}) {
  const safeTags = {};
  if (context.action) safeTags.action = String(context.action);
  if (context.area) safeTags.area = String(context.area);
  if (context.clubId) safeTags.clubId = String(context.clubId);

  const safeExtra = {};
  if (context.code) safeExtra.code = String(context.code);
  if (context.digest) safeExtra.digest = String(context.digest);

  const err =
    error instanceof Error
      ? error
      : new Error(typeof error === "string" ? error : "Erro operacional");

  Sentry.withScope((scope) => {
    Object.entries(safeTags).forEach(([k, v]) => scope.setTag(k, v));
    scope.setExtras(scrubSentryEvent({ extra: safeExtra }).extra ?? {});
    Sentry.captureException(err);
  });
}
