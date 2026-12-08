import { CONSENT_KEY, readConsent } from "./consent";

type AnalyticsDetail = Record<string, string | number | boolean | undefined>;

const SESSION_KEY = "horloge.session";
const VISITOR_KEY = "horloge.visitor";

function randomId() {
  const cryptoApi = typeof crypto !== "undefined" ? crypto : undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function readOrCreate(storage: Storage, key: string) {
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = randomId();
    storage.setItem(key, created);
    return created;
  } catch {
    return "";
  }
}

/** Session id: one configuration sitting, cleared when the tab is closed. */
export function sessionId() {
  if (typeof window === "undefined") return "";
  return readOrCreate(window.sessionStorage, SESSION_KEY);
}

/** Visitor id: one browser, so a saved composition can be joined to a later visit. */
export function visitorId() {
  if (typeof window === "undefined") return "";
  return readOrCreate(window.localStorage, VISITOR_KEY);
}

export function track(name: string, detail: AnalyticsDetail = {}) {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(CONSENT_KEY) !== "all") return;
  const payload = {
    event: name,
    ...detail,
    session: sessionId(),
    visitor: visitorId(),
    t: Date.now(),
  };
  window.dispatchEvent(new CustomEvent("horloge:analytics", { detail: payload }));
  const dataLayer = (window as Window & { dataLayer?: unknown[] }).dataLayer;
  if (Array.isArray(dataLayer)) dataLayer.push(payload);
}

export function hasAnalyticsConsent() {
  return readConsent() === "all";
}
