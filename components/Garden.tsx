"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Recent = {
  id: string;
  text: string;
  title: string | null;
  completed_at: string | null;
};

const FLOWERS = ["🌷", "🌼", "🌸", "🌻", "🪻"];
const MAX_SHOWN = 24;

function label(item: Recent) {
  const t = (item.title && item.title.trim()) || item.text;
  return t.length > 70 ? t.slice(0, 67) + "..." : t;
}

function gentleNote(tasks: number, steps: number) {
  const total = tasks + steps;
  if (total === 0) return "Your garden is waiting for its first seed. No rush. 🌱";
  if (total < 5) return "Little sprouts are popping up. Every one counts. 🌱";
  if (total < 15) return "Your garden is starting to bloom. 🌷";
  if (total < 40) return "Look at all that color. You've been busy and kind to yourself. 🌸";
  return "What a beautiful garden. A little bunny is very proud of you. 🐰";
}

export default function Garden() {
  const [supabase] = useState(() => createClient());
  const [loading, setLoading] = useState(true);
  const [watering, setWatering] = useState(false);
  const [message, setMessage] = useState("");

  const [tasksAll, setTasksAll] = useState(0);
  const [stepsAll, setStepsAll] = useState(0);
  const [tasksWeek, setTasksWeek] = useState(0);
  const [stepsWeek, setStepsWeek] = useState(0);
  const [recent, setRecent] = useState<Recent[]>([]);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [a, b, c, d, r] = await Promise.all([
      supabase
        .from("brain_dumps")
        .select("id", { count: "exact", head: true })
        .eq("done", true),
      supabase
        .from("subtasks")
        .select("id", { count: "exact", head: true })
        .eq("done", true),
      supabase
        .from("brain_dumps")
        .select("id", { count: "exact", head: true })
        .eq("done", true)
        .gte("completed_at", since),
      supabase
        .from("subtasks")
        .select("id", { count: "exact", head: true })
        .eq("done", true)
        .gte("completed_at", since),
      supabase
        .from("brain_dumps")
        .select("id,text,title,completed_at")
        .eq("done", true)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false })
        .limit(3),
    ]);

    const failure = a.error ?? b.error ?? c.error ?? d.error ?? r.error;
    if (failure) {
      setMessage(`I couldn't open your garden: ${failure.message}. Your progress is safe.`);
      setLoading(false);
      return;
    }

    setMessage("");
    setTasksAll(a.count ?? 0);
    setStepsAll(b.count ?? 0);
    setTasksWeek(c.count ?? 0);
    setStepsWeek(d.count ?? 0);
    setRecent(r.data as Recent[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function water() {
    setWatering(true);
    await load();
    setWatering(false);
  }

  const shownFlowers = Math.min(tasksAll, MAX_SHOWN);
  const shownSprouts = Math.min(stepsAll, MAX_SHOWN);

  return (
    <section className="rounded-3xl bg-sage-100 p-5 shadow-sm">
      <h2 className="text-xl font-bold">Your garden 🌷</h2>
      <p className="mt-1 text-sm text-cocoa-500">
        Every finished task grows a flower. Every finished step grows a sprout.
      </p>

      {message && (
        <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
      )}

      {loading ? (
        <p className="mt-3 text-cocoa-500">Opening the garden gate... 🌱</p>
      ) : (
        <>
          <div
            className="mt-4 rounded-2xl bg-cream-50 p-4"
            role="img"
            aria-label={`${tasksAll} flowers and ${stepsAll} sprouts`}
          >
            {tasksAll + stepsAll === 0 ? (
              <p className="text-center text-3xl">🌱</p>
            ) : (
              <p className="flex flex-wrap justify-center gap-1 text-2xl leading-none">
                {Array.from({ length: shownFlowers }, (_, i) => (
                  <span key={`f${i}`}>{FLOWERS[i % FLOWERS.length]}</span>
                ))}
                {Array.from({ length: shownSprouts }, (_, i) => (
                  <span key={`s${i}`}>🌱</span>
                ))}
              </p>
            )}
            {(tasksAll > MAX_SHOWN || stepsAll > MAX_SHOWN) && (
              <p className="mt-2 text-center text-xs text-cocoa-500">
                …and even more growing out of sight. 🌿
              </p>
            )}
          </div>

          <p className="mt-3 text-center text-sm">{gentleNote(tasksAll, stepsAll)}</p>

          <div className="mt-4 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-cream-50 p-3">
              <p className="text-xs text-cocoa-500">In the last 7 days</p>
              <p className="mt-1 font-bold">
                {tasksWeek} task{tasksWeek === 1 ? "" : "s"}
              </p>
              <p className="font-bold">
                {stepsWeek} step{stepsWeek === 1 ? "" : "s"}
              </p>
            </div>
            <div className="rounded-2xl bg-cream-50 p-3">
              <p className="text-xs text-cocoa-500">All time</p>
              <p className="mt-1 font-bold">
                {tasksAll} task{tasksAll === 1 ? "" : "s"}
              </p>
              <p className="font-bold">
                {stepsAll} step{stepsAll === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          {recent.length > 0 && (
            <div className="mt-4">
              <h3 className="font-bold">Recently finished 🌸</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {recent.map((item) => (
                  <li key={item.id} className="rounded-2xl bg-cream-50 p-3 text-sm">
                    {label(item)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            onClick={water}
            disabled={watering}
            className="mt-4 rounded-full bg-pond-100 px-5 py-2 text-sm font-bold disabled:opacity-40"
          >
            {watering ? "Watering... 💧" : "Water the garden 💧"}
          </button>
        </>
      )}
    </section>
  );
}