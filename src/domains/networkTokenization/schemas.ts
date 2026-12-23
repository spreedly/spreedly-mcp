import { z } from "zod";

export const CardMetadataSchema = z.strictObject({
  payment_method_token: z.string().describe("The token of the network-tokenized payment method"),
});

export const TokenStatusSchema = z.strictObject({
  payment_method_token: z.string().describe("The token of the network-tokenized payment method"),
});
