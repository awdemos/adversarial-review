// adversarial-review-notify: collects email interest in the ADVERSARIAL_REVIEW.md
// standard. Standalone Cloudflare Worker (own KV namespace, no shared state with
// the vibecodingagency newsletter worker).
//
// POST /            {"email": "...", "source": "..."}  -> store + welcome email
// POST /unsubscribe {"email": "..."}                   -> remove + confirm page
// GET  /?email=...  unsubscribe confirmation page
//
// Boundaries: bounded body, origin allowlist, KV rate limit, email never
// reflected into HTML without escaping, errors redacted (no upstream detail
// reaches the client).

export interface Env {
  NOTIFY_KV: KVNamespace;
  RESEND_API_KEY?: string;
}

const SENDER_EMAIL = "Andrew White <hello@adversarial-review.com>";
const WELCOME_SUBJECT = "You're on the list — ADVERSARIAL_REVIEW.md";
const WELCOME_TEXT = `Hi,

Thanks for your interest in ADVERSARIAL_REVIEW.md, the open standard for
adversarial review of AI-generated work.

You'll be emailed when something material happens: a new protocol release,
a governance change, or a call for reviewers. No other mail, no sharing.

The standard itself: https://adversarial-review.com
The spec (copy it into your repo): https://github.com/awdemos/adversarial-review
Discuss and propose: https://github.com/awdemos/adversarial-review/issues

Unsubscribe anytime: https://adversarial-review.com/api/unsubscribe?email=YOUR_EMAIL
or just reply "unsubscribe".

Andrew White
author, ADVERSARIAL_REVIEW.md`;

const WELCOME_HTML = `<p>Hi,</p>
<p>Thanks for your interest in <strong>ADVERSARIAL_REVIEW.md</strong>, the open standard for adversarial review of AI-generated work.</p>
<p>You'll be emailed when something material happens: a new protocol release, a governance change, or a call for reviewers. No other mail, no sharing.</p>
<ul>
<li><a href="https://adversarial-review.com">The standard</a></li>
<li><a href="https://github.com/awdemos/adversarial-review">The spec</a> (copy it into your repo)</li>
<li><a href="https://github.com/awdemos/adversarial-review/issues">Discuss and propose</a></li>
</ul>
<p style="font-size:12px;color:#737373;">You're receiving this because you signed up at adversarial-review.com. <a href="https://adversarial-review.com/api/unsubscribe?email=YOUR_EMAIL" style="color:#737373;">Unsubscribe anytime</a> or reply "unsubscribe".</p>`;

const ALLOWED_ORIGINS = [
  "https://adversarial-review.com",
  "http://localhost:8788",
  "http://127.0.0.1:8788",
];

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
const SUB_P = "sub:";

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (/^https:\/\/[a-f0-9]+\.adversarial-review(-site)?\.pages\.dev$/.test(origin)) return true;
  return false;
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(body: object, status: number, request: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(request) },
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function statusPage(title: string, message: string): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#0a0a0d;color:#eceaf0;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;">
<main style="max-width:560px;margin:0 auto;padding:64px 20px;text-align:center;">
<h1 style="font-size:24px;">${escapeHtml(title)}</h1>
<p style="color:#a2a1ad;">${escapeHtml(message)}</p>
<p style="color:#8b8896;font-size:14px;"><a style="color:#ff7a5c;" href="https://adversarial-review.com/">adversarial-review.com</a></p>
</main>
</body>
</html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function isRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / RATE_LIMIT_WINDOW_SECONDS) * RATE_LIMIT_WINDOW_SECONDS;
  const kvKey = `rate:ar-notify:${ip}:${windowStart}`;
  const current = await kv.get(kvKey);
  const count = current ? parseInt(current, 10) : 0;
  if (Number.isNaN(count)) return false;
  if (count >= RATE_LIMIT_MAX) return true;
  await kv.put(kvKey, String(count + 1), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS });
  return false;
}

async function sendWelcomeEmail(email: string, secret: string): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify({
      from: SENDER_EMAIL,
      to: [email],
      subject: WELCOME_SUBJECT,
      text: WELCOME_TEXT.replace("YOUR_EMAIL", encodeURIComponent(email)),
      html: WELCOME_HTML.replace("YOUR_EMAIL", encodeURIComponent(email)),
      headers: {
        "List-Unsubscribe": `<mailto:unsubscribe@adversarial-review.com?subject=unsubscribe>, <https://adversarial-review.com/api/unsubscribe?email=${encodeURIComponent(email)}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  if (!res.ok) {
    // Redacted: upstream status only, never the response body.
    throw new Error(`Resend returned ${res.status}`);
  }
}

async function removeSubscriber(kv: KVNamespace, email: string): Promise<boolean> {
  const key = SUB_P + email;
  const existing = await kv.get(key);
  if (!existing) return false;
  await kv.delete(key);
  return true;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    // Unsubscribe: GET confirmation link, POST one-click (RFC 8058).
    if (url.pathname === "/api/unsubscribe" || url.pathname === "/unsubscribe") {
      let email = "";
      if (request.method === "POST") {
        const body = await request.text();
        if (body.startsWith("List-Unsubscribe=One-Click")) {
          email = url.searchParams.get("email") || "";
        } else {
          try {
            const data = JSON.parse(body) as Record<string, unknown>;
            email = typeof data.email === "string" ? data.email : "";
          } catch {
            email = "";
          }
        }
      } else {
        email = url.searchParams.get("email") || "";
      }
      email = email.trim().toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 254) {
        return statusPage("Unsubscribe", "That email address doesn't look valid. If you got this link from an email, reply \"unsubscribe\" instead and we'll handle it manually.");
      }
      const removed = await removeSubscriber(env.NOTIFY_KV, email);
      return statusPage(
        removed ? "You're unsubscribed" : "Nothing to undo",
        removed
          ? `${email} won't receive emails about ADVERSARIAL_REVIEW.md anymore.`
          : `${email} wasn't on the list. No action taken.`,
      );
    }

    if (request.method !== "POST") {
      return jsonResponse({ success: false, error: "Method not allowed" }, 405, request);
    }

    try {
      const clientIp = request.headers.get("CF-Connecting-IP") || "anonymous";
      if (await isRateLimited(env.NOTIFY_KV, clientIp)) {
        return jsonResponse({ success: false, error: "Too many requests. Please try again later." }, 429, request);
      }

      const data = (await request.json()) as Record<string, unknown>;
      const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
      const source = typeof data.source === "string" ? data.source.slice(0, 64) : "adversarial-review.com";

      if (!email || email.length > 254) {
        return jsonResponse({ success: false, error: "Email is required" }, 400, request);
      }
      if (!EMAIL_RE.test(email)) {
        return jsonResponse({ success: false, error: "Invalid email address" }, 400, request);
      }

      const existing = await env.NOTIFY_KV.get(SUB_P + email);
      if (!existing) {
        await env.NOTIFY_KV.put(
          SUB_P + email,
          JSON.stringify({ email, subscribedAt: new Date().toISOString(), source }),
        );
        if (env.RESEND_API_KEY) {
          try {
            await sendWelcomeEmail(email, env.RESEND_API_KEY);
          } catch (err) {
            // Signup still succeeds; the list is the source of truth.
            console.error("[ar-notify] Welcome email failed:", err instanceof Error ? err.message : "unknown");
          }
        } else {
          console.warn("[ar-notify] RESEND_API_KEY not set; welcome email skipped");
        }
      }

      return jsonResponse({ success: true, message: "You're on the list. We'll email you when the standard moves." }, 200, request);
    } catch (err) {
      console.error("[ar-notify] Subscription failed:", err instanceof Error ? err.message : "unknown");
      return jsonResponse({ success: false, error: "Something went wrong" }, 500, request);
    }
  },
};