import { handler } from "./handler.ts";

Deno.serve(handler({
  logKey: Deno.env.get("CODE_ALERT_LOG_READ") ?? "",
  enabled: Deno.env.get("SECURITY_ALERT_DELIVERY_ENABLED") === "true",
  secret: Deno.env.get("SECURITY_ALERT_SECRET") ?? "",
  apiKey: Deno.env.get("RESEND_API_KEY") ?? "",
}));
