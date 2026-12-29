"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Item = {
  id: string;
  text: string;
  title: string | null;
  due_date: string;
  due_time: string | null;
  done: boolean;
  status: string;
  priority: string | null;
};

type View = "month" | "week" | "day";

const COLUMNS = "id,text,title,due_date,due_time,done,status,priority";

const DOT: Record<string, string> = {
  urgent: "bg-blush-300",
  high: "bg-butter-300",
  medium: "bg-pond-300",
  low: "bg-sage-300",
  someday: "bg-lavender-300",
  none: "bg-cocoa-500",
};

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toYMD(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseYMD(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(s: string, days: number) {
  const d = parseYMD(s);
  return toYMD(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

function addMonths(s: string, months: number) {
  const d = parseYMD(s);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return toYMD(
    new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last))
  );
}

function startOfWeek(s: string) {
  return addDays(s, -parseYMD(s).getDay());
}

function prettyDay(s: string) {
  return parseYMD(s).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function prettyTime(time: string | null) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function label(item: Item) {
  const t = (item.title && item.title.trim()) || item.text;
  return t.length > 80 ? t.slice(0, 77) + "..." : t;
}

export default function CalendarView() {
  const [supabase] = useState(() => createClient());
  const [today, setToday] = useState("");
  const [focus, setFocus] = useState("");
  const [view, setView] = useState<View>("month");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const [newText, setNewText] = useState("");
  const [newTime, setNewTime] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("brain_dumps")
      .select(COLUMNS)
      .not("due_date", "is", null)
      .neq("status", "cancelled")
      .order("due_date", { ascending: true })
      .order("due_time", { ascending: true, nullsFirst: false })
      .limit(1000);

    if (error) {
      setMessage(`I couldn't open your calendar: ${error.message}. Your thoughts are safe.`);
      setLoading(false);
      return;
    }
    setMessage("");
    setItems(data as Item[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const t = toYMD(new Date());
    setToday(t);
    setFocus(t);
    load();
  }, [load]);

  function itemsOn(date: string) {
    return items.filter((i) => i.due_date === date);
  }

  async function toggleDone(item: Item) {
    setMessage("");
    const { error } = await supabase
      .from("brain_dumps")
      .update({ done: !item.done })
      .eq("id", item.id);
    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    await load();
  }

  async function changeDate(id: string, date: string | null) {
    setMessage("");
    const changes: { due_date: string | null; due_time?: null } = {
      due_date: date,
    };
    if (date === null) changes.due_time = null;
    const { error } = await supabase
      .from("brain_dumps")
      .update(changes)
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't save that date: ${error.message}`);
      return;
    }
    await load();
  }

  async function addForDay() {
    const trimmed = newText.trim();
    if (trimmed === "" || focus === "") return;
    setMessage("");
    const { error } = await supabase.from("brain_dumps").insert({
      text: trimmed,
      list: "todo",
      due_date: focus,
      due_time: newTime || null,
    });
    if (error) {
      setMessage(`I couldn't add that: ${error.message}. It's still in the box.`);
      return;
    }
    setNewText("");
    setNewTime("");
    await load();
  }

  function go(direction: -1 | 1) {
    if (view === "month") setFocus(addMonths(focus, direction));
    else if (view === "week") setFocus(addDays(focus, 7 * direction));
    else setFocus(addDays(focus, direction));
  }

  function title() {
    if (view === "month") {
      return parseYMD(focus).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
    if (view === "week") {
      const start = startOfWeek(focus);
      const end = addDays(start, 6);
      const fmt = (s: string) =>
        parseYMD(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      return `${fmt(start)} – ${fmt(end)}`;
    }
    return prettyDay(focus);
  }

  function dayPanel(date: string, showAdd: boolean) {
    const dayItems = itemsOn(date);
    return (
      <div key={date} className="rounded-2xl bg-cream-50 p-4">
        <button
          onClick={() => setFocus(date)}
          className={`text-left font-bold ${date === today ? "underline" : ""}`}
        >
          {prettyDay(date)}
          {date === today ? " · today" : ""}
        </button>

        {dayItems.length === 0 ? (
          <p className="mt-2 text-sm text-cocoa-500">
            Nothing planned. A free day is a good day. 🌸
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {dayItems.map((item) => (
              <li key={item.id} className="rounded-2xl bg-white p-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => toggleDone(item)}
                    aria-label="Mark as done"
                    className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
                  />
                  <div className="min-w-0 flex-1">
                    <p className={item.done ? "text-cocoa-500 line-through" : ""}>
                      {label(item)}
                    </p>
                    <p className="text-xs text-cocoa-500">
                      {item.due_time ? prettyTime(item.due_time) : "Any time"}
                      {item.status === "postponed" && " · 🌙 Postponed"}
                      {item.status === "in_progress" && " · 🌿 In progress"}
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => changeDate(item.id, addDays(today, 1))}
                    className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold"
                  >
                    Move to tomorrow
                  </button>
                  <label className="text-xs text-cocoa-500">
                    New date:{" "}
                    <input
                      type="date"
                      value={item.due_date}
                      onChange={(e) =>
                        e.target.value && changeDate(item.id, e.target.value)
                      }
                      className="rounded-full bg-lavender-100 px-2 py-1 text-xs text-cocoa-700"
                    />
                  </label>
                  <button
                    onClick={() => changeDate(item.id, null)}
                    className="rounded-full bg-blush-100 px-3 py-1 text-xs font-bold"
                  >
                    Clear date
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {showAdd && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Add something for this day"
              aria-label="Add something for this day"
              maxLength={300}
              className="min-w-0 flex-1 rounded-full border-2 border-butter-300 bg-white px-4 py-2 text-sm focus:outline-none focus:border-sage-600"
            />
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              aria-label="Time (optional)"
              className="rounded-full bg-white px-3 py-2 text-sm"
            />
            <button
              onClick={addForDay}
              disabled={newText.trim() === ""}
              className="rounded-full bg-sage-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        )}
      </div>
    );
  }

  function monthGrid() {
    const [fy, fm] = focus.split("-").map(Number);
    const firstDow = new Date(fy, fm - 1, 1).getDay();
    const daysInMonth = new Date(fy, fm, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(`${fy}-${pad(fm)}-${pad(d)}`);

    return (
      <div className="mt-4">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-cocoa-500">
          {WEEKDAYS.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((date, index) => {
            if (!date) return <div key={`blank-${index}`} />;
            const dayItems = itemsOn(date);
            const isFocus = date === focus;
            const isToday = date === today;
            return (
              <button
                key={date}
                onClick={() => setFocus(date)}
                aria-label={`${prettyDay(date)}, ${dayItems.length} planned`}
                aria-pressed={isFocus}
                className={`flex min-h-14 flex-col items-center rounded-2xl p-1 text-sm ${
                  isToday ? "bg-butter-100" : "bg-cream-50"
                } ${isFocus ? "ring-2 ring-sage-600" : ""}`}
              >
                <span className={isToday ? "font-bold" : ""}>
                  {Number(date.slice(8))}
                </span>
                <span className="mt-1 flex flex-wrap justify-center gap-0.5">
                  {dayItems.slice(0, 3).map((item) => (
                    <span
                      key={item.id}
                      className={`h-2 w-2 rounded-full ${
                        DOT[item.priority ?? "none"] ?? DOT.none
                      } ${item.done ? "opacity-40" : ""}`}
                    />
                  ))}
                </span>
                {dayItems.length > 3 && (
                  <span className="text-[10px] text-cocoa-500">
                    +{dayItems.length - 3}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-3xl bg-pond-100 p-5 shadow-sm">
      <h1 className="text-2xl font-bold">My calendar 🗓️</h1>
      <p className="mt-1 text-sm text-cocoa-500">
        Tasks with a date appear here. Plans can change, and any date can be
        moved.
      </p>

      {message && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
      )}

      {loading || focus === "" ? (
        <p className="mt-4 text-cocoa-500">Opening your calendar... 🌱</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {(["month", "week", "day"] as View[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-4 py-2 text-sm font-bold ${
                  view === v ? "bg-sage-600 text-white" : "bg-cream-50"
                }`}
              >
                {v === "month" ? "Month" : v === "week" ? "Week" : "Day"}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              onClick={() => go(-1)}
              aria-label="Previous"
              className="rounded-full bg-cream-50 px-4 py-2 font-bold"
            >
              ◀
            </button>
            <div className="text-center">
              <p className="font-bold">{title()}</p>
              <button
                onClick={() => setFocus(today)}
                className="text-xs underline"
              >
                Go to today
              </button>
            </div>
            <button
              onClick={() => go(1)}
              aria-label="Next"
              className="rounded-full bg-cream-50 px-4 py-2 font-bold"
            >
              ▶
            </button>
          </div>

          {view === "month" && (
            <>
              {monthGrid()}
              <div className="mt-4">{dayPanel(focus, true)}</div>
            </>
          )}

          {view === "week" && (
            <div className="mt-4 flex flex-col gap-3">
              {Array.from({ length: 7 }, (_, i) =>
                addDays(startOfWeek(focus), i)
              ).map((date) => dayPanel(date, date === focus))}
            </div>
          )}

          {view === "day" && <div className="mt-4">{dayPanel(focus, true)}</div>}

          <p className="mt-4 text-xs text-cocoa-500">
            Dots show how many things are planned. Their colors match priorities:
            pink is urgent, yellow high, blue medium, green low and lavender
            someday.
          </p>
        </>
      )}
    </section>
  );
}