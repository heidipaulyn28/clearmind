"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const MAX_LENGTH = 5000;
const MAX_LINES = 100;
// Bullets, dashes, numbers and checkboxes at the start of a line.
const MARKER = /^\s*(?:[•·▪◦‣☐☑✓✔]\s*|[-*–—]\s+|\d{1,3}[.)]\s+|\[[ xX]?\]\s*)/;

export default function QuickWrite() {
  const [supabase] = useState(() => createClient());
  const [text, setText] = useState("");
  const [splitLines, setSplitLines] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    box.current?.focus();
  }, []);

  async function save() {
    const trimmed = text.trim();
    if (trimmed === "") return;
    setMessage("");
    setSaving(true);

    let items: string[];
    if (splitLines) {
      items = trimmed
        .split(/\r?\n/)
        .map((line) => line.replace(MARKER, "").trim())
        .filter((line) => line !== "")
        .slice(0, MAX_LINES)
        .map((line) => line.slice(0, MAX_LENGTH));
    } else {
      items = [trimmed.slice(0, MAX_LENGTH)];
    }

    if (items.length === 0) {
      setSaving(false);
      setMessage("I couldn't find anything to save. 🌱");
      return;
    }

    // The first line stays on top, like you wrote it.
    const now = Date.now();
    const rows = items.map((itemText, i) => ({
      text: itemText,
      list: "inbox",
      created_at: new Date(now - i * 1000).toISOString(),
    }));

    const { error } = await supabase.from("brain_dumps").insert(rows);
    setSaving(false);

    if (error) {
      setMessage(
        `That wasn't saved: ${error.message}. Your words are still here, so nothing is lost.`
      );
      return;
    }

    setSavedCount(items.length);
    setText("");
    box.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    }
  }

  return (
    <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
      <h1 className="text-2xl font-bold">Quick write ✍️</h1>
      <p className="mt-1 text-sm text-cocoa-500">
        Get it out of your head. It goes to your Inbox, and you can sort it
        later.
      </p>

      {savedCount > 0 && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm" role="status">
          Saved {savedCount} thought{savedCount === 1 ? "" : "s"} to your Inbox. 🌸
          Keep going if you like.
        </p>
      )}

      {message && (
        <p className="mt-3 rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      <textarea
        ref={box}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSavedCount(0);
        }}
        onKeyDown={onKeyDown}
        rows={8}
        maxLength={20000}
        placeholder="What's on your mind?"
        aria-label="What's on your mind?"
        className="mt-3 w-full resize-y rounded-2xl border-2 border-butter-300 bg-cream-50 p-4 text-base focus:outline-none focus:border-sage-600"
      />

      <label className="mt-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={splitLines}
          onChange={(e) => setSplitLines(e.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
        />
        <span>Make each line (or bullet) its own thought</span>
      </label>

      <button
        onClick={save}
        disabled={text.trim() === "" || saving}
        className="mt-4 w-full rounded-full bg-sage-600 px-6 py-4 text-lg font-bold text-white disabled:opacity-40"
      >
        {saving ? "Saving..." : "Save to my Inbox"}
      </button>
      <p className="mt-2 text-center text-xs text-cocoa-500">
        On a computer, Ctrl + Enter saves too.
      </p>
    </section>
  );
}