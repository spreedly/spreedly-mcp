export const OUTCOME_UNKNOWN =
  'The request may have gone through. If it moves money, look for it before a retry or fallback. After a complete or confirm, show that transaction. Otherwise, list the transactions of its payment method, or all transactions, newest first (order "desc"), and page back with since_token until they are older than startedAt in _metadata. Retry or use a fallback only if you find that it failed, and not with the message "Unable to communicate with the payment system." An empty list, or one without it, does not mean it failed, because it can still go through. In that case, or if it shows that message or any other state, report this and stop.';

export const REQUEST_TIMED_OUT = `Request timed out. ${OUTCOME_UNKNOWN}`;

export class SpreedlyError extends Error {
  readonly statusCode?: number | undefined;
  readonly errorType?: "timeout" | "network" | "internal" | undefined;
  transactionToken?: string | undefined;
  errorCode?: string | undefined;
  requestId?: string | undefined;
  responseBody?: unknown;

  constructor(
    message: string,
    statusCode?: number,
    errorType?: "timeout" | "network" | "internal",
  ) {
    super(message);
    this.name = "SpreedlyError";
    this.statusCode = statusCode;
    this.errorType = errorType;
  }
}

export class SpreedlyAuthError extends SpreedlyError {
  constructor(
    message = "Authentication failed. Verify your SPREEDLY_ENVIRONMENT_KEY and SPREEDLY_ACCESS_SECRET are correct. Report this and stop.",
  ) {
    super(message, 401);
    this.name = "SpreedlyAuthError";
  }
}

export class SpreedlyForbiddenError extends SpreedlyError {
  constructor(
    message = "Access denied. Your credentials do not have permission for this operation.",
  ) {
    super(message, 403);
    this.name = "SpreedlyForbiddenError";
  }
}

export class SpreedlyNotFoundError extends SpreedlyError {
  constructor(message = "The requested resource was not found.") {
    super(message, 404);
    this.name = "SpreedlyNotFoundError";
  }
}

export class SpreedlyValidationError extends SpreedlyError {
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    fieldErrors: Record<string, string[]> = {},
    transactionToken?: string,
  ) {
    super(message, 422);
    this.name = "SpreedlyValidationError";
    this.fieldErrors = fieldErrors;
    this.transactionToken = transactionToken;
  }
}

export class SpreedlyRateLimitError extends SpreedlyError {
  readonly retryAfterMs?: number | undefined;

  constructor(retryAfterMs?: number) {
    const msg = retryAfterMs
      ? `Rate limit exceeded. Report this and stop. Calls will fail for the next ${Math.ceil(retryAfterMs / 1000)} seconds.`
      : "Rate limit exceeded. Report this and stop. Calls will fail until the limit resets.";
    super(msg, 429);
    this.name = "SpreedlyRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

/** A 5xx leaves the outcome unknown, unless Spreedly says the gateway is down and never got the request. */
export class SpreedlyGatewayError extends SpreedlyError {
  constructor(statusCode: number, gatewayOutage = false) {
    super(
      gatewayOutage
        ? "The payment gateway is down, and the request was not sent to it. If the operator gave a fallback, use it now. Otherwise report this and do not retry."
        : `Spreedly API error (HTTP ${statusCode}). ${OUTCOME_UNKNOWN}`,
      statusCode,
    );
    this.name = "SpreedlyGatewayError";
  }
}

export class SpreedlyPaymentError extends SpreedlyError {
  constructor(message: string, transactionToken?: string) {
    super(message, 402);
    this.name = "SpreedlyPaymentError";
    this.transactionToken = transactionToken;
  }
}

export function mapHttpStatusToError(
  status: number,
  body: unknown,
  requestId?: string,
  headers?: Record<string, string>,
): SpreedlyError {
  const message = extractErrorMessage(body);

  const transaction = extractTransaction(body);
  const errorCode = extractErrorCode(transaction);
  const resultUnknown = isResultUnknown(transaction, errorCode);

  let error: SpreedlyError;
  switch (resultUnknown ? 408 : status) {
    case 401:
      error = new SpreedlyAuthError();
      break;
    case 402:
      error = new SpreedlyPaymentError(
        message || "Payment required.",
        extractTransactionToken(body),
      );
      break;
    case 403:
      error = new SpreedlyForbiddenError();
      break;
    case 404:
      error = new SpreedlyNotFoundError(message);
      break;
    case 408:
      error = new SpreedlyError(
        "The gateway did not answer, so the request may have gone through, and the transaction list cannot tell you. Report this and stop. Do not retry or use a fallback until the operator has checked the result with the gateway.",
        status,
      );
      error.transactionToken = extractTransactionToken(body);
      break;
    case 422:
      error = new SpreedlyValidationError(
        message || "Validation failed.",
        extractFieldErrors(body),
        extractTransactionToken(body),
      );
      break;
    case 429:
      error = new SpreedlyRateLimitError(parseRetryAfter(headers));
      break;
    default:
      error =
        status >= 500
          ? new SpreedlyGatewayError(status, isGatewayOutage(body))
          : new SpreedlyError(message || `Unexpected API response (HTTP ${status}).`, status);
      break;
  }
  error.errorCode = errorCode;
  error.requestId = requestId;
  error.responseBody = body;
  return error;
}

/**
 * After a connection error, the gateway may have taken the payment: https://developer.spreedly.com/reference/response-codes
 * Recover always retries this one code: https://developer.spreedly.com/docs/gateway-error-code-mapping
 */
function isResultUnknown(transaction?: Record<string, unknown>, errorCode?: string): boolean {
  if (transaction?.state === "gateway_processing_result_unknown") return true;
  return (
    transaction?.message === "Unable to communicate with the payment system." &&
    errorCode !== "retryable_communication_exception"
  );
}

/** https://developer.spreedly.com/reference/response-codes */
function isGatewayOutage(body: unknown): boolean {
  const errors = (body as { errors?: unknown } | null | undefined)?.errors;
  return (
    Array.isArray(errors) &&
    errors.some((e: { key?: unknown } | null) => e?.key === "errors.circuit_breaker_open")
  );
}

function extractErrorMessage(body: unknown): string | undefined {
  if (body && typeof body === "object") {
    const obj = body as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
    if (typeof obj.error === "string") return obj.error;
    if (Array.isArray(obj.errors)) {
      const messages = obj.errors
        .map((e: unknown) => {
          if (typeof e === "string") return e;
          if (
            e &&
            typeof e === "object" &&
            typeof (e as Record<string, unknown>).message === "string"
          ) {
            return (e as Record<string, unknown>).message as string;
          }
          return undefined;
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join("; ");
    }
    const transaction = extractTransaction(body);
    if (typeof transaction?.message === "string") return transaction.message;
  }
  return undefined;
}

function extractFieldErrors(body: unknown): Record<string, string[]> {
  if (!body || typeof body !== "object") return {};
  const obj = body as Record<string, unknown>;

  if (obj.errors && typeof obj.errors === "object" && !Array.isArray(obj.errors)) {
    const result: Record<string, string[]> = {};
    for (const [key, val] of Object.entries(obj.errors as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        result[key] = val.filter((v): v is string => typeof v === "string");
      }
    }
    return result;
  }

  if (Array.isArray(obj.errors)) {
    const result: Record<string, string[]> = {};
    for (const entry of obj.errors) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const msg = typeof e.message === "string" ? e.message : undefined;
      if (!msg) continue;
      const field = deriveFieldName(e);
      (result[field] ??= []).push(msg);
    }
    return result;
  }

  return {};
}

function deriveFieldName(entry: Record<string, unknown>): string {
  if (typeof entry.attribute === "string" && entry.attribute.length > 0) {
    return entry.attribute;
  }
  if (typeof entry.key === "string") {
    const parts = entry.key.split(".");
    if (parts.length > 1) return parts.slice(1).join(".");
  }
  return "_base";
}

function extractTransactionToken(body: unknown): string | undefined {
  if (body && typeof body === "object") {
    const obj = body as Record<string, unknown>;
    if (typeof obj.transaction_token === "string") return obj.transaction_token;
  }
  const token = extractTransaction(body)?.token;
  return typeof token === "string" ? token : undefined;
}

function extractErrorCode(transaction?: Record<string, unknown>): string | undefined {
  const response = transaction?.response as { error_code?: unknown } | null | undefined;
  return typeof response?.error_code === "string" ? response.error_code : undefined;
}

/** A failed payment comes back as a 422 with the whole transaction as its body. */
function extractTransaction(body: unknown): Record<string, unknown> | undefined {
  const transaction = (body as { transaction?: unknown } | null | undefined)?.transaction;
  return transaction && typeof transaction === "object"
    ? (transaction as Record<string, unknown>)
    : undefined;
}

function parseRetryAfter(headers?: Record<string, string>): number | undefined {
  const raw = headers?.["retry-after"];
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
}
