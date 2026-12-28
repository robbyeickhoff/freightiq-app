type Settings = { logKey: string; secret: string; apiKey: string; enabled: boolean };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const labels = {
  login_or_recovery: "Login code or password recovery",
  confirmation: "Email confirmation",
  reauthentication: "Identity confirmation",
};
const timestamp = (iso: string) => new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver", dateStyle: "medium", timeStyle: "long",
}).format(new Date(iso));

type LogRow = {
  source: string; ts: number; rid: string; path: string;
  city?: string; region?: string; country?: string; network?: string;
};

async function context(actor: string, time: number, key: string, request: typeof fetch) {
  if (!key || !Number.isFinite(time) || !uuid.test(actor)) return { matched: false };
  const sql = `select source,if(source='auth_audit_logs',log_attributes['auth_audit_event.request_id'],log_attributes['request_id']) rid,
  toUnixTimestamp(timestamp) ts,log_attributes['request.cf.city'] city,log_attributes['request.cf.region'] region,log_attributes['request.cf.country'] country,log_attributes['request.cf.asOrganization'] network,log_attributes['request.path'] path
  from logs where (source='auth_audit_logs' and log_attributes['auth_audit_event.actor_id']='${actor}') or
  (source='edge_logs' and log_attributes['request.path'] in ('/auth/v1/otp','/auth/v1/recover','/auth/v1/magiclink','/auth/v1/signup','/auth/v1/reauthenticate','/auth/v1/resend')) limit 100`;
  const url = new URL("https://api.supabase.com/v1/projects/finjqunyuyfxiesumuxk/analytics/endpoints/logs");
  url.search = new URLSearchParams({
    sql, iso_timestamp_start: new Date(time - 60000).toISOString(),
    iso_timestamp_end: new Date(Math.min(Date.now(), time + 30000)).toISOString(),
  }).toString();
  const res = await request(url, { headers: { Authorization: "Bearer " + key },
    redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!res.ok) return { matched: false };
  const rows: LogRow[] = (await res.json()).result;
  if (!Array.isArray(rows) || rows.length >= 100) return { matched: false };
  const candidates = rows.filter(row => row.source === "auth_audit_logs" && row.rid &&
    Math.abs(row.ts * 1000 - time) <= 5000);
  const matches = rows.filter(row => row.source === "edge_logs" &&
    candidates.some(a => a.rid === row.rid));
  if (matches.length !== 1) return { matched: false };
  const { city, region, country, network } = matches[0];
  return { matched: true, location: [city, region, country].filter(Boolean).join(", "), network };
}

export function handler(config: Settings, request: typeof fetch = fetch) {
  return async (req: Request) => {
    const reply = (status: number, data = {}) => Response.json(data,
      { status, headers: { "Cache-Control": "no-store" } });
    if (req.method !== "POST") return reply(405);
    if (!config.enabled || !config.apiKey || config.secret.length < 32) return reply(503);
    if (req.headers.get("x-security-alert-secret") !== config.secret) return reply(401);
    try {
      const input = await req.json();
      if (input.actor) return reply(200, await context(input.actor, Date.parse(input.requested), config.logKey, request));
      const headers = { Authorization: "Bearer " + config.apiKey, "Content-Type": "application/json" };
      const options = { redirect: "error", signal: AbortSignal.timeout(10000) } as const;
      const url = "https://api.resend.com/emails";
      if (input.check) {
        if (!uuid.test(input.check)) return reply(400);
        const res = await request(url + "/" + input.check, { ...options, headers });
        // A send-only key cannot read delivery receipts. Do not resend an accepted message.
        if (res.status === 403) return reply(200, { id: input.check, state: "accepted_unconfirmed" });
        if (!res.ok) return reply(502);
        const receipt = await res.json();
        if (receipt.id !== input.check || !/^[a-z_]{1,30}$/.test(receipt.last_event ?? "")) return reply(502);
        return reply(200, { id: receipt.id, state: receipt.last_event });
      }
      if (!uuid.test(input.id) || !Object.hasOwn(labels, input.kind) ||
          typeof input.account !== "string" || !/^[^\s@]+@[^\s@]+$/.test(input.account)) return reply(400);
      const followup = !!input.signedIn;
      const text = [
        labels[input.kind as keyof typeof labels] + " requested",
        "FreightIQ account: " + input.account,
        "Requested: " + timestamp(input.requested),
        "Approximate location: " + (input.location || "Unavailable"),
        "Network: " + (input.network || "Unavailable"),
        "",
        followup ? "This account signed in at " + timestamp(input.signedIn) +
          ". This does not establish that the same person signed in or used the code."
          : "A request alone does not mean someone signed in. A separate notice follows if this account signs in within an hour of its latest request.",
      ].join("\n");
      const res = await request(url, {
        ...options, method: "POST",
        headers: { ...headers, "Idempotency-Key": "freightiq-code/" + input.id },
        body: JSON.stringify({
          from: "FreightIQ Notifications <notifications@freightiqapp.com>",
          to: ["hello@freightiqapp.com"],
          subject: followup ? "FreightIQ sign-in after a code request" : "FreightIQ code requested",
          text,
        }),
      });
      if (!res.ok) return reply(502);
      const { id } = await res.json();
      return uuid.test(id) ? reply(200, { id, state: "accepted" }) : reply(502);
    } catch { return reply(502); }
  };
}
