"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { PaperAirplaneIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { answerFromTour, chatSuggestions } from "../chat.ts";
import { trackPrecap } from "./client.ts";
import { usePrecapIntegrations } from "./context.ts";
// Types.
//
import type { PrecapAnswers, PrecapChatMessage, PrecapTour } from "../types.ts";
// Properties.
//
type PrecapChatProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  isOpen: boolean;
  onClose: () => void;
};

type ChatEntry = PrecapChatMessage & { id: number };

type ChatMode = "claude" | "rules" | null;
// API variables.
//
const DEFAULT_CHAT_ENDPOINT = "/api/precap/chat";
// Main variables.
//
const CHALLENGE_ID = "precap-chat";
const HISTORY_LENGTH = 8;
const MODE_LABELS: Record<Exclude<ChatMode, null>, string> = {
  claude: "Answered by Claude, from this tour's details only",
  rules: "Built-in answers from this tour's details",
};

export const PrecapChat = ({ tour, answers, isOpen, onClose }: PrecapChatProps) => {
  const { chatEndpoint = DEFAULT_CHAT_ENDPOINT, challenge } = usePrecapIntegrations();
  const inputId = useId();
  const counter = useRef(1);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 0,
      role: "assistant",
      text: `Hi, I can answer questions about this tour only: ${tour.name}. What would you like to know?`,
    },
  ]);
  const [input, setInput] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [mode, setMode] = useState<ChatMode>(null);
  const [pass, setPass] = useState<string | null>(null);
  const suggestions = chatSuggestions(tour);

  const updateMessage = (id: number, text: string) => {
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, text } : message)));
  };

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || isBusy) {
      return;
    }

    const history = messages.slice(1).slice(-HISTORY_LENGTH).map(({ role, text }) => ({ role, text }));
    const replyId = counter.current + 1;
    counter.current += 2;
    setMessages((current) => [
      ...current,
      { id: replyId - 1, role: "user", text: trimmed },
      { id: replyId, role: "assistant", text: "Thinking…" },
    ]);
    setIsBusy(true);
    trackPrecap("chat_question", tour.code);

    const token = challenge?.enabled && !pass ? challenge.getToken(CHALLENGE_ID) : "";

    try {
      const res = await fetch(chatEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: tour.slug, question: trimmed, history, month: answers.month, token, pass }),
      });

      if (!res.ok || !res.body) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        updateMessage(replyId, json?.error ?? answerFromTour(tour, trimmed, answers.month));
        if (res.status >= 500) {
          setMode("rules");
        }
        return;
      }

      const nextPass = res.headers.get("X-Precap-Chat-Pass");
      if (nextPass) {
        setPass(nextPass);
      }
      setMode(res.headers.get("X-Precap-Chat-Mode") === "claude" ? "claude" : "rules");

      // Stream the answer into its bubble as it arrives.
      //
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        text += decoder.decode(value, { stream: true });
        updateMessage(replyId, text);
      }
      updateMessage(replyId, text.trim() || answerFromTour(tour, trimmed, answers.month));
    } catch {
      setMode("rules");
      updateMessage(replyId, answerFromTour(tour, trimmed, answers.month));
    } finally {
      setIsBusy(false);
      if (token) {
        challenge?.reset(CHALLENGE_ID);
      }
    }
  };

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const timer = window.setTimeout(() => inputRef.current?.focus(), 350);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  return (
    <section
      className={`precap__chat${isOpen ? " is-open" : ""}`}
      aria-label="Ask about this tour"
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <div className="precap__chat-head">
        <div>
          <h3>Ask about this tour</h3>
          <small>{mode ? MODE_LABELS[mode] : "Answers use only this tour's details"}</small>
        </div>
        <button type="button" className="precap__chip" aria-label="Close the chat" onClick={onClose}>
          <XMarkIcon aria-hidden="true" />
        </button>
      </div>
      <div ref={listRef} className="precap__messages" aria-live="polite">
        {messages.map((message) => (
          <p
            key={message.id}
            className={`precap__message precap__message--${message.role === "user" ? "user" : "assistant"}`}
          >
            {message.text}
          </p>
        ))}
      </div>
      <div className="precap__suggestions">
        {suggestions.map((suggestion) => (
          <button key={suggestion} type="button" disabled={isBusy} onClick={() => void ask(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
      {challenge?.enabled && !pass
        ? challenge.render({ id: CHALLENGE_ID, action: "precap_chat", className: "precap__turnstile" })
        : null}
      <form
        className="precap__chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          const question = input;
          setInput("");
          void ask(question);
        }}
      >
        <label className="precap__visually-hidden" htmlFor={inputId}>
          Your question
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          maxLength={400}
          placeholder={suggestions[1] ? `e.g. ${suggestions[1]}` : "Ask a question"}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button type="submit" className="precap__btn precap__btn--icon" aria-label="Send" disabled={isBusy}>
          <PaperAirplaneIcon aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};
