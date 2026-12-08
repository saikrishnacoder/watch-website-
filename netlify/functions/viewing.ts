/**
 * POST /api/viewing — the only place a viewing request leaves the site.
 *
 * Configuration (set on the host, never committed):
 *   RESEND_API_KEY            Resend key. The default provider.
 *   VIEWING_EMAIL_TO          mailbox that receives the request (required)
 *   VIEWING_EMAIL_FROM        verified sender, e.g. "HORLOGE <viewings@horloge.watch>"
 *   VIEWING_EMAIL_REPLY_TO    optional fixed reply-to; defaults to the visitor's email
 *   VIEWING_EMAIL_WEBHOOK_URL any endpoint that accepts {to, from, subject, text, html};
 *                             used instead of Resend when set
 *
 * Personal data is passed straight through to the mailbox and is never written
 * to a store or a log. Only the reference number, the house and the outcome are
 * logged, so a failure can be traced without holding anyone's details.
 */
import {
  buildViewingEmail,
  isHoneypotTripped,
  normaliseViewingInput,
  validateViewingInput,
  viewingReference,
} from "../../src/lib/viewing";

export const config = { path: "/api/viewing" };

type Email = { to: string; from: string; replyTo: string; subject: string; text: string; html: string };

const RATE_LIMIT = { windowMs: 10 * 60 * 1000, max: 5 };
const hits = new Map<string, number[]>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((time) => now - time < RATE_LIMIT.windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [entry, times] of hits) {
      if (times.every((time) => now - time > RATE_LIMIT.windowMs)) hits.delete(entry);
    }
  }
  return recent.length > RATE_LIMIT.max;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function sendEmail(email: Email): Promise<void> {
  const from = process.env.VIEWING_EMAIL_FROM?.trim() || "HORLOGE <viewings@horloge.watch>";
  const webhook = process.env.VIEWING_EMAIL_WEBHOOK_URL?.trim();

  if (webhook) {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...email, from }),
    });
    if (!response.ok) throw new Error(`webhook responded ${response.status}`);
    return;
  }

  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error("no email provider configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email.to],
      reply_to: email.replyTo,
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
  });

  if (!response.ok) throw new Error(`resend responded ${response.status}`);
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return json({ ok: false, message: "Use POST for this request." }, 405);
  }

  const ip =
    request.headers.get("x-nf-client-connection-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (rateLimited(ip)) {
    return json(
      {
        ok: false,
        message: "Several requests arrived in a short time. Please wait a few minutes, or call the house directly.",
      },
      429,
    );
  }

  let raw: Record<string, unknown>;
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, message: "The form could not be read. Please send it again." }, 400);
  }

  const input = normaliseViewingInput(raw ?? {});

  // A filled honeypot is answered exactly like a real request, so a bot learns
  // nothing — but nothing is emailed and nothing is kept.
  if (isHoneypotTripped(input)) {
    return json({ ok: true, reference: viewingReference() });
  }

  const result = validateViewingInput(input);
  if (!result.ok) {
    return json(
      {
        ok: false,
        errors: result.errors,
        message: "Some details need another look before the maison can read the request.",
      },
      422,
    );
  }

  const to = process.env.VIEWING_EMAIL_TO?.trim();
  const reference = viewingReference();
  const receivedAt = new Date().toISOString();
  const { subject, text, html } = buildViewingEmail(result.values, { reference, receivedAt });

  try {
    const email: Email = {
      to: to ?? "",
      from: process.env.VIEWING_EMAIL_FROM?.trim() || "HORLOGE <viewings@horloge.watch>",
      replyTo: process.env.VIEWING_EMAIL_REPLY_TO?.trim() || result.values.email,
      subject,
      text,
      html,
    };
    if (!to) throw new Error("VIEWING_EMAIL_TO is not set");
    await sendEmail(email);
  } catch (error) {
    console.error(
      `[viewing] delivery failed for ${reference} (${result.values.boutique}): ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
    return json(
      {
        ok: false,
        message:
          "The request reached the maison but the letter could not be sent. Please try again in a moment, or write to viewings@horloge.watch.",
      },
      502,
    );
  }

  console.log(`[viewing] delivered ${reference} (${result.values.boutique})`);
  return json({ ok: true, reference });
}
