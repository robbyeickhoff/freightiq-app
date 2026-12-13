// The public forms intentionally work before sign-in. Origin checks help browsers;
// the shared database limit is enforced even if a client supplies its own Origin.
const origins = new Set(["https://freightiqapp.com", "https://www.freightiqapp.com"]);
const topics = new Map([
  ["general-question", "General question"],
  ["product-feedback", "Product feedback"],
  ["testing-support", "Testing support"],
  ["partnership-inquiry", "Partnership inquiry"],
  ["other", "Other"],
]);

type Endpoint = "contact" | "early_access";
type Notification = {
  form: Endpoint | "founding_driver";
  email: string;
  from: string;
  subject: string;
  text: string;
};

function field(value: unknown, max: number) {
  if (value == null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

function notification(endpoint: Endpoint, data: Record<string, unknown>): Notification | null {
  const name = field(data.name, 120);
  const email = field(data.email, 254);
  if (!name || !email || !/^[^\s@]+@[^\s@]+$/.test(email) || /[\r\n]/.test(name)) return null;
  const sender = [`Name: ${name}`, `Email: ${email}`];
  if (endpoint === "contact") {
    const topic = typeof data.topic === "string" && topics.get(data.topic);
    const message = field(data.message, 4000);
    if (!topic || !message) return null;
    return {
      form: "contact",
      email,
      from: "FreightIQ Contact <notifications@freightiqapp.com>",
      subject: `New FreightIQ Contact Message - ${topic}`,
      text: [
        "New FreightIQ Contact Message",
        "",
        ...sender,
        `Topic: ${topic}`,
        "",
        "Message:",
        message,
      ].join("\n"),
    };
  }

  const form = data.requestType ?? "early_access";
  const platform = data.platform;
  const city = field(data.cityState, 120);
  const driver = field(data.driverType, 120);
  const notes = field(data.notes, 2000);
  if (
    (form !== "early_access" && form !== "founding_driver") ||
    (platform !== "Android" && platform !== "iPhone") ||
    city === null || driver === null || notes === null
  ) return null;
  const founding = form === "founding_driver";
  const label = founding ? "Founding Drivers Program Request" : "Early Access Request";
  return {
    form,
    email,
    from: "FreightIQ Notifications <notifications@freightiqapp.com>",
    subject: `New FreightIQ ${label} - ${platform}`,
    text: [
      `New FreightIQ ${label}`,
      "",
      ...sender,
      `Platform: ${platform}`,
      `City/State: ${city || "Not provided"}`,
      `Driver Type: ${driver || "Not provided"}`,
      "",
      founding ? "Why they are interested:" : "Notes:",
      notes || "None",
    ].join("\n"),
  };
}

async function readPayload(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32768) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  return data && typeof data === "object" && !Array.isArray(data) ? data : null;
}

export async function handlePublicForm(request: Request, endpoint: Endpoint): Promise<Response> {
  const origin = request.headers.get("origin") ?? "";
  const headers = new Headers({ "Vary": "Origin", "Cache-Control": "no-store" });
  function reply(status: number, error?: string) {
    return Response.json(error ? { error } : { success: true }, { headers, status });
  }
  if (!origins.has(origin)) return reply(403, "Submission not allowed");
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "authorization, x-client-info, apikey, content-type, x-retry-count",
  );
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, "Method not allowed");
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json"
  ) {
    return reply(415, "Expected JSON");
  }
  const data = await readPayload(request).catch(() => null);
  const mail = data && notification(endpoint, data);
  if (!mail) return reply(400, "Invalid submission");

  const unavailable = () => reply(503, "Notification is unavailable");
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!url || !serviceKey || !resendKey) return unavailable();
    const limit = await fetch(`${url}/rest/v1/rpc/reserve_form_notification_v1`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_form: mail.form, p_email: mail.email }),
    });
    if (!limit.ok) {
      await limit.body?.cancel();
      return unavailable();
    }
    const allowed = await limit.json();
    if (allowed === false) {
      headers.set("Retry-After", "900");
      return reply(429, "Please try again later");
    }
    if (allowed !== true) return unavailable();

    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: mail.from,
        to: ["hello@freightiqapp.com"],
        reply_to: mail.email,
        subject: mail.subject,
        text: mail.text,
      }),
    });
    await sent.body?.cancel();
    return sent.ok ? reply(200) : unavailable();
  } catch {
    return unavailable();
  }
}
