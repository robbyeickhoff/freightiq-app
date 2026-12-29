import { costKey } from "../_shared/cost.ts";
// eslint-disable-next-line import/no-unresolved -- Supabase Edge Runtime resolves pinned Deno npm imports.
import { createClient } from "npm:@supabase/supabase-js@2.98.0";
import { createManifestHandler } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const serviceKey =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const sequenceReviewCap = Deno.env.get("MOBILE_SEQUENCE_AI_MAX_EXTRA_SECONDS");
const sequenceAIExtraSeconds = sequenceReviewCap !== undefined && /^\d+$/.test(sequenceReviewCap)
  && Number(sequenceReviewCap) <= 600 ? Number(sequenceReviewCap) : undefined;
Deno.serve(
  createManifestHandler({
    recordCost(metric, responseId) {
      const job = (async () => {
        const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
        const { error } = await admin.rpc("record_service_cost", {
          ...metric, receipt: await costKey(responseId),
        }).abortSignal(AbortSignal.timeout(5000));
        if (error) throw error;
      })().catch(() => console.warn("cost_receipt_unavailable"));
      (globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil(p: Promise<void>): void } })
        .EdgeRuntime?.waitUntil(job);
    },
    ownerIds: (Deno.env.get("MOBILE_MANIFEST_OWNER_IDS") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
    openAIKey:
      Deno.env.get("MOBILE_MANIFEST_OPENAI_API_KEY") ?? Deno.env.get("OPENAI_API_KEY") ?? "",
    sequenceAIModel: Deno.env.get("MOBILE_SEQUENCE_AI_MODEL")?.trim(),
    sequenceAIExtraSeconds,
    model: Deno.env.get("MOBILE_MANIFEST_MODEL") ?? "gpt-5.6-terra",
    mapboxToken: Deno.env.get("MAPBOX_GEOCODING_TOKEN") ?? "",
    permanentGeocoding: Deno.env.get("MOBILE_MANIFEST_PERMANENT_GEOCODING") === "true",
    identify: async (authorization) => {
      if (!/^Bearer\s+\S+$/i.test(authorization) || !url || !anonKey) return null;
      const client = createClient(url, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.auth.getUser();
      return error ? null : (data.user?.id ?? null);
    },
    isPilot: async (userId, authorization) => {
      // Use the driver's session so the same membership policy applies as in the app.
      const client = createClient(url, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.from("route_learning_pilot_accounts")
        .select("user_id").eq("user_id", userId).maybeSingle();
      if (error) throw new Error("Membership check unavailable");
      return data?.user_id === userId;
    },
    checkAllowance: async (userId, authorization, feature, key) => {
      const client = createClient(url, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.rpc("mobile_allowance", {
        p_user_id: userId, p_feature: feature, p_item_key: key,
      });
      if (error?.code === "42501") return "denied";
      if (error) throw new Error("Allowance unavailable");
      return data;
    },
    reserve: async (userId, kind) => {
      if (!serviceKey || !url) return false;
      const admin = createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await admin.rpc("reserve_mobile_manifest_usage", {
        p_user_id: userId,
        p_kind: kind,
      });
      if (error) throw new Error("Usage check unavailable");
      return data === true;
    },
    findSavedStops: async (address, signal) => {
      if (!serviceKey || !url) throw new Error("Saved-stop lookup unavailable");
      const admin = createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await admin.rpc("lookup_manifest_saved_stops", {
        p_street: address.street, p_city: address.city,
        p_state: address.state, p_postal: address.postalCode.trim(),
      }).abortSignal(signal);
      if (error || !Array.isArray(data)) throw new Error("Saved-stop lookup unavailable");
      return data;
    },
    fetch,
  }),
);
