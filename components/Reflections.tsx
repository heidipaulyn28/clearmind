"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Period = "month" | "year";
type Fields = { highlights: string; lessons: string; hopes: string };
type Row = { period: Period; period_key: string; updated_at: string };

const EMPTY: Fields = { highlights: "", lessons: "", hopes: "" };

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function thisYear() {
  return String(new Date().getFullYear());
}
function pretty(period: Period, key: string) {
  if (period === "year") return key;
  const [y, m] = key.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

const BOXES: { key: keyof Fields; title: string; hint: string }[] = [
  { key: "highlights", title: "🌼 Little happy moments", hint: "Anything that made you smile, big or tiny." },
  { key: "lessons", title: "🍃 What I learned", hint: "Things that surprised you or that you understand better now." },
  { key: "hopes", title: "🌱 What I hope for next", hint: "Gentle wishes, not rules." },
];

export default function Reflections() {
  const [supabase] = useState(() => createClient());
  const [period, setPeriod] = useState<Period>("month");
  const [key, setKey] = useState(thisMonth());
  const [f, setF] = useState<Fields>(EMPTY);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [past, setPast] = useState<Row[]>([]);

  const touched = useRef(false);
  const latest = useRef({ period, key, f });
  latest.current = { period, key, f };

  const loadList = useCallback(async () => {
    const { data } = await supabase
      .from("reflections")
      .select("period,period_key,updated_at")
      .order("period_key", { ascending: false });
    setPast((data as Row[]) ?? []);
  }, [supabase]);

  const saveNow = useCallback(async () => {
    if (!touched.current) return;
    const s = latest.current;
    setStatus("saving");
    const { error } = await supabase.from("reflections").upsert(
      {
        period: s.period,
        period_key: s.key,
        highlights: s.f.highlights,
        lessons: s.f.lessons,
        hopes: s.f.hopes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,period,period_key" }
    );
    if (error) {
      setStatus("error");
    } else {
      touched.current = false;
      setStatus("saved");
      loadList();
    }
  }, [supabase, loadList]);

  // Load the reflection for the chosen month/year.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("reflections")
        .select("highlights,lessons,hopes")
        .eq("period", period)
        .eq("period_key", key)
        .maybeSingle();
      if (cancelled) return;
      touched.current = false;
      setStatus("idle");
      setF({
        highlights: data?.highlights ?? "",
        lessons: data?.lessons ?? "",
        hopes: data?.hopes ?? "",
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, period, key]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Autosave shortly after you stop typing.
  useEffect(() => {
    if (!touched.current) return;
    const t = setTimeout(() => {
      saveNow();
    }, 800);
    return () => clearTimeout(t);
  }, [f, saveNow]);

  async function go(p: Period, k: string) {
    await saveNow();
    touched.current = false;
    setPeriod(p);
    setKey(k);
  }

  function edit(field: keyof Fields, value: string) {
    touched.current = true;
    setF((prev) => ({ ...prev, [field]: value }));
  }

  const years = Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() + 1 - i));

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-extrabold text-cocoa-700">Reflections 🌸</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          A quiet look back. Every box is optional, and nothing here is ever sent to the AI.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-3xl border-2 border-sage-300 bg-cream-50 p-4 shadow-sm">
        <button
          type="button"
          onClick={() => go("month", thisMonth())}
          className={`rounded-full px-4 py-2 text-sm font-bold ${
            period === "month" ? "bg-sage-300 text-cocoa-700" : "bg-cream-100 text-cocoa-500"
          }`}
        >
          Monthly
        </button>
        <button
          type="button"
          onClick={() => go("year", thisYear())}
          className={`rounded-full px-4 py-2 text-sm font-bold ${
            period === "year" ? "bg-sage-300 text-cocoa-700" : "bg-cream-100 text-cocoa-500"
          }`}
        >
          Yearly
        </button>

        {period === "month" ? (
          <input
            type="month"
            value={key}
            onChange={(e) => e.target.value && go("month", e.target.value)}
            className="rounded-2xl border-2 border-sage-100 bg-white px-3 py-2 text-base"
            aria-label="Choose a month"
          />
        ) : (
          <select
            value={key}
            onChange={(e) => go("year", e.target.value)}
            className="rounded-2xl border-2 border-sage-100 bg-white px-3 py-2 text-base"
            aria-label="Choose a year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}

        <span className="ml-auto text-sm font-bold text-sage-600" aria-live="polite">
          {status === "saving" && "Saving…"}
          {status === "saved" && "Saved ✓"}
          {status === "error" && "Couldn't save yet. Your words are still here 🌱"}
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-extrabold text-cocoa-700">{pretty(period, key)}</h2>
        {BOXES.map((b) => (
          <label key={b.key} className="flex flex-col gap-2 rounded-3xl border-2 border-sage-300 bg-cream-50 p-5 shadow-sm">
            <span className="font-extrabold text-cocoa-700">{b.title}</span>
            <span className="text-sm text-cocoa-500">{b.hint}</span>
            <textarea
              value={f[b.key]}
              onChange={(e) => edit(b.key, e.target.value)}
              rows={5}
              className="w-full rounded-2xl border-2 border-sage-100 bg-white p-3 text-base"
              placeholder="Write whatever you like…"
            />
          </label>
        ))}
        {status === "error" && (
          <button
            type="button"
            onClick={() => saveNow()}
            className="self-start rounded-full bg-butter-300 px-5 py-2 font-bold text-cocoa-700"
          >
            Try saving again
          </button>
        )}
      </div>

      {past.length > 0 && (
        <div className="rounded-3xl border-2 border-lavender-300 bg-lavender-100 p-5">
          <h2 className="mb-3 font-extrabold text-cocoa-700">My past reflections 📖</h2>
          <div className="flex flex-wrap gap-2">
            {past.map((r) => (
              <button
                key={r.period + r.period_key}
                type="button"
                onClick={() => go(r.period, r.period_key)}
                className="rounded-full bg-cream-50 px-4 py-2 text-sm font-bold text-cocoa-700 shadow-sm"
              >
                {pretty(r.period, r.period_key)}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
