"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Habit = {
  id: string;
  name: string;
  emoji: string | null;
  weekly_target: number | null;
  active: boolean;
  position: number;
};

type Checkin = { habit_id: string; day: string };

const QUICK_EMOJI = ["💧", "🧘", "🚶", "📖", "🌙", "🦷", "🥗", "✍️"];
const TARGETS = ["1", "2", "3", "4", "5", "6", "7"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toYMD(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  return toYMD(new Date(y, m - 1, d + days));
}

function weekdayLetter(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
  });
}

function prettyDay(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export default function Habits() {
  const [supabase] = useState(() => createClient());

  const [today, setToday] = useState("");
  const [days, setDays] = useState<string[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Add form
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);

  // Editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmoji, setEditEmoji] = useState("");
  const [editTarget, setEditTarget] = useState("");

  useEffect(() => {
    const t = toYMD(new Date());
    const window7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
    setToday(t);
    setDays(window7);

    async function load() {
      const { data, error } = await supabase
        .from("habits")
        .select("id,name,emoji,weekly_target,active,position")
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) {
        setMessage(`I couldn't open your habits: ${error.message}. Nothing is lost.`);
        setLoading(false);
        return;
      }
      setHabits(data as Habit[]);

      const { data: ci, error: ciError } = await supabase
        .from("habit_checkins")
        .select("habit_id,day")
        .gte("day", window7[0]);

      if (ciError) {
        setMessage(`I couldn't load your check-ins: ${ciError.message}`);
      } else {
        setCheckins(ci as Checkin[]);
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  function isDone(habitId: string, day: string) {
    return checkins.some((c) => c.habit_id === habitId && c.day === day);
  }

  function weekCount(habitId: string) {
    return checkins.filter((c) => c.habit_id === habitId).length;
  }

  async function toggleDay(habit: Habit, day: string) {
    setMessage("");
    if (isDone(habit.id, day)) {
      const { error } = await supabase
        .from("habit_checkins")
        .delete()
        .eq("habit_id", habit.id)
        .eq("day", day);
      if (error) {
        setMessage(`I couldn't update that: ${error.message}`);
        return;
      }
      setCheckins((prev) =>
        prev.filter((c) => !(c.habit_id === habit.id && c.day === day))
      );
    } else {
      const { error } = await supabase
        .from("habit_checkins")
        .insert({ habit_id: habit.id, day });
      if (error) {
        setMessage(`I couldn't update that: ${error.message}`);
        return;
      }
      setCheckins((prev) => [...prev, { habit_id: habit.id, day }]);
    }
  }

  async function addHabit() {
    const trimmed = name.trim();
    if (trimmed === "") return;
    setMessage("");
    setSaving(true);

    const { data, error } = await supabase
      .from("habits")
      .insert({
        name: trimmed,
        emoji: emoji.trim() === "" ? null : emoji.trim(),
        weekly_target: target === "" ? null : Number(target),
        position: habits.length,
      })
      .select("id,name,emoji,weekly_target,active,position")
      .single();

    setSaving(false);

    if (error) {
      setMessage(`That wasn't saved: ${error.message}. It's still in the box, so nothing is lost.`);
      return;
    }
    setHabits((prev) => [...prev, data as Habit]);
    setName("");
    setEmoji("");
    setTarget("");
  }

  async function updateHabit(
    id: string,
    changes: Partial<Pick<Habit, "name" | "emoji" | "weekly_target" | "active">>
  ): Promise<boolean> {
    setMessage("");
    const { data, error } = await supabase
      .from("habits")
      .update(changes)
      .eq("id", id)
      .select("id,name,emoji,weekly_target,active,position")
      .single();

    if (error) {
      setMessage(`I couldn't save that change: ${error.message}`);
      return false;
    }
    setHabits((prev) => prev.map((h) => (h.id === id ? (data as Habit) : h)));
    return true;
  }

  async function deleteHabit(habit: Habit) {
    const sure = window.confirm(
      `Delete "${habit.name}" and all its check-ins? This can't be undone. (You can also just rest it.)`
    );
    if (!sure) return;
    setMessage("");

    const { error } = await supabase.from("habits").delete().eq("id", habit.id);
    if (error) {
      setMessage(`I couldn't delete that: ${error.message}`);
      return;
    }
    setHabits((prev) => prev.filter((h) => h.id !== habit.id));
    setCheckins((prev) => prev.filter((c) => c.habit_id !== habit.id));
  }

  function startEdit(habit: Habit) {
    setEditingId(habit.id);
    setEditName(habit.name);
    setEditEmoji(habit.emoji ?? "");
    setEditTarget(habit.weekly_target ? String(habit.weekly_target) : "");
  }

  async function saveEdit() {
    const trimmed = editName.trim();
    if (trimmed === "" || !editingId) return;
    const ok = await updateHabit(editingId, {
      name: trimmed,
      emoji: editEmoji.trim() === "" ? null : editEmoji.trim(),
      weekly_target: editTarget === "" ? null : Number(editTarget),
    });
    if (ok) setEditingId(null);
  }

  const activeHabits = habits.filter((h) => h.active);
  const restingHabits = habits.filter((h) => !h.active);

  function progressNote(habit: Habit) {
    const count = weekCount(habit.id);
    if (habit.weekly_target) {
      return count >= habit.weekly_target
        ? `${count} of ${habit.weekly_target} days this week. You reached your aim 🌸`
        : `${count} of ${habit.weekly_target} days this week 🌱`;
    }
    return `${count} day${count === 1 ? "" : "s"} in the last 7 🌱`;
  }

  function habitCard(habit: Habit, resting: boolean) {
    if (editingId === habit.id) {
      return (
        <li key={habit.id} className="rounded-3xl bg-cream-50 p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <input
              type="text"
              value={editName}
              maxLength={80}
              onChange={(e) => setEditName(e.target.value)}
              aria-label="Habit name"
              className="w-full rounded-2xl border-2 border-sage-300 bg-white px-4 py-2 focus:outline-none focus:border-sage-600"
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm text-cocoa-500">
                Emoji:{" "}
                <input
                  type="text"
                  value={editEmoji}
                  maxLength={4}
                  onChange={(e) => setEditEmoji(e.target.value)}
                  className="w-16 rounded-full bg-white px-3 py-1 text-center"
                />
              </label>
              <label className="text-sm text-cocoa-500">
                Weekly aim:{" "}
                <select
                  value={editTarget}
                  onChange={(e) => setEditTarget(e.target.value)}
                  className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                >
                  <option value="">No aim</option>
                  {TARGETS.map((t) => (
                    <option key={t} value={t}>
                      {t} day{t === "1" ? "" : "s"} a week
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={saveEdit}
                disabled={editName.trim() === ""}
                className="rounded-full bg-sage-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                Save changes
              </button>
              <button
                onClick={() => setEditingId(null)}
                className="rounded-full bg-lavender-100 px-4 py-2 text-sm font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </li>
      );
    }

    return (
      <li
        key={habit.id}
        className={`rounded-3xl bg-cream-50 p-4 shadow-sm ${resting ? "opacity-70" : ""}`}
      >
        <p className="font-bold">
          {habit.emoji ? `${habit.emoji} ` : ""}
          {habit.name}
        </p>

        {!resting && (
          <>
            <div className="mt-3 flex justify-between gap-1">
              {days.map((day) => {
                const done = isDone(habit.id, day);
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    onClick={() => toggleDay(habit, day)}
                    aria-pressed={done}
                    aria-label={`${habit.name}, ${prettyDay(day)}${done ? ", done" : ""}`}
                    className="flex flex-col items-center gap-1"
                  >
                    <span className="text-[10px] text-cocoa-500">
                      {weekdayLetter(day)}
                    </span>
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${
                        done ? "bg-sage-600 text-white" : "bg-white"
                      } ${isToday ? "ring-2 ring-butter-300" : ""}`}
                    >
                      {done ? "✓" : Number(day.slice(8))}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-cocoa-500">{progressNote(habit)}</p>
          </>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => updateHabit(habit.id, { active: resting })}
            className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold"
          >
            {resting ? "Resume 🌱" : "Rest for now 🌙"}
          </button>
          <button
            onClick={() => startEdit(habit)}
            className="rounded-full bg-pond-100 px-3 py-1 text-xs font-bold"
          >
            Edit
          </button>
          <button
            onClick={() => deleteHabit(habit)}
            className="rounded-full bg-blush-100 px-3 py-1 text-xs font-bold"
          >
            Delete
          </button>
        </div>
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-sage-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">My habits 🌿</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          Small routines, ticked off on the days you do them. No streaks to
          protect. Missing a day changes nothing.
        </p>
      </section>

      {message && (
        <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      {/* ADD */}
      <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
        <h2 className="text-lg font-bold">Add a habit</h2>

        <input
          type="text"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          placeholder="For example: drink a glass of water"
          aria-label="Habit name"
          className="mt-3 w-full rounded-2xl border-2 border-butter-300 bg-white px-4 py-3 focus:outline-none focus:border-sage-600"
        />

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_EMOJI.map((e) => (
            <button
              key={e}
              onClick={() => setEmoji(emoji === e ? "" : e)}
              aria-pressed={emoji === e}
              aria-label={`Use ${e}`}
              className={`rounded-full px-3 py-1 text-lg ${
                emoji === e ? "bg-sage-300" : "bg-cream-50"
              }`}
            >
              {e}
            </button>
          ))}
        </div>

        <label className="mt-3 block text-sm text-cocoa-500">
          Weekly aim (optional):{" "}
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="">No aim</option>
            {TARGETS.map((t) => (
              <option key={t} value={t}>
                {t} day{t === "1" ? "" : "s"} a week
              </option>
            ))}
          </select>
        </label>

        <button
          onClick={addHabit}
          disabled={name.trim() === "" || saving}
          className="mt-4 rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
        >
          {saving ? "Saving..." : "Add habit"}
        </button>
      </section>

      {/* TODAY'S HABITS */}
      {loading || today === "" ? (
        <p className="text-cocoa-500">Opening your habits... 🌱</p>
      ) : (
        <>
          {activeHabits.length === 0 ? (
            <p className="text-cocoa-500">
              No habits yet. Start with something tiny, like one glass of water.
              🌸
            </p>
          ) : (
            <ul className="flex flex-col gap-4">
              {activeHabits.map((h) => habitCard(h, false))}
            </ul>
          )}

          {restingHabits.length > 0 && (
            <div>
              <h2 className="font-bold">Resting 🌙</h2>
              <p className="text-xs text-cocoa-500">
                Taking a break is fine. These will be here when you&apos;re ready.
              </p>
              <ul className="mt-2 flex flex-col gap-3">
                {restingHabits.map((h) => habitCard(h, true))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}