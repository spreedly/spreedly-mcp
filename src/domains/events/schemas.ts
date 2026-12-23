import { z } from "zod";
import { sinceToken } from "../commons/schemas";

export const ListEventsSchema = z.strictObject({
  order: z
    .enum(["asc", "desc"])
    .optional()
    .describe("Sort by creation date: desc is newest first (default), asc is oldest first"),
  since_token: sinceToken("ID"),
  count: z.string().optional().describe("Number of events to return"),
  event_type: z.string().optional().describe("Event types to return"),
});

export const ShowEventSchema = z.strictObject({
  event_id: z.string().describe("The ID of the event to retrieve"),
});
