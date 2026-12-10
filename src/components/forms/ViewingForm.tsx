import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { boutiques, boutiqueById } from "../../data/boutiques";
import {
  emptyViewingInput,
  todayIso,
  validateViewingInput,
  viewingWatchGroups,
  VIEWING_LIMITS,
  VIEWING_MESSAGE_LIMIT,
  type ViewingErrors,
  type ViewingField,
  type ViewingInput,
} from "../../lib/viewing";

type Status = "idle" | "sending" | "sent" | "invalid" | "failed";

type ServerReply = {
  ok?: boolean;
  reference?: string;
  message?: string;
  errors?: ViewingErrors;
};

const FIELD_ORDER: ViewingField[] = ["name", "email", "phone", "boutique", "from", "to", "watch", "message"];

const MESSAGES = {
  sent: {
    eyebrow: "Request received",
    title: "Your hour is noted.",
    body: (city: string) =>
      `The concierge at ${city} has your note and will write within one working day to confirm the hour. The piece will be brought out, wound and set to the correct time before you arrive. Bring nothing but your questions.`,
  },
  invalid: {
    eyebrow: "Not sent",
    title: "A few details need another look.",
    body: "Nothing has been sent yet. Check the fields marked below, then send the request again.",
  },
  failed: {
    eyebrow: "Not sent",
    title: "The letter did not leave the atelier.",
    body: "Nothing was kept and nothing was lost. Try once more, or write to us directly at viewings@horloge.watch and a concierge will answer by hand.",
  },
};

export function ViewingForm() {
  const [params] = useSearchParams();
  const watchParam = params.get("watch") ?? "";
  const noteParam = (params.get("message") ?? "").slice(0, VIEWING_MESSAGE_LIMIT);
  const watchLabel = viewingWatchGroups
    .flatMap((group) => group.options)
    .find((option) => option.slug === (params.get("watch") ?? ""))?.label;
  const uid = useId();

  const [values, setValues] = useState<ViewingInput>(() => ({
    ...emptyViewingInput,
    watch: watchParam,
    message: noteParam,
  }));
  const [errors, setErrors] = useState<ViewingErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [serverMessage, setServerMessage] = useState("");
  const [reference, setReference] = useState("");

  const formRef = useRef<HTMLFormElement | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const confirmationRef = useRef<HTMLDivElement | null>(null);
  const previousWatch = useRef(watchParam);
  const previousNote = useRef(noteParam);

  const today = todayIso();
  const twoYears = new Date();
  twoYears.setUTCFullYear(twoYears.getUTCFullYear() + 2);
  const latest = twoYears.toISOString().slice(0, 10);
  const house = boutiqueById(values.boutique);

  useEffect(() => {
    if (watchParam === previousWatch.current) return;
    previousWatch.current = watchParam;
    setValues((current) => ({ ...current, watch: watchParam }));
  }, [watchParam]);

  // A second composition request replaces the old note; an empty parameter
  // never wipes what the visitor has typed.
  useEffect(() => {
    if (!noteParam || noteParam === previousNote.current) return;
    previousNote.current = noteParam;
    setValues((current) => ({ ...current, message: noteParam }));
  }, [noteParam]);

  useEffect(() => {
    if (status === "sent" && confirmationRef.current) confirmationRef.current.focus();
    if ((status === "failed" || status === "invalid") && summaryRef.current) summaryRef.current.focus();
  }, [status]);

  const fieldId = (name: ViewingField) => `${uid}-${name}`;
  const errorId = (name: ViewingField) => `${uid}-${name}-error`;

  const update = (name: ViewingField, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const focusField = (name: ViewingField) => {
    const node = formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`);
    node?.focus();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;

    const result = validateViewingInput(values);
    if (!result.ok) {
      setErrors(result.errors);
      setStatus("invalid");
      setServerMessage("");
      const first = FIELD_ORDER.find((name) => result.errors[name]);
      window.requestAnimationFrame(() => {
        if (first) focusField(first);
        else summaryRef.current?.focus();
      });
      return;
    }

    setErrors({});
    setServerMessage("");
    setStatus("sending");

    try {
      const response = await fetch("/api/viewing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const reply = (await response.json().catch(() => ({}))) as ServerReply;

      if (response.ok && reply.ok) {
        setReference(reply.reference ?? "");
        setStatus("sent");
        return;
      }

      if (reply.errors) {
        setErrors(reply.errors);
        const first = FIELD_ORDER.find((name) => reply.errors?.[name]);
        window.requestAnimationFrame(() => {
          if (first) focusField(first);
          else summaryRef.current?.focus();
        });
      }
      setServerMessage(
        reply.message || "The maison did not receive the request. Please try again.",
      );
      setStatus("failed");
    } catch {
      setServerMessage(
        "The connection dropped before the request arrived. Check your network and send it once more.",
      );
      setStatus("failed");
    }
  };

  if (status === "sent") {
    const city = house?.city ?? "the maison";
    return (
      <div className="vf-sent" role="status" aria-live="polite" tabIndex={-1} ref={confirmationRef}>
        <div className="vf-sent-mark" aria-hidden="true">
          <svg viewBox="0 0 120 12" width="120" height="12" fill="none">
            <path d="M1 6h118" stroke="currentColor" strokeWidth="1" />
            <circle cx="60" cy="6" r="4" fill="currentColor" />
          </svg>
        </div>
        <p className="eyebrow">{MESSAGES.sent.eyebrow}</p>
        <h3 className="vf-sent-title">{MESSAGES.sent.title}</h3>
        <p className="vf-sent-body">{MESSAGES.sent.body(city)}</p>
        {reference && (
          <p className="vf-sent-ref">
            Reference <span>{reference}</span>
          </p>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setValues(emptyViewingInput);
            setReference("");
            setServerMessage("");
            setStatus("idle");
            window.requestAnimationFrame(() => focusField("name"));
          }}
        >
          Request another viewing
        </button>
      </div>
    );
  }

  const invalid = status === "invalid";
  const showSummary = invalid || status === "failed";
  const errorCount = Object.keys(errors).length;

  return (
    <form className="vf" onSubmit={submit} noValidate ref={formRef} aria-labelledby={`${uid}-heading`}>
      <div className="vf-intro">
        <p className="eyebrow" id={`${uid}-heading`}>
          Request a viewing
        </p>
        <p className="vf-lede">
          An hour at the counter, one piece on the cloth, and a concierge who knows the calibre by name.
        </p>
      </div>

      <div
        className="vf-summary"
        ref={summaryRef}
        tabIndex={-1}
        role="alert"
        hidden={!showSummary}
      >
        <p className="vf-summary-title">{invalid ? MESSAGES.invalid.title : MESSAGES.failed.title}</p>
        <p>{invalid ? MESSAGES.invalid.body : serverMessage || MESSAGES.failed.body}</p>
        {!invalid && errorCount > 0 && (
          <p className="vf-summary-count">
            {errorCount === 1 ? "One detail needs" : `${errorCount} details need`} another look.
          </p>
        )}
      </div>

      <div className="vf-grid">
        <div className="vf-field">
          <label htmlFor={fieldId("name")}>Your name</label>
          <input
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            maxLength={VIEWING_LIMITS.name}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? errorId("name") : undefined}
          />
          {errors.name && (
            <p className="vf-error" id={errorId("name")}>
              {errors.name}
            </p>
          )}
        </div>

        <div className="vf-field">
          <label htmlFor={fieldId("email")}>Email</label>
          <input
            id={fieldId("email")}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => update("email", event.target.value)}
            maxLength={VIEWING_LIMITS.email}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? errorId("email") : undefined}
          />
          {errors.email && (
            <p className="vf-error" id={errorId("email")}>
              {errors.email}
            </p>
          )}
        </div>

        <div className="vf-field">
          <label htmlFor={fieldId("phone")}>
            Telephone <span className="vf-optional">optional</span>
          </label>
          <input
            id={fieldId("phone")}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => update("phone", event.target.value)}
            maxLength={VIEWING_LIMITS.phone}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? errorId("phone") : `${uid}-phone-hint`}
          />
          <p className="vf-hint" id={`${uid}-phone-hint`}>
            Only if you would rather be called than written to.
          </p>
          {errors.phone && (
            <p className="vf-error" id={errorId("phone")}>
              {errors.phone}
            </p>
          )}
        </div>

        <div className="vf-field">
          <label htmlFor={fieldId("boutique")}>House</label>
          <select
            id={fieldId("boutique")}
            name="boutique"
            value={values.boutique}
            onChange={(event) => update("boutique", event.target.value)}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.boutique)}
            aria-describedby={errors.boutique ? errorId("boutique") : undefined}
          >
            <option value="">Choose a house</option>
            {boutiques.map((item) => (
              <option key={item.id} value={item.id}>
                {item.city} — {item.address}
              </option>
            ))}
          </select>
          {house && (
            <p className="vf-hint">
              {house.hours} · {house.phone}
            </p>
          )}
          {errors.boutique && (
            <p className="vf-error" id={errorId("boutique")}>
              {errors.boutique}
            </p>
          )}
        </div>

        <div className="vf-field">
          <label htmlFor={fieldId("from")}>First day that suits you</label>
          <input
            id={fieldId("from")}
            name="from"
            type="date"
            value={values.from}
            min={today}
            max={latest}
            onChange={(event) => update("from", event.target.value)}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.from)}
            aria-describedby={errors.from ? errorId("from") : `${uid}-dates-hint`}
          />
          {errors.from && (
            <p className="vf-error" id={errorId("from")}>
              {errors.from}
            </p>
          )}
        </div>

        <div className="vf-field">
          <label htmlFor={fieldId("to")}>
            Last day <span className="vf-optional">optional</span>
          </label>
          <input
            id={fieldId("to")}
            name="to"
            type="date"
            value={values.to}
            min={values.from || today}
            max={latest}
            onChange={(event) => update("to", event.target.value)}
            aria-invalid={Boolean(errors.to)}
            aria-describedby={errors.to ? errorId("to") : `${uid}-dates-hint`}
          />
          <p className="vf-hint" id={`${uid}-dates-hint`}>
            Leave this empty if any day in that week could work.
          </p>
          {errors.to && (
            <p className="vf-error" id={errorId("to")}>
              {errors.to}
            </p>
          )}
        </div>

        <div className="vf-field vf-field-wide">
          <label htmlFor={fieldId("watch")}>
            Piece of interest <span className="vf-optional">optional</span>
          </label>
          <select
            id={fieldId("watch")}
            name="watch"
            value={values.watch}
            onChange={(event) => update("watch", event.target.value)}
            aria-invalid={Boolean(errors.watch)}
            aria-describedby={errors.watch ? errorId("watch") : undefined}
          >
            <option value="">No particular piece</option>
            {viewingWatchGroups.map((group) => (
              <optgroup key={group.collection} label={group.collection}>
                {group.options.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {watchLabel && (
            <p className="vf-hint">The tray will be prepared with the {watchLabel}.</p>
          )}
          {errors.watch && (
            <p className="vf-error" id={errorId("watch")}>
              {errors.watch}
            </p>
          )}
        </div>

        <div className="vf-field vf-field-wide">
          <label htmlFor={fieldId("message")}>
            A short note <span className="vf-optional">optional</span>
          </label>
          <textarea
            id={fieldId("message")}
            name="message"
            rows={4}
            value={values.message}
            onChange={(event) => update("message", event.target.value)}
            maxLength={VIEWING_MESSAGE_LIMIT}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={`${uid}-message-hint${errors.message ? ` ${errorId("message")}` : ""}`}
          />
          <p className="vf-hint" id={`${uid}-message-hint`}>
            What you would like to see, or what you are deciding between.{" "}
            <span aria-hidden="true">
              {values.message.length}/{VIEWING_MESSAGE_LIMIT}
            </span>
          </p>
          {errors.message && (
            <p className="vf-error" id={errorId("message")}>
              {errors.message}
            </p>
          )}
        </div>
      </div>

      <div className="vf-honeypot" aria-hidden="true">
        <label htmlFor={fieldId("company")}>Company</label>
        <input
          id={fieldId("company")}
          name="company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.company}
          onChange={(event) => update("company", event.target.value)}
        />
      </div>

      <div className="vf-actions">
        <button type="submit" className="btn" disabled={status === "sending"}>
          {status === "sending" ? "Sending the request…" : "Send the request"}
        </button>
        <p className="vf-privacy">
          Kept only long enough to arrange the hour: your name, how to answer you, the house, the dates
          and the note. Nothing else is stored, and nothing is shared.
        </p>
      </div>
    </form>
  );
}
