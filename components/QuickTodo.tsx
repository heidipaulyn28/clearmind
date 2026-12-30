"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Item = {
  id: string;
  text: string;
  title: string | null;
  done: boolean;
  top_for: string | null;
  due_date: string | null;
  due_time: string | null;
};

const COLUMNS = "id,text,title,done,top_for,due_date,due_time";

function toYMD(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function label(item: Item) {
  return (item.title && item.title.trim()) || item.text;
}

function dueText(item: Item) {
  if (!item.due_date) return "";
  const [y, m, d] = item.due_date.split("-").map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  if (!item.due_time) return day;
  const [h, min] = item.due_time.split(":").map(Number);
  const time = new Date(2000, 0, 1, h, min).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${day} · ${time}`;
}

export default function QuickTodo() {
  const [supabase] = useState(() => createClient());
  const [today, setToday] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [newText, setNewText] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = toYMD(new Date());
    setToday(t);

    async function load() {
      const { data, error } = await supabase
        .from("brain_dumps")
        .select(COLUMNS)
        .eq("list", "todo")
        .eq("done", false)
        .in("status", ["not_started", "in_progress"])
        .order("created_at", { ascending: false })
        .limit(200);

      if (error) {
        setMessage(`I couldn't open your list: ${error.message}. Nothing is lost.`);
      } else {
        const sorted = [...(data as Item[])].sort((a, b) => {
          const aTop = a.top_for === t ? 0 : 1;
          const bTop = b.top_for === t ? 0 : 1;
          if (aTop !== bTop) return aTop - bTop;
          const aDue = a.due_date ?? "9999-99-99";
          const bDue = b.due_date ?? "9999-99-99";
          return aDue < bDue ? -1 : aDue > bDue ? 1 : 0;
        });
        setItems(sorted);
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function addItem() {
    const trimmed = newText.trim();
    if (trimmed === "") return;
    setMessage("");
    setAdding(true);

    const { data, error } = await supabase
      .from("brain_dumps")
      .insert({ text: trimmed.slice(0, 500), list: "todo" })
      .select(COLUMNS)
      .single();

    setAdding(false);

    if (error) {
      setMessage(`That wasn't saved: ${error.message}. It's still in the box.`);
      return;
    }
    setItems((prev) => [...prev, data as Item]);
    setNewText("");
  }

  async function toggle(item: Item) {
    setMessage("");
    const { error } = await supabase
      .from("brain_dumps")
      .update({ done: !item.done })
      .eq("id", item.id);
    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i))
    );
  }

  const topThree = items.filter((i) => i.top_for === today);
  const others = items.filter((i) => i.top_for !== today);
  const doneCount = items.filter((i) => i.done).length;

  function row(item: Item) {
    return (
      <li key={item.id}>
        <label className="flex items-start gap-4 rounded-2xl bg-cream-50 p-4">
          <input
            type="checkbox"
            checked={item.done}
            onChange={() => toggle(item)}
            className="mt-1 h-7 w-7 shrink-0 accent-sage-600"
          />
          <span className="min-w-0 flex-1">
            <span
              className={`block break-words text-lg ${
                item.done ? "text-cocoa-500 line-through" : ""
              }`}
            >
              {label(item)}
            </span>
            {dueText(item) && (
              <span className="block text-xs text-cocoa-500">{dueText(item)}</span>
            )}
          </span>
        </label>
      </li>
    );
  }

  return (
    <section className="rounded-3xl bg-pond-100 p-5 shadow-sm">
      <h1 className="text-2xl font-bold">Quick to-do ✅</h1>
      <p className="mt-1 text-sm text-cocoa-500">
        Just what you need to do. Tick things off as you go.
      </p>

      {message && (
        <p className="mt-3 rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      <div className="mt-4 flex gap-2">
        <input
          type="text"
          value={newText}
          maxLength={500}
          onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addItem();
          }}
          placeholder="Add a to-do"
          aria-label="Add a to-do"
          className="min-w-0 flex-1 rounded-full border-2 border-butter-300 bg-white px-4 py-3 focus:outline-none focus:border-sage-600"
        />
        <button
          onClick={addItem}
          disabled={newText.trim() === "" || adding}
          className="shrink-0 rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
        >
          Add
        </button>
      </div>

      {loading || today === "" ? (
        <p className="mt-4 text-cocoa-500">Opening your list... 🌱</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-cocoa-500">
          Nothing to do right now. Enjoy the quiet. 🌸
        </p>
      ) : (
        <>
          {topThree.length > 0 && (
            <div className="mt-4">
              <h2 className="font-bold">Today&apos;s top 3 ⭐</h2>
              <ul className="mt-2 flex flex-col gap-2">{topThree.map(row)}</ul>
            </div>
          )}

          {others.length > 0 && (
            <div className="mt-4">
              {topThree.length > 0 && <h2 className="font-bold">Everything else</h2>}
              <ul className="mt-2 flex flex-col gap-2">{others.map(row)}</ul>
            </div>
          )}

          {doneCount > 0 && (
            <p className="mt-3 text-sm text-cocoa-500">
              {doneCount} done just now 🌱 (untick to undo)
            </p>
          )}
        </>
      )}
    </section>
  );
}