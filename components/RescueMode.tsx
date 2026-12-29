"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Task = {
  id: string;
  text: string;
  title: string | null;
  top_for: string | null;
};

type Step = {
  id: string;
  thought_id: string;
  text: string;
  done: boolean;
  position: number;
};

type Stage = "closed" | "breathe" | "choose" | "focus" | "finished";

const TIMER_SECONDS = 300; // 5 minutes

// Today's date in YOUR time zone, like 2026-12-27.
function localToday() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function label(task: Task) {
  const t = (task.title && task.title.trim()) || task.text;
  return t.length > 90 ? t.slice(0, 87) + "..." : t;
}

function clock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function RescueMode() {
  const [supabase] = useState(() => createClient());

  const [stage, setStage] = useState<Stage>("closed");
  const [note, setNote] = useState(""); // never saved, never sent
  const [tasks, setTasks] = useState<Task[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [smaller, setSmaller] = useState<string[] | null>(null);
  const [thinking, setThinking] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(TIMER_SECONDS);
  const [running, setRunning] = useState(false);
  const [timerDone, setTimerDone] = useState(false);
  const endAt = useRef(0);

  // Load open to-dos (and their steps) when Rescue Mode opens.
  const load = useCallback(async () => {
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("brain_dumps")
      .select("id,text,title,top_for")
      .eq("list", "todo")
      .eq("done", false).in("status", ["not_started", "in_progress"]).in("status", ["not_started", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      setMessage(`I couldn't open your list: ${error.message}. Your thoughts are safe.`);
      setLoading(false);
      return;
    }

    // Today's top 3 come first, then the newest.
    const today = localToday();
    const ordered = [...(data as Task[])].sort(
      (a, b) => Number(b.top_for === today) - Number(a.top_for === today)
    );
    setTasks(ordered);

    if (ordered.length > 0) {
      const { data: stepData, error: stepError } = await supabase
        .from("subtasks")
        .select("id,thought_id,text,done,position")
        .in("thought_id", ordered.map((t) => t.id))
        .order("position", { ascending: true });
      if (stepError) {
        setMessage(`I couldn't load your steps: ${stepError.message}`);
      } else {
        setSteps(stepData as Step[]);
      }
    } else {
      setSteps([]);
    }
    setLoading(false);
  }, [supabase]);

  function resetTimer() {
    setRunning(false);
    setTimerDone(false);
    setSecondsLeft(TIMER_SECONDS);
  }

  function openRescue() {
    setNote("");
    setCurrentId(null);
    setSmaller(null);
    resetTimer();
    setStage("breathe");
    load();
  }

  const closeRescue = useCallback(() => {
    setRunning(false);
    setStage("closed");
  }, []);

  // Escape closes the screen.
  useEffect(() => {
    if (stage === "closed") return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeRescue();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, closeRescue]);

  // The 5-minute timer.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        setRunning(false);
        setTimerDone(true);
      }
    }, 500);
    return () => clearInterval(id);
  }, [running]);

  function startTimer() {
    endAt.current = Date.now() + secondsLeft * 1000;
    setTimerDone(false);
    setRunning(true);
  }

  function pauseTimer() {
    setRunning(false);
  }

  function anotherFive() {
    setSecondsLeft(TIMER_SECONDS);
    endAt.current = Date.now() + TIMER_SECONDS * 1000;
    setTimerDone(false);
    setRunning(true);
  }

  function nextStepFor(taskId: string): Step | undefined {
    return steps
      .filter((s) => s.thought_id === taskId && !s.done)
      .sort((a, b) => a.position - b.position)[0];
  }

  function choose(id: string) {
    setCurrentId(id);
    setSmaller(null);
    setMessage("");
    resetTimer();
    setStage("focus");
  }

  const currentTask = tasks.find((t) => t.id === currentId);
  const taskSteps = currentTask
    ? steps.filter((s) => s.thought_id === currentTask.id)
    : [];
  const step = currentTask ? nextStepFor(currentTask.id) : undefined;
  const allStepsDone = taskSteps.length > 0 && !step;

  async function markDone() {
    if (!currentTask) return;
    setMessage("");

    if (step) {
      const { error } = await supabase
        .from("subtasks")
        .update({ done: true })
        .eq("id", step.id);
      if (error) {
        setMessage(`I couldn't save that: ${error.message}`);
        return;
      }
      setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, done: true } : s)));
    } else {
      const { error } = await supabase
        .from("brain_dumps")
        .update({ done: true })
        .eq("id", currentTask.id);
      if (error) {
        setMessage(`I couldn't save that: ${error.message}`);
        return;
      }
      setTasks((prev) => prev.filter((t) => t.id !== currentTask.id));
    }

    setRunning(false);
    setStage("finished");
  }

  async function makeSmaller() {
    if (!currentTask) return;
    setThinking(true);
    setMessage("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setMessage("Please sign in again, then try once more.");
        return;
      }

      const response = await fetch("/api/breakdown", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: currentTask.text }),
      });
      const result = await response.json();

      if (!response.ok) {
        setMessage(result.error ?? "Something went wrong. Nothing was changed.");
        return;
      }
      setSmaller(result.steps ?? []);
    } catch {
      setMessage("I couldn't reach the helper. Nothing was changed.");
    } finally {
      setThinking(false);
    }
  }

  async function useSmallerSteps() {
    if (!currentTask || !smaller || smaller.length === 0) return;
    setMessage("");

    const rows = smaller.map((text, i) => ({
      thought_id: currentTask.id,
      text,
      position: i,
    }));
    const { data, error } = await supabase
      .from("subtasks")
      .insert(rows)
      .select("id,thought_id,text,done,position");

    if (error) {
      setMessage(`I couldn't save those steps: ${error.message}. Nothing was lost.`);
      return;
    }
    setSteps((prev) => [...prev, ...(data as Step[])]);
    setSmaller(null);
  }

  const choices = tasks.slice(0, 3);
  const moreAfterFinish = currentTask ? nextStepFor(currentTask.id) : undefined;

  return (
    <>
      <section className="rounded-3xl bg-lavender-100 p-5 shadow-sm">
        <h2 className="text-xl font-bold">Feeling overwhelmed? 🫧</h2>
        <p className="mt-1 text-sm text-cocoa-500">
          Rescue Mode shows just one small step at a time. Everything else can
          wait.
        </p>
        <button
          onClick={openRescue}
          className="mt-3 rounded-full bg-cream-50 px-6 py-3 font-bold"
        >
          Open Rescue Mode
        </button>
      </section>

      {stage !== "closed" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rescue Mode"
          className="fixed inset-0 z-50 overflow-y-auto bg-cream-50"
        >
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col gap-5 p-6">
            <div className="flex justify-end">
              <button
                onClick={closeRescue}
                className="rounded-full bg-lavender-100 px-4 py-2 text-sm font-bold"
              >
                Close
              </button>
            </div>

            {message && (
              <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
            )}

            {/* 1. BREATHE */}
            {stage === "breathe" && (
              <div className="flex flex-col gap-4 text-center">
                <div className="text-5xl">🐰</div>
                <h2 className="text-2xl font-bold">Let&apos;s slow down</h2>
                <p>
                  You don&apos;t have to do everything. We&apos;ll find just one
                  small thing, and that&apos;s enough for now.
                </p>
                <label className="text-left text-sm font-bold">
                  What feels heavy right now? (optional)
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    placeholder="You can write anything, or skip this."
                    className="mt-1 w-full resize-none rounded-2xl border-2 border-butter-300 bg-white p-3 font-normal focus:outline-none focus:border-sage-600"
                  />
                </label>
                <p className="text-xs text-cocoa-500">
                  This stays on your screen. It isn&apos;t saved or sent
                  anywhere.
                </p>
                <button
                  onClick={() => setStage("choose")}
                  disabled={loading}
                  className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
                >
                  {loading ? "One moment... 🌱" : "Show me where to start"}
                </button>
                <p className="text-xs text-cocoa-500">
                  If this feels bigger than a busy list, talking to someone you
                  trust can really help.
                </p>
              </div>
            )}

            {/* 2. CHOOSE */}
            {stage === "choose" && (
              <div className="flex flex-col gap-4">
                {choices.length === 0 ? (
                  <div className="flex flex-col gap-4 text-center">
                    <div className="text-5xl">🌸</div>
                    <h2 className="text-2xl font-bold">Nothing is waiting</h2>
                    <p>
                      Your To-Do list is clear. Resting is a good choice too.
                    </p>
                    <button
                      onClick={closeRescue}
                      className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <>
                    <h2 className="text-center text-2xl font-bold">
                      Pick one thing
                    </h2>
                    <p className="text-center">
                      Choose what feels most important, or the easiest. The rest
                      can wait.
                    </p>
                    <ul className="flex flex-col gap-3">
                      {choices.map((task) => (
                        <li key={task.id}>
                          <button
                            onClick={() => choose(task.id)}
                            className="w-full rounded-2xl bg-butter-100 p-4 text-left font-bold"
                          >
                            {label(task)}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => choose(choices[0].id)}
                      className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                    >
                      Choose for me
                    </button>
                  </>
                )}
              </div>
            )}

            {/* 3. ONE TINY STEP */}
            {stage === "focus" && currentTask && (
              <div className="flex flex-col gap-4 text-center">
                <p className="text-sm text-cocoa-500">
                  Working on: {label(currentTask)}
                </p>

                {allStepsDone ? (
                  <>
                    <div className="text-5xl">🌸</div>
                    <h2 className="text-2xl font-bold">Every step is done</h2>
                    <p>Ready to mark this one finished?</p>
                  </>
                ) : (
                  <>
                    <h2 className="text-lg font-bold">Just this, for now:</h2>
                    <p className="rounded-3xl bg-butter-100 p-6 text-xl font-bold">
                      {step ? step.text : label(currentTask)}
                    </p>
                  </>
                )}

                {/* Timer */}
                {!allStepsDone && (
                  <div className="rounded-2xl bg-pond-100 p-4">
                    {timerDone ? (
                      <div className="flex flex-col gap-3">
                        <p className="font-bold">
                          Five minutes done 🌸 You started, and that&apos;s the
                          hardest part.
                        </p>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            onClick={anotherFive}
                            className="rounded-full bg-cream-50 px-4 py-2 text-sm font-bold"
                          >
                            Another 5 minutes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <p className="text-3xl font-bold" aria-live="off">
                          {clock(secondsLeft)}
                        </p>
                        {running ? (
                          <button
                            onClick={pauseTimer}
                            className="rounded-full bg-cream-50 px-5 py-2 text-sm font-bold"
                          >
                            Pause
                          </button>
                        ) : (
                          <button
                            onClick={startTimer}
                            className="rounded-full bg-cream-50 px-5 py-2 text-sm font-bold"
                          >
                            {secondsLeft === TIMER_SECONDS
                              ? "Start 5 minutes"
                              : "Keep going"}
                          </button>
                        )}
                        <p className="text-xs text-cocoa-500">
                          Just five minutes. You can stop anytime.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={markDone}
                  className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                >
                  {allStepsDone ? "Mark it finished 🌸" : "I did it 🌸"}
                </button>

                {/* Make it smaller */}
                {taskSteps.length === 0 && !smaller && (
                  <button
                    onClick={makeSmaller}
                    disabled={thinking}
                    className="rounded-full bg-lavender-300 px-6 py-3 font-bold text-cocoa-700 disabled:opacity-40"
                  >
                    {thinking ? "Thinking... 🌸" : "Make it smaller"}
                  </button>
                )}

                {smaller && smaller.length > 0 && (
                  <div className="rounded-2xl bg-lavender-100 p-4">
                    <p className="text-sm font-bold">A tiny first step:</p>
                    <p className="mt-1 text-lg font-bold">{smaller[0]}</p>
                    <p className="mt-2 text-xs text-cocoa-500">
                      Use it, and I&apos;ll save the other {smaller.length - 1}{" "}
                      small step{smaller.length - 1 === 1 ? "" : "s"} on this task
                      for later.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      <button
                        onClick={useSmallerSteps}
                        className="rounded-full bg-sage-600 px-4 py-2 text-sm font-bold text-white"
                      >
                        Use these steps
                      </button>
                      <button
                        onClick={() => setSmaller(null)}
                        className="rounded-full bg-cream-50 px-4 py-2 text-sm font-bold"
                      >
                        No thanks
                      </button>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => {
                    setRunning(false);
                    setStage("choose");
                  }}
                  className="text-sm underline"
                >
                  Pick a different one
                </button>
              </div>
            )}

            {/* 4. FINISHED A STEP */}
            {stage === "finished" && (
              <div className="flex flex-col gap-4 text-center">
                <div className="text-5xl">🌸</div>
                <h2 className="text-2xl font-bold">Lovely. That counts.</h2>
                <p>You did something real. Take a breath.</p>
                {moreAfterFinish && currentTask && (
                  <button
                    onClick={() => choose(currentTask.id)}
                    className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
                  >
                    Show me the next small step
                  </button>
                )}
                <button
                  onClick={() => setStage("choose")}
                  className="rounded-full bg-butter-100 px-6 py-3 font-bold"
                >
                  Choose something else
                </button>
                <button
                  onClick={closeRescue}
                  className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
                >
                  I&apos;m done for now
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}