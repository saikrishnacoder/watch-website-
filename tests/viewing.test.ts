import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  buildViewingEmail,
  emptyViewingInput,
  isHoneypotTripped,
  normaliseViewingInput,
  todayIso,
  validateViewingInput,
  viewingReference,
  VIEWING_LIMITS,
  type ViewingInput,
} from "../src/lib/viewing";
import handler from "../netlify/functions/viewing";

const NOW = new Date("2026-12-08T09:00:00.000Z");
const TODAY = "2026-12-08";

function input(overrides: Partial<ViewingInput> = {}): ViewingInput {
  return {
    ...emptyViewingInput,
    name: "Camille Roux",
    email: "camille@example.com",
    boutique: "geneva",
    from: "2026-12-20",
    ...overrides,
  };
}

function post(payload: unknown, ip = "203.0.113.1"): Request {
  return new Request("https://horloge.watch/api/viewing", {
    method: "POST",
    headers: { "content-type": "application/json", "x-nf-client-connection-ip": ip },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

describe("validateViewingInput", () => {
  it("rejects an empty form with one message per missing detail", () => {
    const result = validateViewingInput({ ...emptyViewingInput }, NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["boutique", "email", "from", "name"]);
  });

  it("accepts a complete request", () => {
    const result = validateViewingInput(input(), NOW);
    expect(result.ok).toBe(true);
  });

  it("rejects an address without a domain", () => {
    const result = validateViewingInput(input({ email: "camille@" }), NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.email).toBe(
      "That email address is missing something — check the @ and the domain.",
    );
  });

  it("accepts today and rejects yesterday", () => {
    expect(validateViewingInput(input({ from: TODAY }), NOW).ok).toBe(true);
    const past = validateViewingInput(input({ from: "2026-12-07" }), NOW);
    expect(past.ok).toBe(false);
    if (past.ok) return;
    expect(past.errors.from).toContain("already passed");
  });

  it("allows two years ahead and refuses one day more", () => {
    expect(validateViewingInput(input({ from: "2028-12-07" }), NOW).ok).toBe(true);
    const beyond = validateViewingInput(input({ from: "2028-12-08" }), NOW);
    expect(beyond.ok).toBe(false);
    if (beyond.ok) return;
    expect(beyond.errors.from).toContain("two years");
  });

  it("accepts a single-day range and rejects an inverted one", () => {
    expect(validateViewingInput(input({ from: "2026-12-20", to: "2026-12-20" }), NOW).ok).toBe(true);
    const inverted = validateViewingInput(input({ from: "2026-12-20", to: "2026-12-19" }), NOW);
    expect(inverted.ok).toBe(false);
    if (inverted.ok) return;
    expect(inverted.errors.to).toContain("after the first");
  });

  it("rejects a house or reference outside the catalogue", () => {
    const unknown = validateViewingInput(
      input({ boutique: "zurich", watch: "not-a-watch" }),
      NOW,
    );
    expect(unknown.ok).toBe(false);
    if (unknown.ok) return;
    expect(unknown.errors.boutique).toContain("five");
    expect(unknown.errors.watch).toContain("not in the collection");

    expect(validateViewingInput(input({ watch: "horizon-34" }), NOW).ok).toBe(true);
  });

  it("caps the note exactly at the limit", () => {
    const atLimit = "x".repeat(VIEWING_LIMITS.message);
    expect(validateViewingInput(input({ message: atLimit }), NOW).ok).toBe(true);

    const over = validateViewingInput(input({ message: "x".repeat(VIEWING_LIMITS.message + 1) }), NOW);
    expect(over.ok).toBe(false);
    if (over.ok) return;
    expect(over.errors.message).toContain(String(VIEWING_LIMITS.message));
  });

  it("trims and caps raw input before validating it", () => {
    const normalised = normaliseViewingInput({
      name: `  Camille  `,
      email: " camille@example.com ",
      message: "y".repeat(5000),
      unknown: "ignored",
    });
    expect(normalised.name).toBe("Camille");
    expect(normalised.email).toBe("camille@example.com");
    expect(normalised.message).toHaveLength(VIEWING_LIMITS.message);
    expect(Object.keys(normalised).sort()).toEqual(
      ["boutique", "company", "email", "from", "message", "name", "phone", "to", "watch"],
    );
  });

  it("treats a filled honeypot as a bot", () => {
    expect(isHoneypotTripped(input())).toBe(false);
    expect(isHoneypotTripped(input({ company: "Acme SEO" }))).toBe(true);
  });
});

describe("email and reference", () => {
  it("builds a reference from the request date", () => {
    expect(viewingReference(new Date("2026-12-08T23:30:00.000Z"), 0)).toBe("H–261208–000");
    expect(todayIso(new Date("2026-12-08T23:30:00.000Z"))).toBe("2026-12-08");
  });

  it("escapes everything the visitor typed into the HTML body", () => {
    const { html, text, subject } = buildViewingEmail(
      input({ name: "<script>alert(1)</script>", message: "5 < 6 & 7 > 6" }),
      { reference: "H–261208–001", receivedAt: "2026-12-08T09:00:00.000Z" },
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("5 &lt; 6 &amp; 7 &gt; 6");
    expect(text).toContain("5 < 6 & 7 > 6");
    expect(subject).toBe("Viewing request H–261208–001 — Geneva");
  });
});

describe("POST /api/viewing", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.VIEWING_EMAIL_TO;
    delete process.env.VIEWING_EMAIL_FROM;
    delete process.env.VIEWING_EMAIL_REPLY_TO;
    delete process.env.VIEWING_EMAIL_WEBHOOK_URL;
    delete process.env.RESEND_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("refuses anything but POST", async () => {
    const response = await handler(new Request("https://horloge.watch/api/viewing"));
    expect(response.status).toBe(405);
    await expect(response.json()).resolves.toMatchObject({ ok: false });
  });

  it("answers unreadable JSON with 400", async () => {
    const response = await handler(post("{not json"));
    expect(response.status).toBe(400);
  });

  it("answers an invalid request with 422 and the field errors", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await handler(post({ name: "A", email: "nope" }));
    expect(response.status).toBe(422);
    const body = await response.json();
    expect(Object.keys(body.errors).sort()).toEqual(
      ["boutique", "email", "from", "name"].sort(),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("answers a filled honeypot like a real request but sends nothing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await handler(post({ ...input(), company: "Acme SEO" }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.reference).toMatch(/^H–\d{6}–[0-9A-Z]{3}$/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reports a delivery failure as 502 when no provider is configured", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handler(post(input(), "203.0.113.2"));
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.message).toContain("the letter could not be sent");
    expect(errorSpy).toHaveBeenCalled();
  });

  describe("with a configured provider", () => {
    let server: Server;
    let webhookUrl: string;
    const received: Array<Record<string, unknown>> = [];

    beforeAll(async () => {
      server = createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          received.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          res.writeHead(200, { "content-type": "application/json" });
          res.end("{}");
        });
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      webhookUrl = `http://127.0.0.1:${port}/send`;
    });

    afterAll(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    beforeEach(() => {
      received.length = 0;
      process.env.VIEWING_EMAIL_TO = "viewings@horloge.watch";
      process.env.VIEWING_EMAIL_WEBHOOK_URL = webhookUrl;
    });

    it("delivers the request and returns 200 with a reference", async () => {
      const response = await handler(
        post(input({ watch: "horizon-34", message: "The Imperial Moon, please." }), "203.0.113.3"),
      );
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.reference).toMatch(/^H–\d{6}–[0-9A-Z]{3}$/);

      expect(received).toHaveLength(1);
      const email = received[0];
      expect(email.to).toBe("viewings@horloge.watch");
      expect(email.replyTo).toBe("camille@example.com");
      expect(String(email.subject)).toContain(body.reference);
      expect(String(email.text)).toContain("The Imperial Moon, please.");
      expect(String(email.html)).toContain("Horizon 34");
    });

    it("rate limits one sender after five requests in the window", async () => {
      const ip = "203.0.113.4";
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const response = await handler(post(input(), ip));
        statuses.push(response.status);
      }
      expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    });
  });
});
