"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "What should I prioritize?",
  "What deadlines are coming up?",
  "What have I been postponing?",
  "Help me plan my week",
  "What can I do if I only have 20 minutes?",
  "Summarize my week",
  "Show me everything about school",
  "Find my pottery ideas",
];

function toYMD(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export default function AssistantChat() {
  const [supabase] = useState(() => createClient());

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");

  const [tasks, setTasks] = useState(true);
  const [goals, setGoals] = useState(true);
  const [habits, setHabits] = useState(true);
  const [notes, setNotes] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (trimmed === "" || thinking) return;

    setError("");
    const next: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setInput("");
    setThinking(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setError("Please sign in again, then try once more.");
        return;
      }

      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          today: toYMD(new Date()),
          scope: { tasks, goals, habits, notes },
          messages: next,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Something went wrong. Nothing was changed.");
        return;
      }

      setMessages([...next, { role: "assistant", content: String(result.reply) }]);
    } catch {
      setError("I couldn't reach the helper. Check your internet and try again.");
    } finally {
      setThinking(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  const nothingSelected = !tasks && !goals && !habits && !notes;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-lavender-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">Ask your assistant 💬</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          Ask about what you&apos;ve saved. I can look and suggest, but I never
          change anything. You decide.
        </p>

        <div className="mt-3 rounded-2xl bg-cream-50 p-3">
          <p className="text-sm font-bold">What can I look at?</p>
          <div className="mt-2 flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={tasks}
                onChange={(e) => setTasks(e.target.checked)}
                className="h-5 w-5 accent-sage-600"
              />
              Thoughts, tasks and focus time
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={goals}
                onChange={(e) => setGoals(e.target.checked)}
                className="h-5 w-5 accent-sage-600"
              />
              Goals and bucket list
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={habits}
                onChange={(e) => setHabits(e.target.checked)}
                className="h-5 w-5 accent-sage-600"
              />
              Habits
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notes}
                onChange={(e) => setNotes(e.target.checked)}
                className="h-5 w-5 accent-sage-600"
              />
              Notepad notes
            </label>
          </div>
          <p className="mt-2 text-xs text-cocoa-500">
            Your private journal is never included. What you tick is sent to
            Google&apos;s Gemini to answer each question. This chat isn&apos;t
            saved anywhere.
          </p>
        </div>
      </section>

      {messages.length === 0 && (
        <section className="rounded-3xl bg-cream-50 p-4 shadow-sm">
          <p className="text-sm font-bold">Try asking:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                disabled={thinking || nothingSelected}
                className="rounded-full bg-butter-100 px-4 py-2 text-left text-sm font-bold disabled:opacity-40"
              >
                {s}
              </button>
            ))}
          </div>
        </section>
      )}

      {messages.length > 0 && (
        <section className="flex flex-col gap-3" aria-live="polite">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-[90%] whitespace-pre-wrap break-words rounded-3xl px-4 py-3 text-sm ${
                m.role === "user"
                  ? "ml-auto bg-sage-100"
                  : "mr-auto bg-cream-50 shadow-sm"
              }`}
            >
              {m.content}
            </div>
          ))}
          {thinking && (
            <div className="mr-auto rounded-3xl bg-cream-50 px-4 py-3 text-sm shadow-sm">
              Thinking... 🌸
            </div>
          )}
        </section>
      )}

      {error && <p className="rounded-2xl bg-blush-100 p-3 text-sm">{error}</p>}

      <div className="flex flex-col gap-2 rounded-3xl bg-butter-100 p-4 shadow-sm">
        {nothingSelected && (
          <p className="text-xs text-cocoa-500">
            Tick at least one box above so I have something to look at.
          </p>
        )}
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={1000}
          placeholder="Ask me anything about what you've saved"
          aria-label="Your question"
          className="w-full resize-none rounded-2xl border-2 border-butter-300 bg-cream-50 p-3 focus:outline-none focus:border-sage-600"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => send(input)}
            disabled={input.trim() === "" || thinking || nothingSelected}
            className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
          >
            Send
          </button>
          {messages.length > 0 && (
            <button
              onClick={() => {
                setMessages([]);
                setError("");
              }}
              disabled={thinking}
              className="rounded-full bg-cream-50 px-5 py-3 font-bold disabled:opacity-40"
            >
              Clear chat
            </button>
          )}
        </div>
        <p className="text-xs text-cocoa-500">
          I can make mistakes, so double-check anything important.
        </p>
      </div>
      <div ref={endRef} />
    </div>
  );
}