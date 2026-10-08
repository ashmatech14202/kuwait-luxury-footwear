import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const decodeBase64Url = (value: string) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
};

const decodeJsonPart = (value: string) => JSON.parse(textDecoder.decode(decodeBase64Url(value)));

const verifyJwtWithJwks = async (token: string, supabaseUrl: string) => {
  const [headerPart, payloadPart, signaturePart] = token.split(".");
  if (!headerPart || !payloadPart || !signaturePart) throw new Error("Invalid token");

  const header = decodeJsonPart(headerPart);
  const payload = decodeJsonPart(payloadPart);
  const jwksText = Deno.env.get("SUPABASE_JWKS");
  const jwks = jwksText ? JSON.parse(jwksText) : await fetch(`${supabaseUrl}/auth/v1/.well-known/jwks.json`).then((res) => res.json());
  const jwk = (jwks.keys || []).find((key: JsonWebKey & { kid?: string }) => key.kid === header.kid) || jwks.keys?.[0];
  if (!jwk) throw new Error("Signing key not found");

  const algorithm = header.alg === "ES256"
    ? { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" }
    : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const cryptoKey = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
  const verified = await crypto.subtle.verify(
    algorithm,
    cryptoKey,
    decodeBase64Url(signaturePart),
    textEncoder.encode(`${headerPart}.${payloadPart}`),
  );

  const now = Math.floor(Date.now() / 1000);
  if (!verified || !payload.sub || payload.exp < now || payload.iss !== `${supabaseUrl}/auth/v1`) {
    throw new Error("Invalid token claims");
  }

  return payload;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Missing auth" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller from the JWT itself. getUser() depends on a live session row and can fail
    // with "Session not found" while the signed token is still valid.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData } = await userClient.auth.getClaims(token).catch(() => ({ data: null }));
    let userId = claimsData?.claims?.sub;
    if (!userId) {
      const verifiedClaims = await verifyJwtWithJwks(token, supabaseUrl).catch(() => null);
      userId = verifiedClaims?.sub;
    }
    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: adminRow } = await admin
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    const body = await req.json();

    // Staff with the "orders" permission may fetch the driver list (to assign drivers) — nothing else.
    if (!adminRow && body?.action === "list_drivers") {
      const { data: perm } = await admin
        .from("staff_permissions").select("permissions").eq("user_id", userId).maybeSingle();
      if (!((perm?.permissions as string[] | undefined) || []).includes("orders")) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else if (!adminRow) {
      return new Response(JSON.stringify({ error: "Admin only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { action, email, password, role, user_id, permissions } = body as {
      action: "list" | "list_drivers" | "assign" | "remove" | "set_permissions";
      email?: string;
      password?: string;
      role?: "admin" | "driver" | "moderator" | "user" | "staff";
      user_id?: string;
      permissions?: string[];
    };

    if (action === "list_drivers") {
      const [{ data: roles }, { data: profs }] = await Promise.all([
        admin.from("user_roles").select("user_id").eq("role", "driver"),
        admin.from("driver_profiles").select("email, name, phone"),
      ]);
      const ids = new Set((roles || []).map((r: any) => r.user_id));
      const emails: string[] = [];
      for (let page = 1; page <= 20; page++) {
        const { data: pl } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        const u = pl?.users || [];
        u.forEach((x: any) => { if (ids.has(x.id) && x.email) emails.push(x.email); });
        if (u.length < 200) break;
      }
      const pm = new Map((profs || []).map((p: any) => [(p.email || "").toLowerCase(), p]));
      const drivers = emails.map((e) => {
        const p: any = pm.get(e.toLowerCase());
        return { email: e, name: p?.name || "", phone: p?.phone || "" };
      });
      return new Response(JSON.stringify({ drivers }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list") {
      const [{ data: roles }, { data: staffPerms }] = await Promise.all([
        admin.from("user_roles").select("*"),
        admin.from("staff_permissions").select("user_id, permissions"),
      ]);
      const permMap = new Map<string, string[]>();
      (staffPerms || []).forEach((p: any) => permMap.set(p.user_id, p.permissions || []));
      const allUsers: any[] = [];
      for (let page = 1; page <= 20; page++) {
        const { data: pageList } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        const u = pageList?.users || [];
        allUsers.push(...u);
        if (u.length < 200) break;
      }
      const users = allUsers.map((u: any) => ({
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        roles: (roles || []).filter((r: any) => r.user_id === u.id).map((r: any) => r.role),
        permissions: permMap.get(u.id) || [],
      }));
      return new Response(JSON.stringify({ users }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "assign") {
      if (!email || !role) {
        return new Response(JSON.stringify({ error: "email and role required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // find user by email — paginate through all users
      const needle = email.trim().toLowerCase();
      let target: any = null;
      for (let page = 1; page <= 20 && !target; page++) {
        const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        const users = list?.users || [];
        target = users.find((u: any) => (u.email || '').trim().toLowerCase() === needle);
        if (users.length < 200) break;
      }
      // Auto-create the user if not found and a password was provided
      if (!target) {
        if (!password || password.length < 6) {
          return new Response(JSON.stringify({ error: `User "${email}" not found. Provide a password (min 6 chars) to create the account.` }), {
            status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email: needle,
          password,
          email_confirm: true,
        });
        if (createErr || !created?.user) {
          return new Response(JSON.stringify({ error: createErr?.message || "Failed to create user" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        target = created.user;
      }
      const { error } = await admin.from("user_roles").insert({ user_id: target.id, role });
      if (error && !error.message.includes("duplicate")) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true, user_id: target.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "remove") {
      if (!user_id || !role) {
        return new Response(JSON.stringify({ error: "user_id and role required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await admin.from("user_roles").delete().eq("user_id", user_id).eq("role", role);
      if (role === "staff") {
        await admin.from("staff_permissions").delete().eq("user_id", user_id);
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_permissions") {
      if (!user_id || !Array.isArray(permissions)) {
        return new Response(JSON.stringify({ error: "user_id and permissions[] required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error } = await admin
        .from("staff_permissions")
        .upsert({ user_id, permissions }, { onConflict: "user_id" });
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
