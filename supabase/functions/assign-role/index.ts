import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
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
    const { data: claimsData, error: claimsErr } = await userClient.auth.getClaims(token);
    const userId = claimsData?.claims?.sub;
    if (claimsErr || !userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: adminRow } = await admin
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!adminRow) {
      return new Response(JSON.stringify({ error: "Admin only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action, email, password, role, user_id } = body as {
      action: "list" | "assign" | "remove";
      email?: string;
      password?: string;
      role?: "admin" | "driver" | "moderator" | "user";
      user_id?: string;
    };

    if (action === "list") {
      const { data: roles } = await admin.from("user_roles").select("*");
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
