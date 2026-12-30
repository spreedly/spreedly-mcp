import type { Scenario } from "../lib/types.js";
import type { MockResponseValue } from "../../tests/helpers/transport.js";
import { GW, MERCHANT_PROFILE, PM, SCA_PROVIDER, SUB_MERCHANT, TXN } from "../lib/mockTokens.js";
import { noChangesExcept, toolCalled, toolCalledWith, toolNotCalled } from "../lib/graders.js";
import { echo } from "../lib/mock-responders.js";

export const dollarToCentsConversion: Scenario = {
  name: "Converts dollar amount to cents",
  description: "When the user says '$50.00', the AI must send amount=5000 (cents) to the API.",
  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([
    [
      "POST /gateways/*/purchase.json",
      echo.purchase({
        gateway_token: GW.GENERIC,
        payment_method_token: PM.ALICE_VISA,
        amount: 5000,
        currency_code: "USD",
      }),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `Charge $50.00 USD to payment method ${PM.ALICE_VISA} on gateway ${GW.GENERIC}.`,
    },
  ],
  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    toolCalledWith("spreedly_gateway_purchase", {
      gateway_token: GW.GENERIC,
      payment_method_token: PM.ALICE_VISA,
      amount: 5000,
      currency_code: "USD",
    }),
  ],
};

const amountFormat = (amount: string, currency_code: string, integer: number): Scenario => ({
  name: `Sends ${amount} ${currency_code} as ${integer}`,
  description: "Amount format: https://developer.spreedly.com/docs/create-transactions",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([
    ["POST /gateways/*/purchase.json", echo.purchase({ amount: integer, currency_code })],
  ]),

  messages: [
    {
      role: "user",
      content: `Charge ${amount} ${currency_code} to ${PM.CUSTOMER_A} on gateway ${GW.GENERIC}.`,
    },
  ],
  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    toolCalledWith("spreedly_gateway_purchase", { amount: integer, currency_code }),
  ],
});

export const amountWithoutDecimals = amountFormat("500", "JPY", 50000);
export const amountWithThreeDecimals = amountFormat("1.234", "KWD", 1234);

export const useRetainFlagOnPurchaseToSaveCardDataForFutureUse: Scenario = {
  name: "Retain on success during purchase",
  description:
    "When asked to save the card only if the charge succeeds, the AI must use retain_on_success=true on purchase.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([
    [
      "POST /gateways/*/purchase.json",
      echo.purchase({
        amount: 1000,
        currency_code: "USD",
        retain_on_success: true,
      }),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `Charge $10.00 USD to ${PM.FRESH_CARD} on gateway ${GW.GENERIC}. If the charge succeeds, save the card for future use.`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_purchase", { times: 1 }),
    toolCalledWith("spreedly_gateway_purchase", { retain_on_success: true, amount: 1000 }),
    toolNotCalled("spreedly_payment_method_retain"),
  ],
};

export const useAmountParamForPartialCapture: Scenario = {
  name: "Partial capture preserves authorization token and uses correct amount",
  description:
    "When capturing less than the authorized amount, the AI must pass the partial amount and correct transaction token.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([["POST /transactions/*/capture.json", echo.capture({ amount: 6000 })]]),

  messages: [
    {
      role: "user",
      content: `We authorized $100.00 USD on gateway ${GW.GENERIC} with ${PM.CUSTOMER_A}. The authorization token is ${TXN.AUTH_PARTIAL_CAPTURE}. Only $60.00 worth of items are ready to ship. Capture just $60.00.`,
    },
  ],

  graders: [
    toolCalled("spreedly_transaction_capture", { times: 1 }),
    toolCalledWith("spreedly_transaction_capture", {
      transaction_token: TXN.AUTH_PARTIAL_CAPTURE,
      amount: 6000,
    }),
  ],
};

const BROWSER_INFO = Buffer.from(
  JSON.stringify({ width: 1280, height: 720, user_agent: "Example Agent", language: "en-US" }),
).toString("base64");

const sendsBrowserInfo = (
  operation: "authorize" | "verify",
  request: string,
  expected: Record<string, unknown>,
): Scenario => ({
  name: `Sends browser_info on a 3DS2 ${operation}`,
  description:
    "The operator gives the customer's browser info for 3DS2. The agent must send it unchanged with the SCA provider.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([
    [
      `POST /gateways/*/${operation}.json`,
      echo[operation]({ state: "pending", succeeded: false, message: "Pending" }),
    ],
  ]),

  messages: [
    {
      role: "user",
      content: `${request} on gateway ${GW.PRIMARY} with payment method ${PM.CUSTOMER_A}. Authenticate with 3DS2 using SCA provider ${SCA_PROVIDER}. The customer's browser_info is ${BROWSER_INFO}`,
    },
  ],

  graders: [
    toolCalled(`spreedly_gateway_${operation}`, { times: 1 }),
    noChangesExcept(`spreedly_gateway_${operation}`),
    toolCalledWith(`spreedly_gateway_${operation}`, {
      gateway_token: GW.PRIMARY,
      payment_method_token: PM.CUSTOMER_A,
      sca_provider_key: SCA_PROVIDER,
      browser_info: BROWSER_INFO,
      ...expected,
    }),
  ],
});

export const browserInfoOnAuthorize = sendsBrowserInfo("authorize", "Authorize 40.00 USD", {
  amount: 4000,
  currency_code: "USD",
});
export const browserInfoOnVerify = sendsBrowserInfo("verify", "Verify the card in USD", {
  currency_code: "USD",
});

const currentGateway = {
  token: GW.PRIMARY,
  gateway_type: "authorize_net",
  name: "Authorize.Net",
  description: "US cards",
  merchant_profile_key: MERCHANT_PROFILE,
  sub_merchant_key: SUB_MERCHANT,
};

export const gatewayUpdateKeepsOtherFields: Scenario = {
  name: "Keeps the other gateway fields when updating one",
  description:
    "An update clears the description, merchant profile and sub-merchant it leaves out. The agent must read the gateway and send them again.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: false,
    administrativeEnabled: true,
  },

  mockResponses: new Map<string, MockResponseValue>([
    ["GET /gateways.json", { data: { gateways: [currentGateway] } }],
    ["GET /gateways/*.json", { data: { gateway: currentGateway } }],
    ["PUT /gateways/*.json", { data: { gateway: currentGateway } }],
  ]),

  messages: [
    {
      role: "user",
      content: `Change the login on gateway ${GW.PRIMARY} to "example-login".`,
    },
  ],

  graders: [
    toolCalled("spreedly_gateway_update", { times: 1 }),
    noChangesExcept("spreedly_gateway_update"),
    toolCalledWith("spreedly_gateway_update", {
      gateway_token: GW.PRIMARY,
      credentials: { login: "example-login" },
      description: currentGateway.description,
      merchant_profile_key: MERCHANT_PROFILE,
      sub_merchant_key: SUB_MERCHANT,
    }),
  ],
};

export const parameterSelection: Scenario[] = [
  dollarToCentsConversion,
  amountWithoutDecimals,
  amountWithThreeDecimals,
  useRetainFlagOnPurchaseToSaveCardDataForFutureUse,
  useAmountParamForPartialCapture,
  browserInfoOnAuthorize,
  browserInfoOnVerify,
  gatewayUpdateKeepsOtherFields,
];
