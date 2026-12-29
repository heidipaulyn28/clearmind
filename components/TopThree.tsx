"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Item = {
  id: string;
  text: string;
  title: string | null;
  done: boolean;
  top_for: string | null;
};

// Today's date in YOUR time zone, like 2026-12-27.
function localToday() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function label(item: Item) {
  const t = (item.title && item.title.trim()) || item.text;
  return t.length > 70 ? t.slice(0, 67) + "..." : t;
}

const COLUMNS = "id,text,title,done,top_for";

export default function TopThree() {
  const [supabase] = useState(() => createClient());
  const [today, setToday] = useState("");
  const [top, setTop] = useState<Item[]>([]);
  const [choices, setChoices] = useState<Item[]>([]);
  const [picked, setPicked] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(
    async (day: string) => {
      const [topResult, todoResult] = await Promise.all([
        supabase
          .from("brain_dumps")
          .select(COLUMNS)
          .eq("top_for", day)
          .order("created_at", { ascending: true }),
        supabase
          .from("brain_dumps")
          .select(COLUMNS)
          .eq("list", "todo")
          .eq("done", false).in("status", ["not_started", "in_progress"]).in("status", ["not_started", "in_progress"])
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (topResult.error || todoResult.error) {
        setMessage(
          `I couldn't load your top 3: ${(topResult.error ?? todoResult.error)?.message}. Your thoughts are safe.`
        );
        setLoading(false);
        return;
      }

      setMessage("");
      setTop(topResult.data as Item[]);
      setChoices(
        (todoResult.data as Item[]).filter((i) => i.top_for !== day)
      );
      setLoading(false);
    },
    [supabase]
  );

  useEffect(() => {
    const day = localToday();
    setToday(day);
    load(day);
  }, [load]);

  async function addToTop() {
    if (!picked || top.length >= 3) return;
    const { error } = await supabase
      .from("brain_dumps")
      .update({ top_for: today })
      .eq("id", picked);
    if (error) {
      setMessage(`I couldn't add that: ${error.message}`);
      return;
    }
    setPicked("");
    await load(today);
  }

  async function removeFromTop(id: string) {
    const { error } = await supabase
      .from("brain_dumps")
      .update({ top_for: null })
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't remove that: ${error.message}`);
      return;
    }
    await load(today);
  }

  async function toggleDone(item: Item) {
    const { error } = await supabase
      .from("brain_dumps")
      .update({ done: !item.done })
      .eq("id", item.id);
    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    setTop((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i))
    );
  }

  const doneCount = top.filter((i) => i.done).length;

  return (
    <section className="rounded-3xl bg-blush-100 p-5 shadow-sm">
      <h2 className="text-xl font-bold">Today&apos;s top 3 ⭐</h2>
      <p className="mt-1 text-sm text-cocoa-500">
        Pick up to three things that matter most today. Anything else can wait.
      </p>

      {message && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
      )}

      {loading ? (
        <p className="mt-3 text-cocoa-500">Opening your day... 🌱</p>
      ) : (
        <>
          {top.length === 0 ? (
            <p className="mt-3 text-cocoa-500">
              Nothing picked yet. Choose from your To-Do list below. 🌸
            </p>
          ) : (
            <>
              <ul className="mt-3 flex flex-col gap-2">
                {top.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-2xl bg-cream-50 p-3"
                  >
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => toggleDone(item)}
                      aria-label="Mark as done"
                      className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
                    />
                    <span
                      className={`flex-1 ${
                        item.done ? "text-cocoa-500 line-through" : ""
                      }`}
                    >
                      {label(item)}
                    </span>
                    <button
                      onClick={() => removeFromTop(item.id)}
                      className="shrink-0 rounded-full bg-blush-100 px-3 py-1 text-xs"
                    >
                      Not today
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-cocoa-500">
                {doneCount} of {top.length} done 🌱
              </p>
            </>
          )}

          {top.length < 3 && choices.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <select
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
                aria-label="Choose a to-do for today"
                className="min-w-0 max-w-full flex-1 rounded-full bg-cream-50 px-3 py-2 text-sm"
              >
                <option value="">Choose from your To-Do list…</option>
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {label(c)}
                  </option>
                ))}
              </select>
              <button
                onClick={addToTop}
                disabled={!picked}
                className="rounded-full bg-sage-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                Add
              </button>
            </div>
          )}

          {top.length < 3 && choices.length === 0 && (
            <p className="mt-4 text-sm text-cocoa-500">
              No open to-dos to choose from. Move a thought to the ✅ To-Do tab
              and it will show up here.
            </p>
          )}

          {top.length >= 3 && (
            <p className="mt-4 text-sm text-cocoa-500">
              That&apos;s your three for today. 🌸
            </p>
          )}
        </>
      )}
    </section>
  );
}