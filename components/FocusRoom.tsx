"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Task = {
  id: string;
  text: string;
  title: string | null;
  top_for: string | null;
};

type Step = { id: string; text: string; done: boolean; position: number };

type Stage = "idle" | "focus" | "break" | "focusDone" | "breakDone";

const POMODORO_FOCUS = 25;
const POMODORO_BREAK = 5;
const LONG_BREAK = 15;

function localToday() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function startOfTodayISO() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();
}

function clock(seconds: number) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

function label(task: Task) {
  const t = (task.title && task.title.trim()) || task.text;
  return t.length > 90 ? t.slice(0, 87) + "..." : t;
}

function clampInt(text: string, min: number, max: number, fallback: number) {
  const n = Math.round(Number(text));
  if (!Number.isFinite(n) || n < min) return n >= 0 && text.trim() !== "" ? min : fallback;
  return Math.min(max, n);
}

function chime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.3);
  } catch {
    // If the browser won't play sound, the screen still tells you.
  }
  try {
    navigator.vibrate?.(200);
  } catch {
    // Not every phone supports this.
  }
}

export default function FocusRoom() {
  const [supabase] = useState(() => createClient());

  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskId, setTaskId] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const [mode, setMode] = useState<"pomodoro" | "custom">("pomodoro");
  const [customFocus, setCustomFocus] = useState("25");
  const [customBreak, setCustomBreak] = useState("5");
  const [chimeOn, setChimeOn] = useState(true);

  const [stage, setStage] = useState<Stage>("idle");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const [lastMinutes, setLastMinutes] = useState(0);

  const [todayMinutes, setTodayMinutes] = useState(0);
  const [todaySessions, setTodaySessions] = useState(0);

  const endAt = useRef(0);
  const totalRef = useRef(0);
  const plannedRef = useRef(0);

  const focusMinutes =
    mode === "pomodoro" ? POMODORO_FOCUS : clampInt(customFocus, 1, 120, 25);
  const shortBreak =
    mode === "pomodoro" ? POMODORO_BREAK : clampInt(customBreak, 1, 60, 5);
  const isLongBreak =
    mode === "pomodoro" && completedFocus > 0 && completedFocus % 4 === 0;
  const breakMinutes = isLongBreak ? LONG_BREAK : shortBreak;

  const currentTask = tasks.find((t) => t.id === taskId);
  const nextStep = [...steps]
    .sort((a, b) => a.position - b.position)
    .find((s) => !s.done);

  const loadToday = useCallback(async () => {
    const { data, error } = await supabase
      .from("focus_sessions")
      .select("minutes")
      .gte("finished_at", startOfTodayISO());
    if (error || !data) return;
    setTodaySessions(data.length);
    setTodayMinutes(data.reduce((sum, row) => sum + (row.minutes as number), 0));
  }, [supabase]);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("brain_dumps")
        .select("id,text,title,top_for")
        .eq("list", "todo")
        .eq("done", false)
        .in("status", ["not_started", "in_progress"])
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        setMessage(`I couldn't load your to-dos: ${error.message}. You can still focus without one.`);
      } else {
        const today = localToday();
        const ordered = [...(data as Task[])].sort(
          (a, b) => Number(b.top_for === today) - Number(a.top_for === today)
        );
        setTasks(ordered);
      }
      await loadToday();
      setLoading(false);
    }
    load();
  }, [supabase, loadToday]);

  // Load the picked task's steps.
  useEffect(() => {
    if (!taskId) {
      setSteps([]);
      return;
    }
    let cancelled = false;
    supabase
      .from("subtasks")
      .select("id,text,done,position")
      .eq("thought_id", taskId)
      .order("position", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) setSteps((data as Step[]) ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, taskId]);

  async function saveSession(minutes: number, planned: number) {
    const { error } = await supabase.from("focus_sessions").insert({
      thought_id: taskId === "" ? null : taskId,
      minutes,
      planned_minutes: planned,
    });
    if (error) {
      setMessage(`I couldn't save that session: ${error.message}. Your focus still counted. 🌸`);
      return;
    }
    await loadToday();
  }

  // What happens when the timer reaches zero.
  const finish = async () => {
    setRunning(false);
    setSecondsLeft(0);
    if (chimeOn) chime();

    if (stage === "focus") {
      const minutes = plannedRef.current;
      setLastMinutes(minutes);
      setCompletedFocus((c) => c + 1);
      setStage("focusDone");
      await saveSession(minutes, plannedRef.current);
    } else if (stage === "break") {
      setStage("breakDone");
    }
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // The countdown. It uses the clock time, so it stays correct
  // even if the screen was asleep for a while.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) finishRef.current();
    }, 500);
    return () => clearInterval(id);
  }, [running]);

  // Show the time in the browser tab while the timer runs.
  useEffect(() => {
    if (running && (stage === "focus" || stage === "break")) {
      document.title = `${clock(secondsLeft)} · ClearMind`;
      return () => {
        document.title = "ClearMind ♡";
      };
    }
  }, [running, stage, secondsLeft]);

  function begin(nextStage: "focus" | "break", minutes: number) {
    setMessage("");
    totalRef.current = minutes * 60;
    plannedRef.current = minutes;
    setSecondsLeft(minutes * 60);
    endAt.current = Date.now() + minutes * 60 * 1000;
    setStage(nextStage);
    setRunning(true);
  }

  function pause() {
    setRunning(false);
  }

  function resume() {
    endAt.current = Date.now() + secondsLeft * 1000;
    setRunning(true);
  }

  async function stopEarly() {
    setRunning(false);
    const elapsed = totalRef.current - secondsLeft;
    const minutes = Math.floor(elapsed / 60);
    if (stage === "focus" && minutes >= 1) {
      await saveSession(minutes, plannedRef.current);
      setMessage(`You focused for ${minutes} minute${minutes === 1 ? "" : "s"}. That counts. 🌸`);
    } else if (stage === "focus") {
      setMessage("No worries. Starting was the hard part. 🌱");
    }
    setStage("idle");
  }

  function leave() {
    setRunning(false);
    setStage("idle");
  }

  async function markTaskDone() {
    if (!currentTask) return;
    const { error } = await supabase
      .from("brain_dumps")
      .update({ done: true })
      .eq("id", currentTask.id);
    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== currentTask.id));
    setTaskId("");
    setMessage("That task is finished. Lovely work. 🌸");
  }

  async function markStepDone(step: Step) {
    const { error } = await supabase
      .from("subtasks")
      .update({ done: true })
      .eq("id", step.id);
    if (error) {
      setMessage(`I couldn't update that step: ${error.message}`);
      return;
    }
    setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, done: true } : s)));
  }

  return (
    <>
      <section className="rounded-3xl bg-pond-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">Focus Room ⏱️</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          A quiet space for one thing at a time. Short focus, gentle breaks.
        </p>

        {message && (
          <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
        )}

        {loading ? (
          <p className="mt-4 text-cocoa-500">Setting up the room... 🌱</p>
        ) : (
          <>
            <div className="mt-4 rounded-2xl bg-cream-50 p-4">
              <p className="font-bold">Today</p>
              <p className="text-sm">
                {todaySessions === 0
                  ? "No focus sessions yet. That's okay. 🌱"
                  : `${todayMinutes} minute${todayMinutes === 1 ? "" : "s"} of focus across ${todaySessions} session${todaySessions === 1 ? "" : "s"} 🌸`}
              </p>
            </div>

            <div className="mt-4">
              <p className="text-sm font-bold">Timer</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={() => setMode("pomodoro")}
                  aria-pressed={mode === "pomodoro"}
                  className={`rounded-full px-4 py-2 text-sm font-bold ${
                    mode === "pomodoro" ? "bg-sage-600 text-white" : "bg-cream-50"
                  }`}
                >
                  🍅 Pomodoro (25 / 5)
                </button>
                <button
                  onClick={() => setMode("custom")}
                  aria-pressed={mode === "custom"}
                  className={`rounded-full px-4 py-2 text-sm font-bold ${
                    mode === "custom" ? "bg-sage-600 text-white" : "bg-cream-50"
                  }`}
                >
                  ✏️ Custom
                </button>
              </div>

              {mode === "custom" && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-cocoa-500">
                  <label>
                    Focus (minutes):{" "}
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={customFocus}
                      onChange={(e) => setCustomFocus(e.target.value)}
                      className="w-20 rounded-full bg-white px-3 py-1 text-cocoa-700"
                    />
                  </label>
                  <label>
                    Break (minutes):{" "}
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={customBreak}
                      onChange={(e) => setCustomBreak(e.target.value)}
                      className="w-20 rounded-full bg-white px-3 py-1 text-cocoa-700"
                    />
                  </label>
                </div>
              )}

              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={chimeOn}
                  onChange={(e) => setChimeOn(e.target.checked)}
                  className="h-4 w-4 accent-sage-600"
                />
                Play a soft chime when time is up
              </label>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-bold">
                What will you focus on? (optional)
                <select
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                  className="mt-1 w-full rounded-full bg-white px-3 py-2 text-sm font-normal"
                >
                  <option value="">Just focus, no task</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {label(t)}
                    </option>
                  ))}
                </select>
              </label>
              {tasks.length === 0 && (
                <p className="mt-1 text-xs text-cocoa-500">
                  No open to-dos to choose from. Move a thought to the ✅ To-Do
                  tab and it will appear here.
                </p>
              )}
            </div>

            <button
              onClick={() => begin("focus", focusMinutes)}
              className="mt-5 rounded-full bg-sage-600 px-8 py-3 text-lg font-bold text-white"
            >
              Start {focusMinutes} minutes
            </button>
            <p className="mt-2 text-xs text-cocoa-500">
              The timer needs this page to stay open. If your phone screen locks,
              it may not chime until you come back. Please don&apos;t rely on it
              as your only alarm.
            </p>
          </>
        )}
      </section>

      {stage !== "idle" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Focus Room"
          className="fixed inset-0 z-50 overflow-y-auto bg-cream-50"
        >
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-5 p-6 text-center">
            {message && (
              <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
            )}

            {stage === "focus" && (
              <>
                <p className="text-sm text-cocoa-500">Focusing</p>
                <p className="text-6xl font-bold" aria-live="off">
                  {clock(secondsLeft)}
                </p>

                {currentTask && (
                  <div className="rounded-3xl bg-butter-100 p-5">
                    <p className="text-xs text-cocoa-500">Just this:</p>
                    <p className="text-lg font-bold">{label(currentTask)}</p>
                    {nextStep && (
                      <p className="mt-2 text-sm">Next small step: {nextStep.text}</p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-2">
                  {running ? (
                    <button
                      onClick={pause}
                      className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
                    >
                      Pause
                    </button>
                  ) : (
                    <button
                      onClick={resume}
                      className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                    >
                      Keep going
                    </button>
                  )}
                  <button
                    onClick={stopEarly}
                    className="rounded-full bg-cream-50 px-6 py-3 font-bold ring-1 ring-cocoa-500"
                  >
                    Stop here
                  </button>
                </div>

                {nextStep && currentTask && (
                  <button
                    onClick={() => markStepDone(nextStep)}
                    className="rounded-full bg-pond-100 px-5 py-2 text-sm font-bold"
                  >
                    That step is done 🌱
                  </button>
                )}
                {currentTask && (
                  <button
                    onClick={markTaskDone}
                    className="rounded-full bg-pond-100 px-5 py-2 text-sm font-bold"
                  >
                    The whole task is done 🌸
                  </button>
                )}
                <p className="text-xs text-cocoa-500">
                  Stopping early is okay. The minutes you focused still count.
                </p>
              </>
            )}

            {stage === "break" && (
              <>
                <div className="text-5xl">🌿</div>
                <h2 className="text-2xl font-bold">
                  {isLongBreak ? "A longer break" : "Break time"}
                </h2>
                <p className="text-6xl font-bold" aria-live="off">
                  {clock(secondsLeft)}
                </p>
                <p>Stretch, sip some water, look out a window.</p>
                <button
                  onClick={() => {
                    setRunning(false);
                    setStage("breakDone");
                  }}
                  className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
                >
                  Skip the break
                </button>
              </>
            )}

            {stage === "focusDone" && (
              <>
                <div className="text-5xl">🌸</div>
                <h2 className="text-2xl font-bold">Nice focus</h2>
                <p>
                  {lastMinutes} minute{lastMinutes === 1 ? "" : "s"} saved. Take a
                  breath.
                </p>
                <button
                  onClick={() => begin("break", breakMinutes)}
                  className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                >
                  Start a {breakMinutes}-minute break
                </button>
                <button
                  onClick={() => begin("focus", focusMinutes)}
                  className="rounded-full bg-butter-100 px-6 py-3 font-bold"
                >
                  Another focus round
                </button>
                <button
                  onClick={leave}
                  className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
                >
                  I&apos;m done for now
                </button>
              </>
            )}

            {stage === "breakDone" && (
              <>
                <div className="text-5xl">🐰</div>
                <h2 className="text-2xl font-bold">Ready when you are</h2>
                <button
                  onClick={() => begin("focus", focusMinutes)}
                  className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                >
                  Start {focusMinutes} minutes
                </button>
                <button
                  onClick={leave}
                  className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
                >
                  I&apos;m done for now
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}