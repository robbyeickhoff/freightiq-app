import { createHandler } from "./handler.ts";

Deno.serve(createHandler(
  Deno.env.get("REVIEW_NOTIFICATION_SECRET") ?? "",
  Deno.env.get("RESEND_API_KEY") ?? "",
));
