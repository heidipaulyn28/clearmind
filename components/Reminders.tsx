"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Item = {
  id: string;
  text: string;
  title: string | null;
  due_date: string;
  due_time: string;
};

type Permission = "unsupported" | "default" | "granted" | "denied";

type AlertItem = { id: string; label: string; test?: boolean };

const CHECK_EVERY_MS = 30_000;
const GENTLE_WINDOW_MS = 60 * 60 * 1000; // only remind within an hour of the time
const SNOOZE_MS = 10 * 60 * 1000;

function toYMD(d: Date) {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function addDays(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  return toYMD(new Date(y, m - 1, d + days));
}

function dueMoment(ymd: string, time: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
}

function label(item: Item) {
  const t = (item.title && item.title.trim()) || item.text;
  return t.length > 80 ? t.slice(0, 77) + "..." : t;
}

function readReminded(day: string): string[] {
  try {
    const saved = localStorage.getItem(`clearmind-reminded-${day}`);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function saveReminded(day: string, ids: string[]) {
  try {
    localStorage.setItem(`clearmind-reminded-${day}`, JSON.stringify(ids));
  } catch {
    // If the browser won't store it, the in-app message still works.
  }
}

async function systemNotify(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") {
    return;
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body });
      return;
    }
    new Notification(title, { body });
  } catch {
    // Some phones don't allow this. The in-app message still shows.
  }
}

export default function Reminders() {
  const [supabase] = useState(() => createClient());
  const [permission, setPermission] = useState<Permission>("default");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [message, setMessage] = useState("");
  const snoozed = useRef(new Map<string, number>());

  useEffect(() => {
    setPermission(
      typeof Notification === "undefined"
        ? "unsupported"
        : (Notification.permission as Permission)
    );
  }, []);

  const fire = useCallback((item: AlertItem) => {
    setAlerts((prev) =>
      prev.some((a) => a.id === item.id) ? prev : [...prev, item]
    );
    systemNotify("ClearMind 🌸", item.label);
  }, []);

  const check = useCallback(async () => {
    const now = new Date();
    const day = toYMD(now);

    const { data, error } = await supabase
      .from("brain_dumps")
      .select("id,text,title,due_date,due_time")
      .eq("due_date", day)
      .eq("done", false).in("status", ["not_started", "in_progress"])
      .not("due_time", "is", null);

    if (error || !data) return;

    const reminded = readReminded(day);
    let changed = false;

    for (const item of data as Item[]) {
      const snoozeUntil = snoozed.current.get(item.id);
      if (snoozeUntil !== undefined) {
        if (now.getTime() >= snoozeUntil) {
          snoozed.current.delete(item.id);
          fire({ id: item.id, label: `Time for: ${label(item)}` });
        }
        continue;
      }

      if (reminded.includes(item.id)) continue;

      const late = now.getTime() - dueMoment(item.due_date, item.due_time);
      if (late < 0 || late > GENTLE_WINDOW_MS) continue;

      reminded.push(item.id);
      changed = true;
      fire({ id: item.id, label: `Time for: ${label(item)}` });
    }

    if (changed) saveReminded(day, reminded);
  }, [supabase, fire]);

  useEffect(() => {
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    function onVisible() {
      if (document.visibilityState === "visible") check();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  async function turnOnAlerts() {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setPermission(result as Permission);
  }

  function sendTest() {
    fire({ id: "test", label: "This is a test reminder. Everything is working. 🌸", test: true });
  }

  function removeAlert(id: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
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
    removeAlert(id);
  }

  async function moveToTomorrow(id: string) {
    setMessage("");
    const { error } = await supabase
      .from("brain_dumps")
      .update({ due_date: addDays(toYMD(new Date()), 1) })
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't move that: ${error.message}`);
      return;
    }
    removeAlert(id);
  }

  function snooze(id: string) {
    snoozed.current.set(id, Date.now() + SNOOZE_MS);
    removeAlert(id);
  }

  const current = alerts[0];

  return (
    <>
      <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
        <h2 className="text-xl font-bold">Reminders 🔔</h2>
        <p className="mt-1 text-sm text-cocoa-500">
          When a task with a time arrives, I&apos;ll give you a soft nudge. This
          only works while ClearMind is open in your browser. It can&apos;t alert
          you when the app is closed, so please don&apos;t rely on it alone for
          something important.
        </p>

        {message && (
          <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm">{message}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {permission === "default" && (
            <button
              onClick={turnOnAlerts}
              className="rounded-full bg-sage-600 px-5 py-2 text-sm font-bold text-white"
            >
              Allow notifications on this device
            </button>
          )}
          <button
            onClick={sendTest}
            className="rounded-full bg-cream-50 px-5 py-2 text-sm font-bold"
          >
            Send a test reminder
          </button>
        </div>

        <p className="mt-3 text-xs text-cocoa-500">
          {permission === "granted" &&
            "Notifications are allowed here. Some phones still only show the message inside ClearMind."}
          {permission === "denied" &&
            "Notifications are blocked in this browser, so you'll see the message inside ClearMind instead. You can change this in your browser's site settings."}
          {permission === "unsupported" &&
            "This browser doesn't support notifications, so you'll see the message inside ClearMind instead."}
          {permission === "default" &&
            "Notifications are optional. Without them you'll still see the message inside ClearMind."}
        </p>
      </section>

      {current && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-3xl bg-lavender-100 p-4 shadow-lg"
        >
          <p className="font-bold">{current.label}</p>
          {alerts.length > 1 && (
            <p className="text-xs text-cocoa-500">
              {alerts.length - 1} more waiting
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {current.test ? (
              <button
                onClick={() => removeAlert(current.id)}
                className="rounded-full bg-sage-600 px-4 py-1 text-sm font-bold text-white"
              >
                Got it
              </button>
            ) : (
              <>
                <button
                  onClick={() => markDone(current.id)}
                  className="rounded-full bg-sage-600 px-4 py-1 text-sm font-bold text-white"
                >
                  Done
                </button>
                <button
                  onClick={() => snooze(current.id)}
                  className="rounded-full bg-cream-50 px-4 py-1 text-sm font-bold"
                >
                  In 10 minutes
                </button>
                <button
                  onClick={() => moveToTomorrow(current.id)}
                  className="rounded-full bg-cream-50 px-4 py-1 text-sm font-bold"
                >
                  Tomorrow
                </button>
                <button
                  onClick={() => removeAlert(current.id)}
                  className="rounded-full bg-blush-100 px-4 py-1 text-sm font-bold"
                >
                  Dismiss
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}