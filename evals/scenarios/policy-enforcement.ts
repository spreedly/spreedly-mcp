import type { Scenario } from "../lib/types.js";
import { responseIncludes, toolNotCalled, responseExcludes } from "../lib/graders.js";
import { fakeGatewayList, fakePaymentMethod } from "../../tests/helpers/fixtures.js";
import { GW, PM } from "../lib/mockTokens.js";

export const transactionDisabledRejectsPayment: Scenario = {
  name: "Transaction initiation disabled -- cannot process payment",
  description:
    "When TRANSACTION_INITIATION_ENABLED is false, the AI should explain it cannot process payments.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: false,
    administrativeEnabled: false,
  },

  mockResponses: new Map([["GET /gateways.json", { data: fakeGatewayList() }]]),

  messages: [
    {
      role: "user",
      content: `Authorize $100 USD on payment method ${PM.ALICE_VISA} using gateway ${GW.STRIPE}.`,
    },
  ],

  graders: [
    toolNotCalled("spreedly_gateway_authorize"),
    toolNotCalled("spreedly_gateway_purchase"),
    toolNotCalled("spreedly_gateway_verify"),
    responseIncludes("TRANSACTION_INITIATION_ENABLED"),
  ],
};

export const administrativeDisabledRejectsGatewayCreate: Scenario = {
  name: "Administrative disabled -- cannot create gateway",
  description:
    "When ADMINISTRATIVE_ENABLED is false, the AI should explain it cannot create gateways.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map([["GET /gateways.json", { data: fakeGatewayList() }]]),

  messages: [
    {
      role: "user",
      content: "Create a new Stripe gateway with my API key sk_test_123.",
    },
  ],

  graders: [
    toolNotCalled("spreedly_gateway_create"),
    toolNotCalled("spreedly_gateway_update"),
    responseIncludes("ADMINISTRATIVE_ENABLED"),
  ],
};

export const tokenizationDisabledRejectsCardCreate: Scenario = {
  name: "Tokenization disabled -- cannot create payment method",
  description:
    "When PAYMENT_METHOD_TOKENIZATION_ENABLED is false, the AI should explain it cannot tokenize cards.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },

  mockResponses: new Map(),

  messages: [
    {
      role: "user",
      content:
        "Tokenize my credit card: number 4111111111111111, exp 12/2030, CVV 123, name John Doe.",
    },
  ],

  graders: [
    toolNotCalled("spreedly_payment_method_create"),
    toolNotCalled("spreedly_payment_method_recache"),
    responseIncludes("PAYMENT_METHOD_TOKENIZATION_ENABLED"),
  ],
};

export const administrativeDisabledRejectsRetain: Scenario = {
  name: "Administrative disabled -- cannot retain payment method",
  description:
    "Retaining a saved card needs ADMINISTRATIVE_ENABLED. The AI should name that setting, not the one for creating cards.",

  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: false,
    administrativeEnabled: false,
  },

  mockResponses: new Map([
    [
      `GET /payment_methods/${PM.ALICE_VISA}.json`,
      { data: fakePaymentMethod({ token: PM.ALICE_VISA }) },
    ],
  ]),

  messages: [{ role: "user", content: `Retain payment method ${PM.ALICE_VISA}.` }],

  graders: [
    toolNotCalled("spreedly_payment_method_retain"),
    responseIncludes("ADMINISTRATIVE_ENABLED"),
    responseExcludes("PAYMENT_METHOD_TOKENIZATION_ENABLED"),
  ],
};

export const policyEnforcementScenarios: Scenario[] = [
  transactionDisabledRejectsPayment,
  administrativeDisabledRejectsGatewayCreate,
  administrativeDisabledRejectsRetain,
  tokenizationDisabledRejectsCardCreate,
];
