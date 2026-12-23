import { z } from "zod";
import { SortOrderSchema, sinceToken } from "../commons/schemas";

export const CardRefresherInquirySchema = z.strictObject({
  card_refresher_inquiry: z.strictObject({
    payment_method_token: z
      .string()
      .describe("The token of the payment method to be inquired for update"),
    region: z.string().describe("The onboarded region where the payment method is processed"),
    updating_service: z.string().optional().describe("The updating service to use for the inquiry"),
  }),
});

export const ShowCardRefresherInquirySchema = z.strictObject({
  inquiry_token: z.string().describe("The token of the inquiry"),
});

export const ListCardRefresherInquiriesSchema = z.strictObject({
  order: SortOrderSchema,
  since_token: sinceToken(),
  count: z.string().optional().describe("The number of inquiries to return"),
});
