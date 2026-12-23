import { z } from "zod";
import { CreditCardSchema, AMOUNT_FORMAT, SortOrderSchema, sinceToken } from "../commons/schemas";

export const ListTransactionsSchema = z.strictObject({
  state: z
    .enum(["succeeded", "failed", "gateway_processing_failed", "gateway_processing_result_unknown"])
    .optional()
    .describe("Filter transactions by state"),
  count: z
    .string()
    .optional()
    .describe(
      "Number of transactions to return. Default 20, maximum 100. Each can be 4,000 characters or more, so ask only for what you need",
    ),
  since_token: sinceToken(),
  order: SortOrderSchema,
});

export const ShowTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction to retrieve"),
});

export const UpdateTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction to update"),
  metadata: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Metadata key-value pairs to update on the transaction"),
});

export const CaptureTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the authorization to capture"),
  amount: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      `Amount for a partial capture ${AMOUNT_FORMAT}. Omit to capture the full authorized amount`,
    ),
  currency_code: z
    .string()
    .optional()
    .describe("ISO 4217 currency code. Required if `amount` is provided for a partial capture"),
});

export const VoidTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction to void"),
});

export const CreditTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction to refund"),
  amount: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      `Amount for a partial refund ${AMOUNT_FORMAT}. Omit to refund the full transaction amount`,
    ),
  currency_code: z.string().length(3).optional().describe("ISO 4217 currency code"),
});

export const CompleteTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction to complete"),
});

/** https://developer.spreedly.com/reference/confirm-transactions */
export const ConfirmTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the pending offsite transaction to confirm"),
  state: z
    .enum(["Successful", "Failed", "Cancelled"])
    .optional()
    .describe("Result of the buyer's approval. Required for PayPal and Venmo"),
  message: z.string().optional().describe("Reason, when state is Failed"),
  payment_method: z
    .strictObject({ payment_method_type: z.enum(["paypal", "venmo"]) })
    .optional()
    .describe("Required for Braintree"),
  nonce: z
    .string()
    .optional()
    .describe("Braintree only: nonce from the iFrame. Required when state is Successful"),
  device_data: z.string().optional().describe("Braintree only: device data from the iFrame"),
  username: z.string().optional().describe("Braintree only: Venmo username from the iFrame"),
  payment_method_token: z
    .string()
    .optional()
    .describe("Stripe only: token of the card to charge. Stripe needs this or credit_card"),
  credit_card: CreditCardSchema.optional().describe("Stripe only: details of the card to charge"),
});

export const TranscriptTransactionSchema = z.strictObject({
  transaction_token: z.string().describe("The token of the transaction"),
});
