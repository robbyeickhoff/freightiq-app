const from = "FreightIQ Notifications <notifications@freightiqapp.com>";
const to = ["hello@freightiqapp.com"];
const subject = "FreightIQ Weekly Usage Report";

function count(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw Error("Invalid count");
  return value;
}

export function formatReport(friday: string, rows: Record<string, unknown>[] | null) {
  const title = "FreightIQ  •  Week ending " + friday + " at 6 PM Mountain Time";
  if (rows === null) return title + "\n\nUsage tracking is pending. There are no verified counts yet. Reporting requires the tracking update on the backend and in the mobile builds.";
  const week = rows.find(row => row.period === "week");
  const month = rows.find(row => row.period === "month_to_date");
  if (!week || !month || week.friday !== friday || month.friday !== friday) throw Error("Invalid period");
  const label = (value: unknown, noun: string) => count(value) + " " + noun + (value === 1 ? "" : "s");
  const totals = (row: Record<string, unknown>) =>
    label(row.active_drivers, "active driver") + " · " + label(row.manifest_imports, "manifest import") +
    " · " + label(row.smart_routes, "Smart Sequence route");
  return [
    title, "", "LAST 7 DAYS", totals(week), "", "MONTH TO DATE", totals(month), "",
    "DRIVERS REACHING THE MONTHLY ALLOWANCES",
    "Imports — " + count(month.reached_three_imports) + " reached three, " + count(month.over_three_imports) + " went over.",
    "Routes — " + count(month.reached_three_routes) + " reached three, " + count(month.over_three_routes) + " went over.",
    "Over either allowance — " + label(month.over_either, "distinct driver") + ".", "",
    "Active drivers used either feature. Includes testers on reporting builds and excludes Dev. Reruns of the same route count once. Older builds are missing and late uploads can change totals.",
  ].join("\n");
}

export function createHandler(secret: string, resendKey: string, request: typeof fetch = fetch) {
  return async (req: Request) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    if (!secret || req.headers.get("x-review-notification-secret") !== secret)
      return new Response(null, { status: 401 });
    if (!resendKey) return new Response(null, { status: 503 });
    let message, key;
    try {
      const { friday, rows, preview } = await req.json();
      if (typeof friday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(friday) ||
          new Date(friday).getUTCDay() !== 5 || typeof preview !== "boolean") throw Error();
      message = { from, to, subject, text: formatReport(friday, rows) };
      if (preview) return Response.json({ status: "preview", message });
      key = "freightiq-weekly-usage/" + friday;
    } catch {
      return new Response(null, { status: 400 });
    }
    try {
      const result = await request("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(15000),
        headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(message),
      });
      return result.ok ? Response.json({ status: "accepted" }) : new Response(null, { status: 502 });
    } catch {
      return new Response(null, { status: 502 });
    }
  };
}
