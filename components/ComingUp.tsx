"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Item = {
  id: string;
  text: string;
  title: string | null;
  list: string;
  done: boolean;
  due_date: string | null;
  due_time: string | null;
  repeat_rule: string | null;
};

type Draft = {
  id: string;
  phrase: string;
  date: string;
  time: string;
  choices?: string[];
};

type Group = "past" | "today" | "tomorrow" | "week" | "later";

const COLUMNS = "id,text,title,list,done,due_date,due_time,repeat_rule";

const GROUPS: { key: Group; label: string }[] = [
  { key: "past", label: "Waiting for a new day 🌱" },
  { key: "today", label: "Today" },
  { key: "tomorrow", label: "Tomorrow" },
  { key: "week", label: "This week" },
  { key: "later", label: "Later" },
];

const REPEATS: { key: string; label: string }[] = [
  { key: "daily", label: "Every day" },
  { key: "weekdays", label: "Weekdays (Mon to Fri)" },
  { key: "weekly", label: "Every week" },
  { key: "monthly", label: "Every month" },
  { key: "yearly", label: "Every year" },
];

function repeatLabel(rule: string | null) {
  return REPEATS.find((r) => r.key === rule)?.label ?? "";
}

// Turns a Date into text like 2026-12-28 using YOUR time zone.
function toYMD(d: Date) {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function addDays(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  return toYMD(new Date(y, m - 1, d + days));
}

function groupOf(due: string, today: string): Group {
  if (due < today) return "past";
  if (due === today) return "today";
  if (due === addDays(today, 1)) return "tomorrow";
  if (due <= addDays(today, 7)) return "week";
  return "later";
}

function prettyDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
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

export default function ComingUp() {
  const [supabase] = useState(() => createClient());
  const [today, setToday] = useState("");
  const [dated, setDated] = useState<Item[]>([]);
  const [undated, setUndated] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // "Add a date" form
  const [pickedId, setPickedId] = useState("");
  const [pickedDate, setPickedDate] = useState("");
  const [pickedTime, setPickedTime] = useState("");
  const [pickedRepeat, setPickedRepeat] = useState("");

  // AI date finding
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [findMessage, setFindMessage] = useState("");

  const load = useCallback(async () => {
    const [datedResult, undatedResult] = await Promise.all([
      supabase
        .from("brain_dumps")
        .select(COLUMNS)
        .not("due_date", "is", null)
        .eq("done", false)
        .in("status", ["not_started", "in_progress"])
        .order("due_date", { ascending: true })
        .order("due_time", { ascending: true, nullsFirst: false }),
      supabase
        .from("brain_dumps")
        .select(COLUMNS)
        .is("due_date", null)
        .eq("done", false)
        .in("status", ["not_started", "in_progress"])
        .in("list", ["todo", "plan"])
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const failure = datedResult.error ?? undatedResult.error;
    if (failure) {
      setMessage(`I couldn't load your dates: ${failure.message}. Your thoughts are safe.`);
      setLoading(false);
      return;
    }

    setMessage("");
    setDated(datedResult.data as Item[]);
    setUndated(undatedResult.data as Item[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    setToday(toYMD(new Date()));
    load();
  }, [load]);

  async function changeDate(
    id: string,
    date: string | null,
    time?: string | null,
    repeat?: string | null
  ) {
    setMessage("");
    const changes: {
      due_date: string | null;
      due_time?: string | null;
      repeat_rule?: string | null;
    } = { due_date: date };
    if (time !== undefined) changes.due_time = time;
    if (repeat !== undefined) changes.repeat_rule = repeat;
    if (date === null) {
      changes.due_time = null;
      changes.repeat_rule = null;
    }

    const { error } = await supabase
      .from("brain_dumps")
      .update(changes)
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't save that date: ${error.message}`);
      return false;
    }
    await load();
    return true;
  }

  async function changeRepeat(id: string, rule: string) {
    setMessage("");
    const { error } = await supabase
      .from("brain_dumps")
      .update({ repeat_rule: rule === "" ? null : rule })
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't change that: ${error.message}`);
      return;
    }
    await load();
  }

  async function markDone(id: string) {
    setMessage("");
    const { error } = await supabase
      .from("brain_dumps")
      .update({ done: true })
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    // If it repeats, the next one is created for you. This reloads to show it.
    await load();
  }

  async function addDate() {
    if (!pickedId || !pickedDate) return;
    const ok = await changeDate(
      pickedId,
      pickedDate,
      pickedTime || null,
      pickedRepeat === "" ? null : pickedRepeat
    );
    if (ok) {
      setPickedId("");
      setPickedDate("");
      setPickedTime("");
      setPickedRepeat("");
    }
  }

  // ---------- FINDING DATES YOU WROTE ----------

  async function findDates() {
    setFindMessage("");
    setMessage("");
    const toCheck = undated.slice(0, 15);
    if (toCheck.length === 0) {
      setFindMessage("Everything already has a date, so there's nothing to look through. 🌸");
      return;
    }

    setFinding(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setFindMessage("Please sign in again, then try once more.");
        return;
      }

      const response = await fetch("/api/finddates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          today,
          thoughts: toCheck.map((t) => ({ id: t.id, text: t.text })),
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setFindMessage(result.error ?? "Something went wrong. Nothing was changed.");
        return;
      }

      const found: Draft[] = (result.results ?? []).map(
        (r: {
          id: string;
          phrase: string;
          date: string | null;
          time: string | null;
          choices?: string[];
        }) => ({
          id: r.id,
          phrase: r.phrase,
          date: r.date ?? "",
          time: r.time ?? "",
          choices: r.choices,
        })
      );

      setDrafts(found);
      setFindMessage(
        found.length === 0
          ? "I didn't find any dates that you wrote, so nothing changed. 🌱"
          : ""
      );
    } catch {
      setFindMessage(
        "I couldn't reach the helper. Check your internet and try again. Nothing was changed."
      );
    } finally {
      setFinding(false);
    }
  }

  function editDraft(id: string, changes: Partial<Draft>) {
    setDrafts((prev) =>
      prev ? prev.map((d) => (d.id === id ? { ...d, ...changes } : d)) : prev
    );
  }

  function skipDraft(id: string) {
    setDrafts((prev) => (prev ? prev.filter((d) => d.id !== id) : prev));
  }

  async function approveDraft(draft: Draft) {
    if (!draft.date) return;
    const ok = await changeDate(draft.id, draft.date, draft.time || null);
    if (ok) skipDraft(draft.id);
  }

  const byGroup = (key: Group) =>
    dated.filter((i) => i.due_date && groupOf(i.due_date, today) === key);

  return (
    <section className="rounded-3xl bg-pond-100 p-5 shadow-sm">
      <h2 className="text-xl font-bold">Coming up 🗓️</h2>
      <p className="mt-1 text-sm text-cocoa-500">
        Dates you choose appear here. Plans can change, and any date can be
        moved. When you finish a repeating task, the next one appears on its
        own.
      </p>

      {message && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
      )}

      {loading || today === "" ? (
        <p className="mt-3 text-cocoa-500">Opening your calendar... 🌱</p>
      ) : (
        <>
          {dated.length === 0 ? (
            <p className="mt-3 text-cocoa-500">
              No dates yet. You can add one below whenever something has a day
              attached to it. 🌸
            </p>
          ) : (
            GROUPS.map((group) => {
              const items = byGroup(group.key);
              if (items.length === 0) return null;
              return (
                <div key={group.key} className="mt-4">
                  <h3 className="font-bold">{group.label}</h3>
                  {group.key === "past" && (
                    <p className="text-xs text-cocoa-500">
                      No rush. Pick a new day whenever you&apos;re ready.
                    </p>
                  )}
                  <ul className="mt-2 flex flex-col gap-2">
                    {items.map((item) => (
                      <li key={item.id} className="rounded-2xl bg-cream-50 p-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={false}
                            onChange={() => markDone(item.id)}
                            aria-label="Mark as done"
                            className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
                          />
                          <div className="min-w-0 flex-1">
                            <p>{label(item)}</p>
                            <p className="text-xs text-cocoa-500">
                              {item.due_date && prettyDate(item.due_date)}
                              {item.due_time && ` · ${prettyTime(item.due_time)}`}
                              {item.repeat_rule && ` · 🔁 ${repeatLabel(item.repeat_rule)}`}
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
                              value={item.due_date ?? ""}
                              onChange={(e) =>
                                e.target.value &&
                                changeDate(item.id, e.target.value)
                              }
                              className="rounded-full bg-lavender-100 px-2 py-1 text-xs text-cocoa-700"
                            />
                          </label>
                          <label className="text-xs text-cocoa-500">
                            Repeat:{" "}
                            <select
                              value={item.repeat_rule ?? ""}
                              onChange={(e) => changeRepeat(item.id, e.target.value)}
                              className="rounded-full bg-lavender-100 px-2 py-1 text-xs text-cocoa-700"
                            >
                              <option value="">Doesn&apos;t repeat</option>
                              {REPEATS.map((r) => (
                                <option key={r.key} value={r.key}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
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
                </div>
              );
            })
          )}

          {/* FIND DATES YOU WROTE */}
          <div className="mt-5 rounded-2xl bg-lavender-100 p-4">
            <h3 className="font-bold">Find dates I already wrote 🔎</h3>
            <p className="mt-1 text-sm text-cocoa-500">
              I&apos;ll look for days you wrote in your To-Do and To Plan
              thoughts, like &ldquo;tomorrow.&rdquo; Nothing is saved until you
              approve it. This sends those thoughts to Google&apos;s Gemini.
              Your journal is never sent.
            </p>
            <button
              onClick={findDates}
              disabled={finding || undated.length === 0}
              className="mt-3 rounded-full bg-lavender-300 px-5 py-2 text-sm font-bold text-cocoa-700 disabled:opacity-40"
            >
              {finding ? "Looking... 🌸" : "Find dates in my thoughts"}
            </button>

            {findMessage && <p className="mt-3 text-sm">{findMessage}</p>}

            {drafts && drafts.length > 0 && (
              <ul className="mt-3 flex flex-col gap-3">
                {drafts.map((draft) => {
                  const source = undated.find((u) => u.id === draft.id);
                  if (!source) return null;
                  return (
                    <li key={draft.id} className="rounded-2xl bg-cream-50 p-3">
                      <p className="text-sm">{label(source)}</p>
                      <p className="mt-1 text-xs text-cocoa-500">
                        You wrote: &ldquo;{draft.phrase}&rdquo;
                      </p>

                      {draft.choices && (
                        <div className="mt-2">
                          <p className="text-sm font-bold">
                            That could mean two different days. Which did you mean?
                          </p>
                          <div className="mt-1 flex flex-wrap gap-2">
                            {draft.choices.map((choice) => (
                              <button
                                key={choice}
                                onClick={() => editDraft(draft.id, { date: choice })}
                                aria-pressed={draft.date === choice}
                                className={`rounded-full px-3 py-1 text-sm ${
                                  draft.date === choice
                                    ? "bg-sage-600 font-bold text-white"
                                    : "bg-lavender-100"
                                }`}
                              >
                                {prettyDate(choice)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {!draft.choices && draft.date === "" && (
                        <p className="mt-2 text-sm font-bold">
                          I wasn&apos;t sure which day you meant. Please pick one.
                        </p>
                      )}

                      {!draft.choices && draft.date !== "" && (
                        <p className="mt-2 text-sm">
                          I read this as <strong>{prettyDate(draft.date)}</strong>.
                          Change it if that&apos;s not right.
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label className="text-xs text-cocoa-500">
                          Day:{" "}
                          <input
                            type="date"
                            value={draft.date}
                            onChange={(e) =>
                              editDraft(draft.id, { date: e.target.value })
                            }
                            className="rounded-full bg-lavender-100 px-2 py-1 text-xs text-cocoa-700"
                          />
                        </label>
                        <label className="text-xs text-cocoa-500">
                          Time (optional):{" "}
                          <input
                            type="time"
                            value={draft.time}
                            onChange={(e) =>
                              editDraft(draft.id, { time: e.target.value })
                            }
                            className="rounded-full bg-lavender-100 px-2 py-1 text-xs text-cocoa-700"
                          />
                        </label>
                      </div>

                      <div className="mt-2 flex gap-2">
                        <button
                          onClick={() => approveDraft(draft)}
                          disabled={draft.date === ""}
                          className="rounded-full bg-sage-600 px-4 py-1 text-sm font-bold text-white disabled:opacity-40"
                        >
                          Save this date
                        </button>
                        <button
                          onClick={() => skipDraft(draft.id)}
                          className="rounded-full bg-blush-100 px-4 py-1 text-sm font-bold"
                        >
                          Skip
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* ADD A DATE YOURSELF */}
          <div className="mt-5 rounded-2xl bg-cream-50 p-4">
            <h3 className="font-bold">Add a date to something</h3>
            {undated.length === 0 ? (
              <p className="mt-1 text-sm text-cocoa-500">
                Everything in your To-Do and To Plan lists already has a date,
                or they&apos;re all done. 🌸
              </p>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <select
                  value={pickedId}
                  onChange={(e) => setPickedId(e.target.value)}
                  aria-label="Choose a task"
                  className="w-full rounded-full bg-white px-3 py-2 text-sm"
                >
                  <option value="">Choose a task…</option>
                  {undated.map((i) => (
                    <option key={i.id} value={i.id}>
                      {label(i)}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-sm text-cocoa-500">
                    Day:{" "}
                    <input
                      type="date"
                      value={pickedDate}
                      onChange={(e) => setPickedDate(e.target.value)}
                      className="rounded-full bg-white px-3 py-1 text-sm text-cocoa-700"
                    />
                  </label>
                  <label className="text-sm text-cocoa-500">
                    Time (optional):{" "}
                    <input
                      type="time"
                      value={pickedTime}
                      onChange={(e) => setPickedTime(e.target.value)}
                      className="rounded-full bg-white px-3 py-1 text-sm text-cocoa-700"
                    />
                  </label>
                  <label className="text-sm text-cocoa-500">
                    Repeat:{" "}
                    <select
                      value={pickedRepeat}
                      onChange={(e) => setPickedRepeat(e.target.value)}
                      className="rounded-full bg-white px-3 py-1 text-sm text-cocoa-700"
                    >
                      <option value="">Doesn&apos;t repeat</option>
                      {REPEATS.map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={addDate}
                    disabled={!pickedId || !pickedDate}
                    className="rounded-full bg-sage-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Save date
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}