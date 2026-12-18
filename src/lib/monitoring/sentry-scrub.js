const SENSITIVE_KEYS = new Set([
  "valor",
  "valor_pago",
  "valor_pago_inicial",
  "valor_pago_ou_abatido",
  "valor_abatido_fiado",
  "valor_saque_pix",
  "valor_recebido_pix",
  "saldo",
  "saldo_atual",
  "saldo_banco_informado",
  "caixa_calculado",
  "diferenca",
  "chave_pix",
  "telefone",
  "cpf",
  "email",
  "nome",
  "nome_socio",
  "nick",
  "password",
  "confirmPassword",
  "token",
  "authorization",
  "cookie",
  "observacoes",
]);

function scrubObject(input, depth = 0) {
  if (depth > 4 || input === null || input === undefined) {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => scrubObject(item, depth + 1));
  }

  if (typeof input !== "object") {
    return input;
  }

  const output = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      output[key] = "[Filtered]";
    } else {
      output[key] = scrubObject(value, depth + 1);
    }
  }
  return output;
}

/**
 * Remove dados pessoais (PII) e valores financeiros antes do envio ao Sentry.
 */
export function scrubSentryEvent(event) {
  if (!event || typeof event !== "object") return event;

  const cleaned = { ...event };

  if (cleaned.user) {
    cleaned.user = cleaned.user.id ? { id: String(cleaned.user.id) } : undefined;
  }

  if (cleaned.request) {
    const nextRequest = { ...cleaned.request };
    delete nextRequest.data;
    delete nextRequest.cookies;
    if (nextRequest.headers) {
      nextRequest.headers = scrubObject(nextRequest.headers);
    }
    cleaned.request = nextRequest;
  }

  if (cleaned.extra) {
    cleaned.extra = scrubObject(cleaned.extra);
  }

  if (cleaned.contexts) {
    cleaned.contexts = scrubObject(cleaned.contexts);
  }

  return cleaned;
}
