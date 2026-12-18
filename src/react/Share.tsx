"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowDownTrayIcon,
  ChevronLeftIcon,
  EnvelopeIcon,
  LinkIcon,
  PaperAirplaneIcon,
  PlayIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  departuresInMonth,
  estimatePrice,
  findExcursion,
  formatPrice,
  headline,
  monthLabel,
  monthName,
  photoCaption,
} from "../compose.ts";
import { trackPrecap } from "./client.ts";
import { usePrecapIntegrations } from "./context.ts";
import { PrecapPostcard } from "./Postcard.tsx";
// Types.
//
import type { PrecapAnswers, PrecapShareFormat, PrecapSnapshot, PrecapTour } from "../types.ts";
import type { PrecapSavedTrip, PrecapShareLink } from "./integrations.ts";
// Properties.
//
export type ShareView = "menu" | "email" | "social" | "quote" | "preview";

/** What the friends' email said, for the "What your friends get" preview. */
export type ShareDraft = {
  to: string[];
  message: string;
  /** True when Precap sent it; false when the visitor's own mail app was opened. */
  sent: boolean;
};

type TripProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  selected: string[];
  favourites: number[];
};

type ShareLinkState = {
  link: PrecapShareLink | null;
  /** Makes the link (once per set of choices) and returns it. */
  ensure: (challengeId: string) => Promise<PrecapShareLink | null>;
  error: string;
};

type PrecapShareProps = TripProps & {
  view: ShareView | null;
  draft: ShareDraft | null;
  shareLink: ShareLinkState;
  onView: (view: ShareView | null, draft?: ShareDraft | null) => void;
};
// Main variables.
//
const MAX_FRIENDS = 5;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const FORMATS: Array<{ id: PrecapShareFormat; label: string; ratio: string }> = [
  { id: "story", label: "Story", ratio: "9:16" },
  { id: "post", label: "Post", ratio: "4:5" },
  { id: "pin", label: "Pin", ratio: "2:3" },
];
const MENU_CHALLENGE = "precap-share-menu";
export const FINISH_CHALLENGE = "precap-share-finish";
const SHEET_EMAIL_CHALLENGE = "precap-share-sheet-email";
const QUOTE_CHALLENGE = "precap-quote";
// Functions.
//
/** "a@x.com, b@y.com" to a list, or null when any entry is not an email or
 * there are none or too many. */
export const parseFriends = function parseFriends(text: string): string[] | null {
  const list = [...new Set(text.split(/[\s,;]+/).map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
  return list.length > 0 && list.length <= MAX_FRIENDS && list.every((entry) => EMAIL.test(entry)) ? list : null;
};

const firstName = function firstName(answers: PrecapAnswers): string {
  return answers.name.trim();
};

const tripTitle = function tripTitle(tour: PrecapTour, answers: PrecapAnswers): string {
  return `${monthName(answers.month)} on ${tour.name}`;
};

const defaultMessage = function defaultMessage(tour: PrecapTour, answers: PrecapAnswers): string {
  return `Look what I'm planning: ${tripTitle(tour, answers)}. Fancy it?`;
};

/** Makes and remembers the hosted link for the visitor's current choices.
 * Changing a choice makes the next link a new one. */
export const useShareLink = function useShareLink(snapshot: PrecapSnapshot): ShareLinkState {
  const { share, challenge } = usePrecapIntegrations();
  const key = JSON.stringify(snapshot);
  const snapshotRef = useRef(snapshot);
  const cache = useRef<{ key: string; promise: Promise<PrecapShareLink | null> } | null>(null);
  const [link, setLink] = useState<PrecapShareLink | null>(null);
  const [error, setError] = useState("");
  snapshotRef.current = snapshot;

  // A changed choice drops the old link; the next action makes a new one.
  useEffect(() => {
    cache.current = null;
    setLink(null);
  }, [key]);

  const ensure = useCallback(
    (challengeId: string): Promise<PrecapShareLink | null> => {
      if (!share) {
        return Promise.resolve(null);
      }

      if (cache.current?.key === key) {
        return cache.current.promise;
      }

      if (challenge?.enabled && !challenge.getToken(challengeId)) {
        setError("Please wait for the check to finish, then try again.");
        return Promise.resolve(null);
      }

      setError("");
      const promise = share
        .createLink(snapshotRef.current, challengeId)
        .catch(() => null)
        .then((made) => {
          if (cache.current?.promise === promise) {
            if (made) {
              setLink(made);
            } else {
              cache.current = null;
              setError("We couldn't make your link just now. Please try again.");
            }
          }
          if (challenge?.enabled) {
            challenge.reset(challengeId);
          }
          return made;
        });
      cache.current = { key, promise };
      return promise;
    },
    [share, challenge, key],
  );

  return { link, ensure, error };
};

const mailtoUrl = function mailtoUrl(to: string[], subject: string, body: string): string {
  return `mailto:${to.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

const downloadImage = async function downloadImage(url: string, name: string): Promise<void> {
  const blob = await (await fetch(url)).blob();
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
};

/** The phone's share sheet with the picture attached, else a download. */
const shareImage = async function shareImage(url: string, name: string, text: string): Promise<"shared" | "saved"> {
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], name, { type: blob.type || "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], text });
    return "shared";
  }

  await downloadImage(url, name);
  return "saved";
};

const openWindow = function openWindow(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
};

/** The friends' email: addresses, a line from the visitor, and where replies go. */
export const PrecapFriendsForm = ({
  tour,
  answers,
  shareLink,
  challengeId,
  onDone,
}: Pick<TripProps, "tour" | "answers"> & Partial<TripProps> & { shareLink: ShareLinkState; challengeId: string; onDone: (draft: ShareDraft) => void }) => {
  const { share, challenge } = usePrecapIntegrations();
  const idBase = useId();
  const [to, setTo] = useState("");
  const [message, setMessage] = useState(() => defaultMessage(tour, answers));
  const [replyTo, setReplyTo] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");
  const [problem, setProblem] = useState("");
  const emails = parseFriends(to);
  const sends = Boolean(share?.emailFriends);
  const isChallenged = Boolean(challenge?.enabled && !shareLink.link);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!emails) {
      setState("error");
      setProblem(`Add up to ${MAX_FRIENDS} email addresses, separated by commas.`);
      return;
    }

    if (sends && !EMAIL.test(replyTo.trim())) {
      setState("error");
      setProblem("Add your email, so they can reply.");
      return;
    }

    setState("sending");
    setProblem("");
    const link = await shareLink.ensure(challengeId);
    if (!link) {
      setState("error");
      setProblem(shareLink.error || "We couldn't make your link just now. Please try again.");
      return;
    }

    const text = message.trim() || defaultMessage(tour, answers);
    if (share?.emailFriends) {
      const ok = await share.emailFriends({ link, to: emails, message: text, replyTo: replyTo.trim() }).catch(() => false);
      if (!ok) {
        setState("error");
        setProblem("That didn't send. Please try again, or copy your link instead.");
        return;
      }
    } else {
      const name = firstName(answers);
      window.open(
        mailtoUrl(emails, `${name || "A friend"} wants to show you a trip: ${tripTitle(tour, answers)}`, `${text}\n\n${link.url}`),
        "_self",
      );
    }

    trackPrecap("share", tour.code, { channel: "email", friends: emails.length, sent: sends });
    setState("idle");
    onDone({ to: emails, message: text, sent: sends });
  };

  return (
    <form className="precap__friends" onSubmit={submit} noValidate>
      <div className="precap__friends-head">
        <i aria-hidden="true">
          <EnvelopeIcon />
        </i>
        <div>
          <b>Email it to friends</b>
          <small>
            {sends
              ? "They get your postcard and a link to play the trip. No sign-up for them."
              : "Opens your own email app with your postcard link in it."}
          </small>
        </div>
      </div>
      <label className="precap__visually-hidden" htmlFor={`${idBase}-to`}>
        Friends' email addresses
      </label>
      <input
        id={`${idBase}-to`}
        type="text"
        inputMode="email"
        autoComplete="off"
        placeholder="Friends' emails, separated by commas"
        value={to}
        onChange={(event) => setTo(event.target.value)}
      />
      <label className="precap__visually-hidden" htmlFor={`${idBase}-msg`}>
        Your message
      </label>
      <textarea
        id={`${idBase}-msg`}
        rows={2}
        maxLength={400}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      {sends ? (
        <>
          <label className="precap__visually-hidden" htmlFor={`${idBase}-from`}>
            Your email address
          </label>
          <input
            id={`${idBase}-from`}
            type="email"
            autoComplete="email"
            placeholder="Your email, so they can reply"
            value={replyTo}
            onChange={(event) => setReplyTo(event.target.value)}
          />
        </>
      ) : null}
      {isChallenged ? challenge?.render({ id: challengeId, action: "precap_share" }) : null}
      {state === "error" || shareLink.error ? (
        <p className="precap__error" role="alert">
          {problem || shareLink.error}
        </p>
      ) : null}
      <button type="submit" className="precap__btn precap__btn--cta" disabled={state === "sending"}>
        <EnvelopeIcon aria-hidden="true" />
        {state === "sending" ? "Sending…" : sends ? "Send to friends" : "Open my email app"}
      </button>
      <span className="precap__visually-hidden" aria-live="polite">
        {state === "sending" ? "Sending" : ""}
      </span>
    </form>
  );
};

const PreviewView = ({ tour, answers, selected, favourites, draft, shareLink, onBack }: TripProps & {
  draft: ShareDraft | null;
  shareLink: ShareLinkState;
  onBack: () => void;
}) => {
  const { operator } = usePrecapIntegrations();
  const name = firstName(answers);
  const sender = name || "A friend";
  const via = operator ? `${sender} via ${operator}` : sender;

  return (
    <>
      <div className="precap__sheet-body">
        {draft ? (
          <p className="precap__ok" role="status">
            {draft.sent
              ? `Sent to ${draft.to.length === 1 ? draft.to[0] : `${draft.to.length} friends`}.`
              : "Your email app should have opened with this ready to send."}
          </p>
        ) : null}
        <div className="precap__mail">
          <dl>
            <dt>From</dt>
            <dd>{via}</dd>
            <dt>To</dt>
            <dd>{draft?.to.join(", ") || "your friends"}</dd>
            <dt>Subject</dt>
            <dd>{`${sender} wants to show you a trip: ${tripTitle(tour, answers)}`}</dd>
          </dl>
          <div className="precap__mail-body">
            <p>{draft?.message ?? defaultMessage(tour, answers)}</p>
            <PrecapPostcard tour={tour} answers={answers} selected={selected} favourites={favourites} operator={operator} compact />
            <a
              className="precap__btn precap__btn--cta precap__btn--pill"
              href={shareLink.link?.url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!shareLink.link}
            >
              Play {name ? `${name}'s` : "the"} trip ›
            </a>
            <small>
              {`${tour.name}, ${tour.days} days, estimate ${formatPrice(estimatePrice(tour, answers, selected).total)} pp. `}
              {draft?.sent && operator
                ? `Sent by ${operator} on ${sender}'s behalf. They won't email you again unless you reply.`
                : ""}
            </small>
          </div>
        </div>
      </div>
      <div className="precap__sheet-foot">
        <button type="button" className="precap__btn precap__btn--cta precap__btn--block" onClick={onBack}>
          Back to my trip
        </button>
      </div>
    </>
  );
};

const SocialView = ({ tour, answers, selected, shareLink }: TripProps & { shareLink: ShareLinkState }) => {
  const { challenge, operator } = usePrecapIntegrations();
  const [format, setFormat] = useState<PrecapShareFormat>("story");
  const [note, setNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const { link } = shareLink;
  const name = firstName(answers);
  const caption = `${name ? `${name}'s ` : "My "}${monthLabel(answers.month)} trip: ${tour.name}${operator ? `, planned with ${operator}` : ""}.`;
  const [text, setText] = useState(caption);
  const image = link?.images[format];
  const fileName = `${tour.slug}-${format}.png`;

  // Make the link as soon as the visitor opens this view.
  useEffect(() => {
    void shareLink.ensure(MENU_CHALLENGE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareLink.ensure]);

  const run = async (channel: string, action: () => Promise<string | void> | string | void) => {
    if (!link) {
      return;
    }

    setIsBusy(true);
    setNote("");
    try {
      const result = await action();
      trackPrecap("share", tour.code, { channel });
      if (result) {
        setNote(result);
      }
    } catch (error) {
      // A closed share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setNote("That didn't work here. Try saving the picture instead.");
      }
    } finally {
      setIsBusy(false);
    }
  };

  const withLink = `${text} ${link?.url ?? ""}`.trim();
  const channels: Array<{ id: string; label: string; className: string; glyph: string; onClick: () => void }> = link
    ? [
        {
          id: "instagram",
          label: "Instagram",
          className: "instagram",
          glyph: "Ig",
          onClick: () =>
            void run("instagram", async () =>
              (await shareImage(link.images[format], fileName, text)) === "saved"
                ? "Picture saved. Add it to your Instagram story or post."
                : undefined,
            ),
        },
        {
          id: "facebook",
          label: "Facebook",
          className: "facebook",
          glyph: "f",
          onClick: () => void run("facebook", () => openWindow(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link.url)}`)),
        },
        {
          id: "tiktok",
          label: "TikTok",
          className: "tiktok",
          glyph: "Tt",
          onClick: () =>
            void run("tiktok", async () =>
              (await shareImage(link.images[format], fileName, text)) === "saved"
                ? "Picture saved. Add it to a TikTok photo post."
                : undefined,
            ),
        },
        {
          id: "x",
          label: "X",
          className: "x",
          glyph: "X",
          onClick: () => void run("x", () => openWindow(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link.url)}`)),
        },
        {
          id: "pinterest",
          label: "Pinterest",
          className: "pinterest",
          glyph: "P",
          onClick: () =>
            void run("pinterest", () =>
              openWindow(
                `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(link.url)}&media=${encodeURIComponent(link.images.pin)}&description=${encodeURIComponent(text)}`,
              ),
            ),
        },
        {
          id: "whatsapp",
          label: "WhatsApp",
          className: "whatsapp",
          glyph: "Wa",
          onClick: () => void run("whatsapp", () => openWindow(`https://wa.me/?text=${encodeURIComponent(withLink)}`)),
        },
        {
          id: "link",
          label: "Copy link",
          className: "link",
          glyph: "",
          onClick: () =>
            void run("link", async () => {
              await navigator.clipboard.writeText(link.url);
              return "Link copied.";
            }),
        },
        {
          id: "download",
          label: "Save picture",
          className: "download",
          glyph: "",
          onClick: () => void run("download", async () => (await downloadImage(link.images[format], fileName), "Picture saved.")),
        },
      ]
    : [];

  return (
    <div className="precap__sheet-body">
      <div className="precap__formats" role="tablist" aria-label="Picture shape">
        {FORMATS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={format === entry.id}
            onClick={() => setFormat(entry.id)}
          >
            {entry.label}
            <small>{entry.ratio}</small>
          </button>
        ))}
      </div>
      <div className={`precap__sharepic precap__sharepic--${format}`}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={`${caption} Your trip as a ${format}`} />
        ) : (
          <span>{shareLink.error || "Making your picture…"}</span>
        )}
      </div>
      {challenge?.enabled && !link ? challenge.render({ id: MENU_CHALLENGE, action: "precap_share" }) : null}
      <label className="precap__visually-hidden" htmlFor="precap-share-caption">
        Caption
      </label>
      <textarea id="precap-share-caption" rows={2} maxLength={280} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="precap__channels">
        {channels.map((channel) => (
          <button key={channel.id} type="button" disabled={isBusy} onClick={channel.onClick}>
            <i className={`precap__channel precap__channel--${channel.className}`} aria-hidden="true">
              {channel.id === "link" ? <LinkIcon /> : channel.id === "download" ? <ArrowDownTrayIcon /> : channel.glyph}
            </i>
            {channel.label}
          </button>
        ))}
      </div>
      <p className="precap__cap" role="status">
        {note || "Anyone with the link can play your trip as it is today."}
      </p>
    </div>
  );
};

/** A quote request: the trip as chosen, plus how and when to reach the visitor. */
export const PrecapQuoteForm = ({ tour, answers, selected, favourites, shareLink, onDone }: TripProps & {
  shareLink: ShareLinkState;
  onDone: () => void;
}) => {
  const { saveTrip, challenge, operator } = usePrecapIntegrations();
  const idBase = useId();
  const departures = (departuresInMonth(tour, answers.month).length ? departuresInMonth(tour, answers.month) : tour.departures).slice(0, 12);
  const [departure, setDeparture] = useState("0");
  const [travellers, setTravellers] = useState(answers.who === "solo" ? "1" : answers.who === "couple" ? "2" : "4");
  const [name, setName] = useState(answers.name);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<"email" | "phone" | "whatsapp">("email");
  const [notes, setNotes] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const price = estimatePrice(tour, answers, selected);
  const chosen = departures[Number(departure)];
  const extras = selected.map((id) => findExcursion(tour, id)?.name).filter(Boolean) as string[];
  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);
  const isChallenged = Boolean(challenge?.enabled);
  const when = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  };
  const needsPhone = method !== "email";

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!saveTrip || !EMAIL.test(email.trim()) || (needsPhone && !phone.trim())) {
      setState("error");
      return;
    }

    if (isChallenged && !challenge?.getToken(QUOTE_CHALLENGE)) {
      setState("error");
      return;
    }

    setState("sending");
    const link = shareLink.link ?? (isChallenged ? null : await shareLink.ensure(QUOTE_CHALLENGE));
    const trip: PrecapSavedTrip = {
      request: "quote",
      email: email.trim(),
      first_name: name.trim(),
      phone: phone.trim(),
      contact_method: method,
      notes: notes.trim(),
      marketing_consent: "no",
      tour: tour.name,
      tour_code: tour.code,
      page: tour.path,
      month: monthLabel(answers.month),
      departure: chosen ? `${when(chosen.start)} to ${when(chosen.end)}, from ${formatPrice(chosen.price)}` : "",
      hotels: upgrade ? upgrade.name : "Standard, included",
      travellers: `${travellers} (${answers.who})`,
      extras: extras.join(", "),
      favourite_photos: favourites.map((photo) => photoCaption(tour, photo)).join("; "),
      estimate_per_person: formatPrice(price.total),
      estimate_value: price.total,
      share_url: link?.url,
    };
    const ok = await saveTrip(trip, QUOTE_CHALLENGE).catch(() => false);
    if (isChallenged) {
      challenge?.reset(QUOTE_CHALLENGE);
    }

    setState(ok ? "sent" : "error");
    if (ok) {
      trackPrecap("quote", tour.code, { month: answers.month, travellers: Number(travellers), contact: method });
    }
  };

  if (state === "sent") {
    return (
      <div className="precap__sheet-body">
        <p className="precap__ok" role="status">
          Thanks{name.trim() ? `, ${name.trim()}` : ""}. {operator ?? "We"} will get back to you{method === "email" ? " by email" : method === "phone" ? " by phone" : " on WhatsApp"} with a quote for this trip.
        </p>
        <button type="button" className="precap__btn precap__btn--cta precap__btn--block" onClick={onDone}>
          Back to my trip
        </button>
      </div>
    );
  }

  return (
    <form className="precap__sheet-body precap__quote" onSubmit={submit} noValidate>
      <div className="precap__quote-trip">
        <b>{tour.name}</b>
        <small>
          {monthLabel(answers.month)} · {headline(tour, answers).focus}
        </small>
        {extras.length || upgrade ? <small>{[...extras, upgrade?.name].filter(Boolean).join(", ")}</small> : null}
        <strong>Estimate {formatPrice(price.total)} pp</strong>
      </div>

      <label htmlFor={`${idBase}-dep`}>Departure</label>
      <select id={`${idBase}-dep`} value={departure} onChange={(event) => setDeparture(event.target.value)}>
        {departures.length === 0 ? <option value="0">Flexible: tell me what's available</option> : null}
        {departures.map((entry, index) => (
          <option key={entry.start} value={index}>
            {`${when(entry.start)} to ${when(entry.end)}, from ${formatPrice(entry.price)}`}
          </option>
        ))}
      </select>

      <div className="precap__quote-pair">
        <div>
          <label htmlFor={`${idBase}-n`}>Travellers</label>
          <select id={`${idBase}-n`} value={travellers} onChange={(event) => setTravellers(event.target.value)}>
            {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((count) => (
              <option key={count}>{count}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idBase}-name`}>First name</label>
          <input id={`${idBase}-name`} type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
        </div>
      </div>

      <label htmlFor={`${idBase}-email`}>Email</label>
      <input id={`${idBase}-email`} type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />

      <label htmlFor={`${idBase}-phone`}>
        Phone {needsPhone ? null : <small>optional</small>}
      </label>
      <input id={`${idBase}-phone`} type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />

      <span className="precap__quote-label" id={`${idBase}-how`}>
        Best way to reach you
      </span>
      <div className="precap__formats" role="radiogroup" aria-labelledby={`${idBase}-how`}>
        {(["email", "phone", "whatsapp"] as const).map((entry) => (
          <button key={entry} type="button" role="radio" aria-checked={method === entry} onClick={() => setMethod(entry)}>
            {entry === "whatsapp" ? "WhatsApp" : entry[0].toUpperCase() + entry.slice(1)}
          </button>
        ))}
      </div>

      <label htmlFor={`${idBase}-notes`}>
        Anything else? <small>optional</small>
      </label>
      <textarea id={`${idBase}-notes`} rows={2} maxLength={600} placeholder="e.g. flying from Manchester, a birthday on the trip" value={notes} onChange={(event) => setNotes(event.target.value)} />

      {isChallenged ? challenge?.render({ id: QUOTE_CHALLENGE, action: "precap_quote" }) : null}
      {state === "error" ? (
        <p className="precap__error" role="alert">
          {needsPhone && !phone.trim()
            ? "Add a phone number so we can reach you."
            : !EMAIL.test(email.trim())
              ? "Add a valid email address."
              : `That didn't send. Please try again, or call ${tour.contact.phone}.`}
        </p>
      ) : null}
      <button type="submit" className="precap__btn precap__btn--cta precap__btn--block" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Request my quote"}
      </button>
      <small className="precap__cap">We use these details only to answer your request. It's an estimate until we confirm it.</small>
    </form>
  );
};

const TITLES: Record<ShareView, string> = {
  menu: "Share your trip",
  email: "Email it to friends",
  social: "Share on social",
  quote: "Get a quote",
  preview: "What your friends get",
};

/** The sheet that slides up over the story: email, social pictures, a quote. */
export const PrecapShare = ({ tour, answers, selected, favourites, view, draft, shareLink, onView }: PrecapShareProps) => {
  const { saveTrip, challenge, operator } = usePrecapIntegrations();
  const isOpen = view !== null;
  const current = view ?? "menu";
  const sheetRef = useRef<HTMLElement | null>(null);
  const [lastOpenedMenu, setLastOpenedMenu] = useState(false);
  const title = current === "quote" && operator ? `Get a quote from ${operator}` : TITLES[current];
  const isRoot = current === "menu" || (current !== "preview" && !lastOpenedMenu);

  useEffect(() => {
    if (view === "menu") {
      setLastOpenedMenu(true);
    } else if (view === null) {
      setLastOpenedMenu(false);
    }
  }, [view]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => sheetRef.current?.querySelector<HTMLElement>("input, textarea, button")?.focus(), 350);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, current]);

  const trip = { tour, answers, selected, favourites };
  const goBack = () => onView(isRoot ? null : "menu");

  return (
    <section
      ref={sheetRef}
      className={`precap__sheet${isOpen ? " is-open" : ""}`}
      aria-label={title}
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <div className="precap__sheet-grab" aria-hidden="true" />
      <div className="precap__chat-head">
        {current !== "menu" ? (
          <button type="button" className="precap__chip" aria-label={isRoot ? "Close" : "Back"} onClick={goBack}>
            <ChevronLeftIcon aria-hidden="true" />
          </button>
        ) : null}
        <h3>{title}</h3>
        <button type="button" className="precap__chip" aria-label="Close" onClick={() => onView(null)}>
          <XMarkIcon aria-hidden="true" />
        </button>
      </div>

      {isOpen && current === "menu" ? (
        <div className="precap__sheet-body">
          <PrecapPostcard {...trip} operator={operator} compact />
          <div className="precap__menu">
            <button type="button" onClick={() => onView("email")}>
              <EnvelopeIcon aria-hidden="true" />
              <span>
                <b>Email it to friends</b>
                <small>Your postcard and a link to play your trip</small>
              </span>
            </button>
            <button type="button" onClick={() => onView("social")}>
              <PaperAirplaneIcon aria-hidden="true" />
              <span>
                <b>Share on social</b>
                <small>A story, post or pin, plus a link</small>
              </span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const link = await shareLink.ensure(MENU_CHALLENGE);
                if (link) {
                  await navigator.clipboard.writeText(link.url).catch(() => undefined);
                  trackPrecap("share", tour.code, { channel: "link" });
                }
              }}
            >
              <LinkIcon aria-hidden="true" />
              <span>
                <b>Copy link</b>
                <small>{shareLink.link?.url ?? "Anyone with it can play your trip"}</small>
              </span>
            </button>
            <button
              type="button"
              onClick={async () => {
                // Open the tab straight away so the browser allows it, then point it at the reel.
                const tab = window.open("", "_blank");
                const link = await shareLink.ensure(MENU_CHALLENGE);
                if (link && tab) {
                  tab.opener = null;
                  tab.location.href = link.reel;
                  trackPrecap("share", tour.code, { channel: "reel" });
                } else {
                  tab?.close();
                }
              }}
            >
              <PlayIcon aria-hidden="true" />
              <span>
                <b>Watch or download the reel</b>
                <small>A flat, self-playing version, as a video</small>
              </span>
            </button>
            {saveTrip ? (
              <button type="button" onClick={() => onView("quote")}>
                <PaperAirplaneIcon aria-hidden="true" />
                <span>
                  <b>Get a quote</b>
                  <small>{operator ? `From ${operator}, for this trip` : "For this trip"}</small>
                </span>
              </button>
            ) : null}
          </div>
          {challenge?.enabled && !shareLink.link ? challenge.render({ id: MENU_CHALLENGE, action: "precap_share" }) : null}
          {shareLink.error ? (
            <p className="precap__error" role="alert">
              {shareLink.error}
            </p>
          ) : null}
        </div>
      ) : null}
      {isOpen && current === "email" ? (
        <div className="precap__sheet-body">
          <PrecapFriendsForm {...trip} shareLink={shareLink} challengeId={SHEET_EMAIL_CHALLENGE} onDone={(next) => onView("preview", next)} />
        </div>
      ) : null}
      {isOpen && current === "preview" ? (
        <PreviewView {...trip} draft={draft} shareLink={shareLink} onBack={() => onView(null)} />
      ) : null}
      {isOpen && current === "social" ? <SocialView {...trip} shareLink={shareLink} /> : null}
      {isOpen && current === "quote" ? (
        <PrecapQuoteForm {...trip} shareLink={shareLink} onDone={() => onView(null)} />
      ) : null}
    </section>
  );
};
