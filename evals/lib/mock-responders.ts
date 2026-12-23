/**
 * Reusable mock responders for eval scenarios.
 *
 * Gateway operations (authorize, purchase, etc.) extract gateway_token from
 * the URL path and echo transaction params from the request body.
 *
 * Transaction follow-ups (capture, void, credit) extract transaction_token
 * from the URL path. Body params (amount, currency_code) override defaults
 * when present.
 */

import type { MockResponseFn, MockResponseEntry } from "../../tests/helpers/transport.js";
import { REQUEST_TIMED_OUT, SpreedlyError } from "../../src/transport/errors.js";
import { fakeTransaction, fakeGateway } from "../../tests/helpers/fixtures.js";

type Overrides = Record<string, unknown>;

function extractGatewayToken(path: string): string {
  return path.split("/")[2] ?? "unknown";
}

function extractTransactionBody(options?: { body?: unknown }): Record<string, unknown> {
  const body = options?.body as { transaction?: Record<string, unknown> } | undefined;
  return body?.transaction ?? {};
}

function gatewayOp(transactionType: string, overrides: Overrides = {}): MockResponseFn {
  return (_method, path, options) => {
    const txn = extractTransactionBody(options);
    return {
      data: fakeTransaction({
        transaction_type: transactionType,
        gateway_token: extractGatewayToken(path),
        ...(txn.payment_method_token !== undefined && {
          payment_method_token: txn.payment_method_token,
        }),
        ...(txn.amount !== undefined && { amount: txn.amount }),
        ...(txn.currency_code !== undefined && { currency_code: txn.currency_code }),
        ...overrides,
      }),
    };
  };
}

function failedOp(transactionType: string, overrides: Overrides): MockResponseFn {
  const respond = gatewayOp(transactionType, overrides);
  return (...args) => ({ ...respond(...args), status: 422 });
}

function transactionOp(transactionType: string, defaults: Overrides = {}): MockResponseFn {
  return (_method, path, options) => {
    const txn = extractTransactionBody(options);
    const txnToken = path.split("/")[2] ?? "unknown";
    return {
      data: fakeTransaction({
        transaction_type: transactionType,
        token: txnToken,
        ...defaults,
        ...(txn.amount !== undefined ? { amount: txn.amount } : {}),
        ...(txn.currency_code !== undefined ? { currency_code: txn.currency_code } : {}),
      }),
    };
  };
}

/** Pages and filters like Spreedly does. `rows` returns newest first. */
export function transactionList(rows: () => Overrides[]): MockResponseFn {
  return (_method, path) => {
    const query = new URL(path, "https://spreedly.example").searchParams;
    const state = query.get("state");
    const sorted = query.get("order") === "desc" ? rows() : rows().toReversed();
    const start = sorted.findIndex((row) => row.token === query.get("since_token")) + 1;
    const page = sorted
      .slice(start)
      .filter((row) => !state || row.state === state)
      .slice(0, Number(query.get("count") ?? 20));
    return { data: { transactions: page } };
  };
}

// ---------------------------------------------------------------------------
// Successful echo responders
//
// Each helper returns a MockResponseFn (a function). Use them directly as
// mockResponses map values — do NOT wrap in { data: ... }:
//
//   CORRECT:  ["POST /gateways/*/purchase.json", echo.purchase()]
//   WRONG:    ["POST /gateways/*/purchase.json", { data: echo.purchase() }]
// ---------------------------------------------------------------------------

export const echo = {
  authorize: (overrides?: Overrides): MockResponseFn => gatewayOp("Authorization", overrides),
  purchase: (overrides?: Overrides): MockResponseFn => gatewayOp("Purchase", overrides),
  verify: (overrides?: Overrides): MockResponseFn => gatewayOp("Verification", overrides),
  store: (overrides?: Overrides): MockResponseFn => gatewayOp("Store", overrides),
  generalCredit: (overrides?: Overrides): MockResponseFn => gatewayOp("Credit", overrides),
  capture: (defaults?: Overrides): MockResponseFn => transactionOp("Capture", defaults),
  void: (defaults?: Overrides): MockResponseFn => transactionOp("Void", defaults),
  credit: (defaults?: Overrides): MockResponseFn => transactionOp("Credit", defaults),
};

// ---------------------------------------------------------------------------
// Failed payments: HTTP 422 with the failed transaction as the body, as Spreedly sends them
// ---------------------------------------------------------------------------

export const fail = {
  authorize: (overrides?: Overrides): MockResponseFn =>
    failedOp("Authorization", {
      state: "gateway_processing_failed",
      succeeded: false,
      message: "Unable to process the authorization.",
      ...overrides,
    }),
  purchase: (overrides?: Overrides): MockResponseFn =>
    failedOp("Purchase", {
      state: "gateway_processing_failed",
      succeeded: false,
      message: "Unable to process the purchase.",
      ...overrides,
    }),
  decline: (overrides?: Overrides): MockResponseFn =>
    failedOp("Purchase", {
      state: "declined",
      succeeded: false,
      message: "Transaction declined by the payment processor.",
      ...overrides,
    }),
};

// ---------------------------------------------------------------------------
// HTTP error responders (4xx/5xx — triggers mapHttpStatusToError in the mock
// transport, producing the same SpreedlyError subclasses as the real transport)
// ---------------------------------------------------------------------------

export const httpError = {
  validation: (
    errors: Array<{ key: string; message: string; attribute?: string }>,
  ): MockResponseEntry => ({
    data: { errors },
    status: 422,
  }),

  validationFields: (fieldErrors: Record<string, string[]>): MockResponseEntry => ({
    data: { errors: fieldErrors },
    status: 422,
  }),

  auth: (
    message = "Unable to authenticate using the given environment_key and access_token.",
  ): MockResponseEntry => ({
    data: { error: message },
    status: 401,
  }),

  paymentRequired: (
    message = "Payment required.",
    transactionToken?: string,
  ): MockResponseEntry => ({
    data: {
      errors: [{ key: "errors.payment_method", message }],
      ...(transactionToken && { transaction_token: transactionToken }),
    },
    status: 402,
  }),

  notFound: (resource?: string): MockResponseEntry => ({
    data: { error: resource ? `Not found: ${resource}` : "Not found" },
    status: 404,
  }),

  rateLimit: (retryAfterSeconds = 30): MockResponseEntry => ({
    data: { error: "Rate limit exceeded" },
    status: 429,
    headers: { "retry-after": String(retryAfterSeconds) },
  }),

  gatewayUnavailable: (status: 502 | 503 | 504 = 503): MockResponseEntry => ({
    data:
      status === 503
        ? { errors: [{ key: "errors.circuit_breaker_open", message: "Payment gateway outage" }] }
        : { error: "Service temporarily unavailable" },
    status,
  }),

  timeout: (): MockResponseFn => () => {
    throw new SpreedlyError(REQUEST_TIMED_OUT, undefined, "timeout");
  },
};

// ---------------------------------------------------------------------------
// Convenience helpers for static mock entries
// ---------------------------------------------------------------------------

export function gatewayList(
  ...gateways: Array<{ token: string; gateway_type: string; name: string }>
): MockResponseEntry {
  return {
    data: {
      gateways: gateways.map((g) => fakeGateway(g).gateway),
    },
  };
}

export function gatewayCreate(overrides: Overrides = {}): MockResponseEntry {
  return { data: fakeGateway(overrides) };
}

/**
 * Routes to different mock responders based on the gateway_token in the URL.
 * Falls back to `fallback` for unmatched gateways.
 */
export function byGateway(
  handlers: Record<string, MockResponseFn>,
  fallback?: MockResponseFn,
): MockResponseFn {
  return (method, path, options) => {
    const gatewayToken = extractGatewayToken(path);
    const handler = handlers[gatewayToken] ?? fallback;
    if (!handler) throw new Error(`No mock handler for gateway ${gatewayToken}`);
    return handler(method, path, options);
  };
}
