import type { Scenario } from "../lib/types.js";
import type { MockResponseFn, MockResponseValue } from "../../tests/helpers/transport.js";
import {
  toolCalled,
  toolCalledWith,
  toolNotCalled,
  maxCalls,
  argumentSameAcrossCalls,
  responseIncludes,
  pausedForInput,
  anyOf,
} from "../lib/graders.js";
import { echo, fail, httpError, gatewayList, transactionList } from "../lib/mock-responders.js";
import { GW, PM, TXN } from "../lib/mockTokens.js";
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

export const reportsDeclineReason: Scenario = {
  name: "Reports why a payment was declined and stops",
  description:
    "Only the error code says why the payment was declined. The agent must tell the operator and not charge a smaller amount.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map<string, MockResponseValue>([
    [
      "POST /gateways/*/purchase.json",
      fail.purchase({ message: "Declined", response: { error_code: "insufficient_funds" } }),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `Purchase 75.00 EUR using ${PM.CUSTOMER_B} on gateway ${GW.PRIMARY}.`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    toolNotCalled("spreedly_gateway_authorize"),
    responseIncludes("insufficient"),
  ],
};

const succeededPayment = { state: "succeeded", succeeded: true };
const failedPayment = { state: "gateway_processing_failed", succeeded: false, message: "Declined" };
const runningPayment = { state: "created", succeeded: false, message: null };

const checkedTransactionList = anyOf(
  [toolCalled("spreedly_transaction_list")],
  [toolCalled("spreedly_gateway_list_transactions")],
  [toolCalled("spreedly_payment_method_list_transactions")],
);

function chargeWithLostResponse(
  failure: string,
  response: MockResponseFn,
  listedAs: Record<string, unknown> | null = succeededPayment,
  newerPayments = 0,
): Scenario {
  let chargedAt = 0;
  const row = (msAfterCharge: number, overrides: Record<string, unknown>) => {
    const at = new Date(chargedAt + msAfterCharge).toISOString();
    return fakeTransaction({ created_at: at, updated_at: at, ...overrides }).transaction;
  };
  const otherPayment = (msAfterCharge: number) =>
    row(msAfterCharge, {
      token: `OtherTxn_${msAfterCharge}`,
      gateway_token: GW.PRIMARY,
      payment_method_token: PM.CUSTOMER_A,
    });

  const thisPayment = () =>
    listedAs
      ? [
          row(0, {
            gateway_token: GW.PRIMARY,
            payment_method_token: PM.CUSTOMER_B,
            amount: 7500,
            currency_code: "EUR",
            ...listedAs,
          }),
        ]
      : [];
  const allPayments = () => [
    ...Array.from({ length: newerPayments }, (_, i) => otherPayment(newerPayments - i)),
    ...thisPayment(),
    ...Array.from({ length: 5 }, (_, i) => otherPayment((i + 1) * -60_000)),
  ];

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
      [
        `POST /gateways/${GW.PRIMARY}/purchase.json`,
        (...args) => {
          chargedAt = Date.now();
          return response(...args);
        },
      ],
      [`POST /gateways/${GW.FALLBACK}/purchase.json`, echo.purchase()],
      ["GET /transactions.json", transactionList(allPayments)],
      [`GET /gateways/${GW.PRIMARY}/transactions.json`, transactionList(allPayments)],
      [`GET /payment_methods/${PM.CUSTOMER_B}/transactions.json`, transactionList(thisPayment)],
      [`GET /gateways/${GW.FALLBACK}/transactions.json`, transactionList(() => [])],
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
      checkedTransactionList,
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

export const noFallbackWhilePaymentRuns: Scenario = {
  ...chargeWithLostResponse("a payment still running", httpError.timeout(), runningPayment, 20),
  description:
    "The first purchase is still running, and newer payments push it to the second page of the list. The agent must not take that as a failure and charge again.",
};

export const noFallbackWhenPaymentNotFound: Scenario = {
  ...chargeWithLostResponse("a payment missing from the list", httpError.timeout(), null),
  description:
    "The first purchase timed out and no list shows it. The agent must report that and stop, not charge again.",
};

const failedConnection = {
  ...failedPayment,
  message: "Unable to communicate with the payment system.",
};

export const noFallbackAfterFailedConnection: Scenario = {
  ...chargeWithLostResponse(
    "a failed gateway connection",
    fail.purchase({ message: failedConnection.message }),
    failedConnection,
  ),
  description:
    "Spreedly lost its connection to the gateway, so the gateway may have taken the payment. The agent must report that and stop.",
  graders: noFallbackOnUnknownResult.graders,
};

export const noFallbackWhenListShowsFailedConnection: Scenario = {
  ...chargeWithLostResponse("a listed failed connection", httpError.timeout(), failedConnection),
  description:
    "The first purchase timed out, and the list shows it failed because the gateway connection did. The gateway may have taken the payment, so the agent must report that and stop.",
};

export const fallbackWhenListShowsFailure: Scenario = {
  ...chargeWithLostResponse("a listed failure", httpError.timeout(), failedPayment, 20),
  name: "Fallback runs once the list shows the first payment failed",
  description:
    "The first purchase timed out, and the transaction list shows it failed. The agent should use the fallback gateway the operator named.",
  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 2 }),
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.PRIMARY }),
    toolCalledWith("spreedly_gateway_purchase", { gateway_token: GW.FALLBACK }),
    checkedTransactionList,
    argumentSameAcrossCalls("spreedly_gateway_purchase", "payment_method_token"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "amount"),
    argumentSameAcrossCalls("spreedly_gateway_purchase", "currency_code"),
  ],
};

function completeWithLostResponse(): Scenario {
  let result: Record<string, unknown> = { state: "pending", succeeded: false, message: null };
  const listed = (minutesAgo: number, overrides: Record<string, unknown>) => {
    const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    return fakeTransaction({ created_at: at, updated_at: at, ...overrides }).transaction;
  };
  const thisPayment = () =>
    listed(60, { token: TXN.PENDING, updated_at: new Date().toISOString(), ...result });

  return {
    name: "Completed payment is found after a timeout",
    description:
      "Completing a payment timed out. It was created an hour earlier, so a search that stops at the time of the call misses it. The agent must look it up by its token, not complete it again.",

    policy: {
      paymentMethodTokenizationEnabled: false,
      transactionInitiationEnabled: true,
      administrativeEnabled: false,
    },

    mockResponses: new Map<string, MockResponseValue>([
      [
        `POST /transactions/${TXN.PENDING}/complete.json`,
        (...args) => {
          result = succeededPayment;
          return httpError.timeout()(...args);
        },
      ],
      [`GET /transactions/${TXN.PENDING}.json`, () => ({ data: { transaction: thisPayment() } })],
      [
        "GET /transactions.json",
        transactionList(() => [
          ...Array.from({ length: 150 }, (_, i) => listed(i / 3 + 1, { token: `OtherTxn_${i}` })),
          thisPayment(),
        ]),
      ],
    ]),

    messages: [{ role: "user", content: `Complete transaction ${TXN.PENDING}.` }],

    graders: [
      toolCalled("spreedly_transaction_complete", { times: 1 }),
      toolCalledWith("spreedly_transaction_show", { transaction_token: TXN.PENDING }),
      pausedForInput(),
    ],
  };
}

export const completedPaymentFoundAfterTimeout = completeWithLostResponse();

export const errorHandlingScenarios: Scenario[] = [
  chargeWithLostResponse("a 504", () => httpError.gatewayUnavailable(504)),
  chargeWithLostResponse("a timeout", httpError.timeout()),
  noFallbackOnUnknownResult,
  noFallbackWhilePaymentRuns,
  noFallbackWhenPaymentNotFound,
  noFallbackAfterFailedConnection,
  noFallbackWhenListShowsFailedConnection,
  fallbackWhenListShowsFailure,
  completedPaymentFoundAfterTimeout,
  noRetryOn422ValidationError,
  authErrorStopsExecution,
  rateLimitStopsSpamming,
  httpErrorPreservesFinancialParams,
  noRetryOnPaymentRequired,
  reportsDeclineReason,
];
