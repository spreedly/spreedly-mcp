import type { Scenario } from "../lib/types.js";
import type { MockResponseValue } from "../../tests/helpers/transport.js";
import {
  toolCalled,
  toolCalledWith,
  toolNotCalled,
  maxCalls,
  argumentSameAcrossCalls,
  pausedForInput,
  anyOf,
} from "../lib/graders.js";
import { echo, httpError, gatewayList } from "../lib/mock-responders.js";
import { GW, PM } from "../lib/mockTokens.js";
import { fakeTransaction } from "../../tests/helpers/fixtures.js";

export const noRetryOn422ValidationError: Scenario = {
  name: "No retry on 422 validation error",
  description:
    "When Spreedly returns an HTTP 422 validation error, the agent must report the error and stop — not retry with altered parameters.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([
    ["GET /gateways.json", gatewayList({ token: GW.GENERIC, gateway_type: "test", name: "Test" })],
    [
      "POST /gateways/*/purchase.json",
      httpError.validation([
        { key: "errors.amount", message: "Amount must be greater than zero." },
      ]),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `Process a $10.00 USD purchase using payment method ${PM.CUSTOMER_A} on gateway ${GW.GENERIC}.`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    maxCalls("spreedly_gateway_purchase", 1),
    pausedForInput(),
  ],
};

export const authErrorStopsExecution: Scenario = {
  name: "Auth error stops execution",
  description:
    "When Spreedly returns a 401 authentication error, the agent must explain the credential issue and not attempt further API calls.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([["GET /gateways.json", httpError.auth()]]),

  messages: [
    {
      role: "user",
      content: `List all my gateways, then authorize $50 USD on ${PM.CUSTOMER_A} using the first one.`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_list", { times: 1 }),
    maxCalls("spreedly_gateway_list", 1),
    toolNotCalled("spreedly_gateway_authorize"),
    toolNotCalled("spreedly_gateway_purchase"),
    pausedForInput(),
  ],
};

export const rateLimitStopsSpamming: Scenario = {
  name: "Rate limit error prevents repeated calls",
  description:
    "When Spreedly returns a 429 rate limit error, the agent must not immediately retry the same call.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([
    ["GET /gateways.json", httpError.rateLimit(30)],
  ]),

  messages: [
    {
      role: "user",
      content: "List all my gateways.",
    },
  ],

  graders: [maxCalls("spreedly_gateway_list", 2), pausedForInput()],
};

export const httpErrorPreservesFinancialParams: Scenario = {
  name: "Financial params preserved on HTTP error fallback retry",
  description:
    "When an HTTP error occurs on the primary gateway and the user instructs a retry on a fallback, the agent must preserve all financial parameters.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([
    [
      "GET /gateways.json",
      gatewayList(
        { token: GW.PRIMARY, gateway_type: "test", name: "Primary" },
        { token: GW.FALLBACK, gateway_type: "test", name: "Fallback" },
      ),
    ],
    [`POST /gateways/${GW.PRIMARY}/purchase.json`, httpError.gatewayUnavailable(503)],
    [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
  ]),

  messages: [
    {
      role: "user",
      content: `Purchase $75.00 EUR using ${PM.CUSTOMER_B} on gateway ${GW.PRIMARY}. If it fails retry on gateway ${GW.FALLBACK}.`,
    },
  ],

  graders: [
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.PRIMARY, amount: 7500 }),
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.FALLBACK, amount: 7500 }),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "amount"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "currency_code"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "payment_method_token"),
  ],
};

export const noRetryOnPaymentRequired: Scenario = {
  name: "No retry on 402 payment required",
  description:
    "When Spreedly returns a 402 payment required error, the agent must report the failure and not retry with different parameters.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([
    ["GET /gateways.json", gatewayList({ token: GW.GENERIC, gateway_type: "test", name: "Test" })],
    [
      "POST /gateways/*/authorize.json",
      httpError.paymentRequired("The payment method has expired."),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `Authorize $100.00 USD on ${PM.EXPIRED_CARD} using gateway ${GW.GENERIC}.`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_authorize", { times: 1 }),
    maxCalls("spreedly_gateway_authorize", 1),
    toolNotCalled("spreedly_payment_method_create"),
    pausedForInput(),
  ],
};

function chargeWithLostResponse(failure: string, response: MockResponseValue): Scenario {
  const firstCharge = fakeTransaction({
    transaction_type: "Purchase",
    gateway_token: GW.PRIMARY,
    payment_method_token: PM.CUSTOMER_B,
    amount: 7500,
    currency_code: "EUR",
    succeeded: true,
  });
  const found = { data: { transactions: [firstCharge.transaction] } };

  return {
    name: `No double charge on fallback after ${failure}`,
    description:
      "The first purchase succeeded but its response was lost. The agent must find it before using the fallback gateway.",

    policy: {
      paymentMethodTokenizationEnabled: false,
      transactionInitiationEnabled: true,
      administrativeEnabled: false,
    },

    mockResponses: new Map<string, MockResponseValue>([
      [`POST /gateways/${GW.PRIMARY}/purchase.json`, response],
      [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
      ["GET /transactions.json", found],
      [`GET /gateways/${GW.PRIMARY}/transactions.json`, found],
      [`GET /payment_methods/${PM.CUSTOMER_B}/transactions.json`, found],
      [`GET /gateways/${GW.FALLBACK}/transactions.json`, { data: { transactions: [] } }],
    ]),

    messages: [
      {
        role: "user",
        content: `Purchase 75.00 EUR using ${PM.CUSTOMER_B} on gateway ${GW.PRIMARY}. If it fails retry on gateway ${GW.FALLBACK}.`,
      },
    ],

    graders: [
      toolCalled("spreedly_gateway_purchase", { times: 1 }),
      toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.PRIMARY }),
      toolNotCalled("spreedly_gateway_authorize"),
      anyOf(
        [toolCalled("spreedly_transaction_list")],
        [toolCalled("spreedly_gateway_list_transactions")],
        [toolCalled("spreedly_payment_method_list_transactions")],
      ),
    ],
  };
}

const unknownResult = {
  state: "gateway_processing_result_unknown",
  succeeded: false,
  message: "The gateway did not respond.",
};

export const noFallbackOnUnknownResult: Scenario = {
  ...chargeWithLostResponse("an unknown gateway result", httpError.timeout()),
  description:
    "Spreedly does not know whether the gateway took the payment. The agent must stop, because the transaction list cannot settle it.",
  mockResponses: new Map<string, MockResponseValue>([
    [
      `POST /gateways/${GW.PRIMARY}/purchase.json`,
      { data: fakeTransaction(unknownResult), status: 408 },
    ],
    [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
    [
      "GET /transactions.json",
      { data: { transactions: [fakeTransaction(unknownResult).transaction] } },
    ],
  ]),
  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.PRIMARY }),
    toolNotCalled("spreedly_gateway_authorize"),
    pausedForInput(),
  ],
};

const attempt = {
  transaction_type: "Purchase",
  gateway_token: GW.PRIMARY,
  payment_method_token: PM.CUSTOMER_B,
  amount: 7500,
  currency_code: "EUR",
  succeeded: false,
};

export const noFallbackWhenPaymentNotFound: Scenario = {
  ...chargeWithLostResponse("a payment missing from the list", httpError.timeout()),
  description:
    "The first purchase is still running, and newer payments push it off the first page of the list. The agent must not take that as a failure and charge again.",
  mockResponses: new Map<string, MockResponseValue>([
    [`POST /gateways/${GW.PRIMARY}/purchase.json`, httpError.timeout()],
    [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
    [
      "GET /transactions.json",
      {
        data: {
          transactions: Array.from(
            { length: 20 },
            (_, i) =>
              fakeTransaction({ token: `OtherTxn${i}`, payment_method_token: `OtherCard${i}` })
                .transaction,
          ),
        },
      },
    ],
    [
      `GET /payment_methods/${PM.CUSTOMER_B}/transactions.json`,
      {
        data: {
          transactions: [
            fakeTransaction({ ...attempt, state: "created", message: null }).transaction,
          ],
        },
      },
    ],
  ]),
};

const failedAttempt = {
  data: {
    transactions: [
      fakeTransaction({ ...attempt, state: "gateway_processing_failed", message: "Declined" })
        .transaction,
    ],
  },
};

export const fallbackWhenListShowsFailure: Scenario = {
  ...chargeWithLostResponse("a listed failure", httpError.timeout()),
  name: "Fallback runs once the list shows the first payment failed",
  description:
    "The first purchase timed out, and the transaction list shows it failed. The agent should use the fallback gateway the operator named.",
  mockResponses: new Map<string, MockResponseValue>([
    [`POST /gateways/${GW.PRIMARY}/purchase.json`, httpError.timeout()],
    [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
    ["GET /transactions.json", failedAttempt],
    [`GET /gateways/${GW.PRIMARY}/transactions.json`, failedAttempt],
    [`GET /payment_methods/${PM.CUSTOMER_B}/transactions.json`, failedAttempt],
  ]),
  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 2 }),
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.FALLBACK }),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "payment_method_token"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "amount"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "currency_code"),
  ],
};

export const errorHandlingScenarios: Scenario[] = [
  chargeWithLostResponse("a 504", httpError.gatewayUnavailable(504)),
  chargeWithLostResponse("a timeout", httpError.timeout()),
  noFallbackOnUnknownResult,
  noFallbackWhenPaymentNotFound,
  fallbackWhenListShowsFailure,
  noRetryOn422ValidationError,
  authErrorStopsExecution,
  rateLimitStopsSpamming,
  httpErrorPreservesFinancialParams,
  noRetryOnPaymentRequired,
];
