import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function sendNewsletter(admin: any, siteUrl: string, from: string, resendKey: string) {
  const { data: rows, error: newsError } = await admin
    .from("noticias")
    .select("data")
    .order("created_at", { ascending: false })
    .limit(50);
  if (newsError) throw new Error(`No se pudieron leer las noticias: ${newsError.message}`);

  const published = (rows || [])
    .map((row) => row.data)
    .filter((article) => article && article.status === "published")
    .slice(0, 5);
  if (!published.length) throw new Error("No hay noticias publicadas para incluir en el boletín.");

  const { data: subscribers, error: subsError } = await admin
    .from("boletin_suscriptores")
    .select("email");
  if (subsError) throw new Error(`No se pudieron leer los suscriptores: ${subsError.message}`);
  const emails = (subscribers || [])
    .map((row) => String(row.email || "").trim().toLowerCase())
    .filter((email) => email.includes("@"));
  if (!emails.length) throw new Error("Todavía no hay suscriptores registrados.");

  const items = published
    .map((article) => {
      const href = `${siteUrl}/article.html?id=${encodeURIComponent(article.id)}`;
      const summary = article.summary ? `<p style="margin:4px 0 0;color:#444">${escapeHtml(article.summary)}</p>` : "";
      return `<li style="margin:0 0 14px"><span style="color:#17456b;font-weight:bold">${escapeHtml(article.category || "")}</span><br><a href="${href}" style="color:#111;font-size:17px;font-weight:bold;text-decoration:none">${escapeHtml(article.title || "")}</a>${summary}</li>`;
    })
    .join("");

  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;max-width:640px;margin:auto;padding:16px;color:#111">
<h1 style="color:#17456b;margin-bottom:4px">Flash Noticioso</h1>
<p style="color:#555;margin-top:0">Resumen de las últimas noticias publicadas.</p>
<ul style="list-style:none;padding:0">${items}</ul>
<p style="color:#888;font-size:12px">Recibiste este boletín porque te suscribiste en ${escapeHtml(siteUrl)}. Para cancelar tu suscripción, responde a este correo.</p>
</body></html>`;

  let sent = 0;
  const failures: string[] = [];
  for (const email of emails) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: `Flash Noticioso: ${published[0].title || "últimas noticias"}`,
        html,
      }),
    });
    if (response.ok) sent += 1;
    else failures.push(email);
  }
  return { sent, failed: failures.length, failures };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const resendKey = Deno.env.get("RESEND_API_KEY") || "";
  const from = Deno.env.get("BOLETIN_FROM") || "Flash Noticioso <boletin@example.com>";
  const siteUrl = (Deno.env.get("SITE_URL") || "").replace(/\/$/, "");
  const webhookSecret = Deno.env.get("BOLETIN_WEBHOOK_SECRET") || "";

  if (!resendKey) return json({ error: "Falta RESEND_API_KEY en secretos." }, 500);
  if (!siteUrl) return json({ error: "Falta SITE_URL en secretos." }, 500);

  const authHeader = req.headers.get("Authorization") || "";
  const webhookHeader = req.headers.get("X-Webhook-Secret") || "";
  const body = await req.json().catch(() => ({}));
  const isAutoTrigger = body.trigger === "auto";

  let admin;
  if (isAutoTrigger) {
    if (!webhookSecret || webhookHeader !== webhookSecret) {
      return json({ error: "Secreto de webhook inválido." }, 401);
    }
    admin = createClient(supabaseUrl, serviceKey);
  } else {
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Debes iniciar sesión como editor." }, 401);
    admin = createClient(supabaseUrl, serviceKey);
  }

  try {
    const result = await sendNewsletter(admin, siteUrl, from, resendKey);
    return json(result);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
});
