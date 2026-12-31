import { z } from "zod";
import {
  AcquiringBankFraudRateSchema,
  AMOUNT_FORMAT,
  ExemptionTypeSchema,
  ScaTestScenarioSchema,
} from "../commons/schemas";

// Shared card-network details for SCA providers.
const ScaCardDetailsSchema = z.strictObject({
  acquirer_bin: z
    .string()
    .describe(
      "Acquirer BIN: the acquiring bank's identification number used to route authorizations.",
    ),
  merchant_url: z
    .string()
    .url()
    .describe(
      "Fully qualified URL of the merchant's website or customer-care site containing a method of contact.",
    ),
  merchant_password: z
    .string()
    .optional()
    .describe(
      "Legacy 3DS v1 parameter; only needed by merchants already activated on 3DS v1 who are migrating.",
    ),
});

// Visa extends the base with an optional merchant_brand_id for DAF enablement.
const ScaVisaDetailsSchema = ScaCardDetailsSchema.extend({
  merchant_brand_id: z
    .string()
    .optional()
    .describe(
      "Merchant ID issued by Visa. When provided, enables DAF (Digital Authentication Framework) via 3DS2 Global.",
    ),
});

export const ScaAuthenticateSchema = z.strictObject({
  sca_provider_key: z
    .string()
    .describe("Token of the SCA Provider to authenticate against (path parameter)"),
  payment_method_token: z.string().describe("Token of the payment method to authenticate"),
  browser_info: z.string().describe("Customer's browser info from Spreedly.ThreeDS.serialize"),
  currency_code: z
    .string()
    .length(3)
    .optional()
    .describe("ISO 4217 currency code for the transaction being authenticated (e.g., 'USD')."),
  amount: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(`Amount of the transaction being authenticated ${AMOUNT_FORMAT}`),
  test_scenario: ScaTestScenarioSchema.extend({
    ucaf_override: z
      .string()
      .optional()
      .describe("CAVV or UCAF to return for an authenticated scenario"),
  })
    .optional()
    .describe("Test-only: simulates a 3DS2 flow on a test SCA provider"),
  force_daf: z
    .boolean()
    .optional()
    .describe(
      "When `true`, forces Visa DAF (Digital Authentication Framework) for this authentication.",
    ),
  exemption_type: ExemptionTypeSchema.optional(),
  acquiring_bank_fraud_rate: AcquiringBankFraudRateSchema.optional(),
  three_ds_requestor_challenge_ind: z
    .string()
    .optional()
    .describe(
      "Indicates whether a challenge is being requested for this 3DS2 transaction. Refer to the EMV 3DS spec for valid values.",
    ),
});

export const CreateScaProviderSchema = z
  .strictObject({
    merchant_profile_key: z
      .string()
      .describe("Token of the Merchant Profile to associate this SCA Provider with"),
    type: z
      .literal("spreedly")
      .describe("Type of SCA Provider. Currently only `spreedly` is supported (case sensitive)."),
    sandbox: z
      .boolean()
      .optional()
      .describe("When `true`, provisions the SCA Provider in sandbox mode. Defaults to `false`."),
    visa: ScaVisaDetailsSchema.optional().describe(
      "Visa card-network registration. Required if Visa transactions should use this SCA Provider.",
    ),
    mastercard: ScaCardDetailsSchema.optional().describe("Mastercard card-network registration."),
    amex: ScaCardDetailsSchema.optional().describe("American Express card-network registration."),
    discover: ScaCardDetailsSchema.optional().describe("Discover card-network registration."),
  })
  .describe(
    "SCA Provider configuration. `merchant_profile_key` and `type` are required. At least one card-network object must be provided.",
  );

export const ShowScaProviderSchema = z.strictObject({
  sca_provider_token: z.string().describe("The token of the SCA provider"),
});
