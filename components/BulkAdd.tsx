"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ListName = "inbox" | "todo" | "plan" | "remember";

const LISTS: { key: ListName; label: string; emoji: string }[] = [
  { key: "inbox", label: "Inbox (sort it later)", emoji: "📥" },
  { key: "todo", label: "To-Do", emoji: "✅" },
  { key: "plan", label: "To Plan", emoji: "🗓️" },
  { key: "remember", label: "To Remember", emoji: "💭" },
];

const MAX_ITEMS = 100;
const MAX_LENGTH = 500;

// Bullets, dashes, numbers and checkboxes at the start of a line.
const MARKER = /^\s*(?:[•·▪◦‣☐☑✓✔]\s*|[-*–—]\s+|\d{1,3}[.)]\s+|\[[ xX]?\]\s*)/;

function splitList(raw: string) {
  const seen = new Set<string>();
  const items: string[] = [];
  let repeats = 0;

  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.replace(MARKER, "").trim();
    if (cleaned === "") continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) {
      repeats++;
      continue;
    }
    seen.add(key);
    items.push(cleaned.slice(0, MAX_LENGTH));
  }
  return { items, repeats };
}

export default function BulkAdd() {
  const [supabase] = useState(() => createClient());

  const [raw, setRaw] = useState("");
  const [items, setItems] = useState<string[] | null>(null);
  const [list, setList] = useState<ListName>("inbox");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [savedCount, setSavedCount] = useState(0);

  function preview() {
    setMessage("");
    setSavedCount(0);
    const { items: found, repeats } = splitList(raw);

    if (found.length === 0) {
      setMessage("I couldn't find any lines to add. Paste a list first. 🌱");
      return;
    }

    const notes: string[] = [];
    if (found.length > MAX_ITEMS) {
      notes.push(`I'll add the first ${MAX_ITEMS}. You can paste the rest afterwards.`);
    }
    if (repeats > 0) {
      notes.push(`${repeats} repeated line${repeats === 1 ? " was" : "s were"} skipped.`);
    }
    setMessage(notes.join(" "));
    setItems(found.slice(0, MAX_ITEMS));
  }

  function changeItem(index: number, value: string) {
    setItems((prev) =>
      prev ? prev.map((item, i) => (i === index ? value : item)) : prev
    );
  }

  function removeItem(index: number) {
    setItems((prev) => (prev ? prev.filter((_, i) => i !== index) : prev));
  }

  async function save() {
    if (!items) return;
    const cleaned = items
      .map((item) => item.trim().slice(0, MAX_LENGTH))
      .filter((item) => item !== "");
    if (cleaned.length === 0) {
      setMessage("There's nothing left to save. 🌱");
      return;
    }

    setSaving(true);
    setMessage("");

    // The first line you pasted stays on top, like you wrote it.
    const now = Date.now();
    const rows = cleaned.map((text, i) => ({
      text,
      list,
      created_at: new Date(now - i * 1000).toISOString(),
    }));

    const { error } = await supabase.from("brain_dumps").insert(rows);
    setSaving(false);

    if (error) {
      setMessage(
        `That wasn't saved: ${error.message}. Your list is still here, so nothing is lost.`
      );
      return;
    }

    setSavedCount(cleaned.length);
    setItems(null);
    setRaw("");
  }

  return (
    <details className="rounded-3xl bg-pond-100 p-5 shadow-sm">
      <summary className="cursor-pointer text-lg font-bold">
        Paste a list 📋
      </summary>

      <p className="mt-2 text-sm text-cocoa-500">
        Paste many things at once. Each line, bullet or number becomes its own
        thought. Nothing is saved until you check the preview.
      </p>

      {savedCount > 0 && (
        <div className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">
          <p>
            Saved {savedCount} thought{savedCount === 1 ? "" : "s"}. 🌸
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 rounded-full bg-sage-600 px-4 py-1 font-bold text-white"
          >
            Show them in my lists
          </button>
        </div>
      )}

      {message && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
      )}

      {items === null ? (
        <>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={6}
            placeholder={"• buy clay\n• finish research paper\n• try baking cookies"}
            aria-label="Paste your list"
            className="mt-3 w-full resize-y rounded-2xl border-2 border-butter-300 bg-cream-50 p-4 focus:outline-none focus:border-sage-600"
          />
          <button
            onClick={preview}
            disabled={raw.trim() === ""}
            className="mt-3 rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
          >
            Split into a list
          </button>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm font-bold">
            {items.length} thought{items.length === 1 ? "" : "s"} ready to save
          </p>
          <ul className="mt-2 flex max-h-96 flex-col gap-2 overflow-y-auto">
            {items.map((item, index) => (
              <li key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  value={item}
                  maxLength={MAX_LENGTH}
                  onChange={(e) => changeItem(index, e.target.value)}
                  aria-label={`Thought ${index + 1}`}
                  className="min-w-0 flex-1 rounded-2xl border-2 border-butter-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-sage-600"
                />
                <button
                  onClick={() => removeItem(index)}
                  aria-label="Remove this line"
                  className="shrink-0 rounded-full bg-blush-100 px-3 py-2 text-xs"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>

          <label className="mt-3 block text-sm text-cocoa-500">
            Put them in:{" "}
            <select
              value={list}
              onChange={(e) => setList(e.target.value as ListName)}
              className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
            >
              {LISTS.map((l) => (
                <option key={l.key} value={l.key}>
                  {l.emoji} {l.label}
                </option>
              ))}
            </select>
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={save}
              disabled={saving || items.length === 0}
              className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
            >
              {saving ? "Saving..." : `Save ${items.length}`}
            </button>
            <button
              onClick={() => {
                setItems(null);
                setMessage("");
              }}
              disabled={saving}
              className="rounded-full bg-cream-50 px-6 py-3 font-bold"
            >
              Back
            </button>
          </div>
        </>
      )}
    </details>
  );
}