"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function HomeWrite() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save() {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    const { error } = await supabase.from("brain_dumps").insert({ text: clean, list: "inbox" });
    setBusy(false);
    if (error) {
      setMessage("Hmm, that did not save. Your words are still here, so you can try again.");
      return;
    }
    setText("");
    setMessage("Saved to your inbox. It is safe now.");
  }

  return (
    <section className="rounded-3xl border-2 border-sage-300 bg-white p-4 shadow-sm">
      <label htmlFor="home-write" className="mb-2 block text-base font-bold">
        What&apos;s on your mind today?
      </label>
      <textarea
        id="home-write"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder="Write anything. No need to sort it."
        className="w-full resize-none rounded-2xl border-2 border-cream-100 bg-cream-50 p-3 text-base"
      />
      <div className="mt-2 flex gap-2">
        <Link
          href="/voice"
          aria-label="Record a voice note"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-pond-100"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </Link>
        <button
          type="button"
          onClick={save}
          disabled={busy || !text.trim()}
          className="h-11 flex-1 rounded-full bg-sage-600 text-base font-bold text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save thought"}
        </button>
      </div>
      {message && <p className="mt-2 text-sm font-semibold">{message}</p>}
      <Link href="/inbox" className="mt-2 block text-sm font-bold underline">
        Open my inbox and organize
      </Link>
    </section>
  );
}