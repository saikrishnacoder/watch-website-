/**
 * The private-viewing request: one schema, one set of rules, shared by the
 * browser form and the serverless function that emails the maison.
 *
 * Nothing here touches the DOM or `process`, so the same module runs in both.
 * Import order matters for the bundle: this pulls the watch list, which the
 * boutique page already needs.
 */
import { watches } from "../data";
import { boutiqueById } from "../data/boutiques";

export type ViewingField =
  | "name"
  | "email"
  | "phone"
  | "boutique"
  | "from"
  | "to"
  | "watch"
  | "message"
  | "company";

export type ViewingInput = Record<ViewingField, string>;
export type ViewingErrors = Partial<Record<ViewingField, string>>;

export const VIEWING_FIELDS: readonly ViewingField[] = [
  "name",
  "email",
  "phone",
  "boutique",
  "from",
  "to",
  "watch",
  "message",
  "company",
];

export const VIEWING_LIMITS = {
  name: 80,
  email: 160,
  phone: 32,
  message: 600,
} as const;

export const VIEWING_MESSAGE_LIMIT = VIEWING_LIMITS.message;

export const emptyViewingInput: ViewingInput = {
  name: "",
  email: "",
  phone: "",
  boutique: "",
  from: "",
  to: "",
  watch: "",
  message: "",
  company: "",
};

/** Watches grouped the way the collection reads, for the select's optgroups. */
export const viewingWatchGroups = Object.values(
  watches.reduce<Record<string, { collection: string; options: { slug: string; label: string }[] }>>(
    (groups, product) => {
      const group = (groups[product.collectionSlug] ??= {
        collection: product.collection,
        options: [],
      });
      group.options.push({ slug: product.slug, label: `${product.name} — ${product.reference}` });
      return groups;
    },
    {},
  ),
);

const watchSlugs = new Set(watches.map((product) => product.slug));

export function viewingWatchLabel(slug: string): string | undefined {
  return watches.find((product) => product.slug === slug)?.name;
}

/** Today as YYYY-MM-DD in UTC, so date checks match on every machine. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 ()./-]{5,31}$/;

/** Trims, coerces to string and caps every field before it reaches a rule. */
export function normaliseViewingInput(raw: Record<string, unknown>): ViewingInput {
  const read = (key: ViewingField, max: number) => {
    const value = raw[key];
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };
  return {
    name: read("name", VIEWING_LIMITS.name),
    email: read("email", VIEWING_LIMITS.email),
    phone: read("phone", VIEWING_LIMITS.phone),
    boutique: read("boutique", 40),
    from: read("from", 10),
    to: read("to", 10),
    watch: read("watch", 120),
    message: read("message", VIEWING_LIMITS.message),
    company: read("company", 200),
  };
}

export type ViewingValidation =
  | { ok: true; values: ViewingInput }
  | { ok: false; values: ViewingInput; errors: ViewingErrors };

export function validateViewingInput(
  input: ViewingInput,
  now: Date = new Date(),
): ViewingValidation {
  const errors: ViewingErrors = {};
  const today = todayIso(now);
  const horizon = addDays(today, 730);

  if (input.name.length < 2) {
    errors.name = "Please tell us your name, so the concierge knows who is calling.";
  }

  if (!input.email) {
    errors.email = "We need an email address to send the confirmation to.";
  } else if (!EMAIL_PATTERN.test(input.email)) {
    errors.email = "That email address is missing something — check the @ and the domain.";
  }

  if (input.phone && !PHONE_PATTERN.test(input.phone)) {
    errors.phone = "Use digits, spaces, brackets, a dash or a leading +, or leave this empty.";
  }

  if (!input.boutique) {
    errors.boutique = "Choose the house you would like to visit.";
  } else if (!boutiqueById(input.boutique)) {
    errors.boutique = "That house is not one of our five. Choose Geneva, Paris, London, New York or Tokyo.";
  }

  if (!input.from) {
    errors.from = "Give us the first day that suits you.";
  } else if (!isCalendarDate(input.from)) {
    errors.from = "Enter the date as day, month and year.";
  } else if (input.from < today) {
    errors.from = "That day has already passed. Choose a date from today onward.";
  } else if (input.from > horizon) {
    errors.from = "We take viewings up to two years ahead.";
  }

  if (input.to) {
    if (!isCalendarDate(input.to)) {
      errors.to = "Enter the date as day, month and year.";
    } else if (!errors.from && input.from && input.to < input.from) {
      errors.to = "The last day of the range should come after the first.";
    } else if (input.to > horizon) {
      errors.to = "We take viewings up to two years ahead.";
    }
  }

  if (input.watch && !watchSlugs.has(input.watch)) {
    errors.watch =
      "That reference is not in the collection. Choose a piece from the list, or leave it open.";
  }

  if (input.message.length > VIEWING_LIMITS.message) {
    errors.message = `Keep the note under ${VIEWING_LIMITS.message} characters.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, values: input, errors };
  return { ok: true, values: input };
}

/** The hidden field a real visitor never fills. A filled one is treated as a bot. */
export function isHoneypotTripped(input: ViewingInput): boolean {
  return input.company.trim().length > 0;
}

export function viewingReference(now: Date = new Date(), seed = Math.random()): string {
  const stamp = now.toISOString().slice(2, 10).replace(/-/g, "");
  const tail = Math.floor(seed * 36 ** 3)
    .toString(36)
    .toUpperCase()
    .padStart(3, "0");
  return `H–${stamp}–${tail}`;
}

/** Plain-text and HTML bodies for the maison's mailbox. */
export function buildViewingEmail(
  input: ViewingInput,
  contact: { reference: string; receivedAt: string },
) {
  const house = boutiqueById(input.boutique);
  const piece = input.watch ? watchingPiece(input.watch) : "No particular piece";
  const range = input.to ? `${input.from} to ${input.to}` : `from ${input.from} (flexible)`;
  const lines = [
    `Reference: ${contact.reference}`,
    `Received: ${contact.receivedAt}`,
    "",
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Phone: ${input.phone || "—"}`,
    `House: ${house ? `${house.city} — ${house.address}` : input.boutique}`,
    `Dates: ${range}`,
    `Piece: ${piece}`,
    "",
    "Note:",
    input.message || "—",
  ];

  const rows: [string, string][] = [
    ["Reference", contact.reference],
    ["Received", contact.receivedAt],
    ["Name", input.name],
    ["Email", input.email],
    ["Phone", input.phone || "—"],
    ["House", house ? `${house.city} — ${house.address}` : input.boutique],
    ["Dates", range],
    ["Piece", piece],
    ["Note", input.message || "—"],
  ];

  const html = `<div style="font-family:Georgia,serif;color:#1a1a1a;line-height:1.5">
<h1 style="font-size:20px;font-weight:normal;margin:0 0 16px">Private viewing request</h1>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="padding:4px 16px 4px 0;color:#6b665e;vertical-align:top">${escapeHtml(
        label,
      )}</td><td style="padding:4px 0;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`,
  )
  .join("\n")}
</table>
</div>`;

  return {
    subject: `Viewing request ${contact.reference} — ${house?.city ?? input.boutique}`,
    text: lines.join("\n"),
    html,
  };
}

function watchingPiece(slug: string): string {
  const product = watches.find((item) => item.slug === slug);
  return product ? `${product.name} (${product.reference})` : slug;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
