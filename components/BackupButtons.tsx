"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const LISTS = ["inbox", "todo", "plan", "remember"];
const CATEGORIES = [
  "school_career",
  "personal",
  "money",
  "hobbies",
  "health",
  "ideas_future",
  "home_errands",
  "random",
  "food",
  "travel",
  "entertainment_learning",
];
const PRIORITIES = ["urgent", "high", "medium", "low", "someday"];
const STATUSES = [
  "not_started",
  "in_progress",
  "completed",
  "postponed",
  "cancelled",
];
const KINDS = ["daily", "gratitude", "worries", "lessons"];
const MOODS = ["great", "good", "okay", "low", "hard"];
const GOAL_KINDS = ["goal", "bucket"];
const GOAL_AREAS = [
  "personal",
  "career",
  "financial",
  "travel",
  "hobby",
  "experience",
  "skill",
  "home",
  "business",
  "living",
  "health",
  "other",
];
const GOAL_STATUSES = ["dreaming", "in_progress", "achieved", "paused"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

type Raw = Record<string, unknown>;

function isRaw(v: unknown): v is Raw {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function pick(v: unknown, allowed: string[]): string | null {
  return typeof v === "string" && allowed.includes(v) ? v : null;
}

function dateOnly(v: unknown): string | null {
  return typeof v === "string" && DATE_PATTERN.test(v) ? v : null;
}

function timeOnly(v: unknown): string | null {
  return typeof v === "string" && TIME_PATTERN.test(v) ? v : null;
}

function isoOrNull(v: unknown): string | null {
  return typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null;
}

function isoOrNow(v: unknown): string {
  return isoOrNull(v) ?? new Date().toISOString();
}

function wholeNumber(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isInteger(v) ? v : fallback;
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

// Removes the owner id so a backup never carries account details.
function stripOwner(rows: unknown[]): Raw[] {
  return rows.filter(isRaw).map((r) => {
    const copy = { ...r };
    delete copy.user_id;
    return copy;
  });
}

export default function BackupButtons() {
  const [supabase] = useState(() => createClient());
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [includeJournal, setIncludeJournal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [readyFile, setReadyFile] = useState<File | null>(null);

  // Reads every row of a table, 1000 at a time.
  async function fetchAll(table: string): Promise<Raw[]> {
    const all: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      all.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return stripOwner(all);
  }

  function downloadBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function shareFile(file: File) {
    try {
      await navigator.share({ files: [file], title: "ClearMind backup" });
      setReadyFile(null);
      setMessage(
        "Shared! If you chose Google Drive, your backup is now in your Drive. \u{1F4BE}"
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessage("Okay, nothing was saved this time. That's fine!");
      } else if (err instanceof DOMException && err.name === "NotAllowedError") {
        setReadyFile(file);
        setMessage("Your backup is ready. Tap the pink button to send it to Google Drive.");
      } else {
        downloadBlob(file, file.name);
        setMessage(
          "Sharing didn't work here, so I downloaded the file instead. Open drive.google.com and drag it in."
        );
      }
    }
  }

  async function shareBackup(file: File, summary: string) {
    const canShare =
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] });
    if (!canShare) {
      downloadBlob(file, file.name);
      setMessage(
        `This device can't open the share menu, so I downloaded your backup (${summary}). To put it in Google Drive, open drive.google.com and drag the file in.`
      );
      return;
    }
    await shareFile(file);
  }

  async function exportBackup(mode: "download" | "share" = "download") {
    setMessage("");
    setBusy(true);
    try {
      const thoughts = await fetchAll("brain_dumps");
      const subtasks = await fetchAll("subtasks");
      const notes = await fetchAll("notes");
      const goals = await fetchAll("goals");
      const goalMilestones = await fetchAll("goal_milestones");
      const habits = await fetchAll("habits");
      const habitCheckins = await fetchAll("habit_checkins");
      const focusSessions = await fetchAll("focus_sessions");
      const customCategories = await fetchAll("custom_categories");
      const journal = includeJournal ? await fetchAll("journal_entries") : [];
      const reflections = includeJournal ? await fetchAll("reflections") : [];

      const total =
        thoughts.length +
        notes.length +
        goals.length +
        habits.length +
        focusSessions.length +
        journal.length;
      if (total === 0) {
        setMessage("There's nothing to back up yet. 🌱");
        return;
      }

      const backup: Raw = {
        app: "clearmind",
        version: 6,
        exportedAt: new Date().toISOString(),
        thoughts,
        subtasks,
        notes,
        goals,
        goalMilestones,
        habits,
        habitCheckins,
        focusSessions,
        customCategories,
      };
      if (includeJournal) {
        backup.journal = journal;
        backup.reflections = reflections;
      }

      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const date = new Date().toISOString().slice(0, 10);
      const fileName = `clearmind-backup-${date}${includeJournal ? "-with-journal" : ""}.json`;

      if (mode === "share") {
        setReadyFile(null);
        await shareBackup(
          new File([blob], fileName, { type: "application/json" }),
          `${thoughts.length} thoughts, ${notes.length} notes, ${goals.length} goals`
        );
        return;
      }
      downloadBlob(blob, fileName);

      setMessage(
        `Backup downloaded: ${thoughts.length} thoughts, ${subtasks.length} steps, ${notes.length} notes, ${goals.length} goals, ${habits.length} habits, ${focusSessions.length} focus sessions${
          includeJournal ? `, ${journal.length} journal entries` : ""
        }. Keep that file somewhere safe. 💾 (Dream board pictures aren't in the file. They stay safe in your account.)`
      );
    } catch (err) {
      setMessage(
        `I couldn't make the backup: ${err instanceof Error ? err.message : "something went wrong"}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function restore(table: string, rows: Raw[], onConflict = "id") {
    if (rows.length === 0) return null;
    // ignoreDuplicates: anything you already have is left untouched.
    const { error } = await supabase
      .from(table)
      .upsert(rows, { onConflict, ignoreDuplicates: true });
    return error ? error.message : null;
  }

  async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage("");
    setBusy(true);

    try {
      const parsed: unknown = JSON.parse(await file.text());

      let thoughtsIn: unknown[] = [];
      let stepsIn: unknown[] = [];
      let notesIn: unknown[] = [];
      let goalsIn: unknown[] = [];
      let milestonesIn: unknown[] = [];
      let habitsIn: unknown[] = [];
      let checkinsIn: unknown[] = [];
      let focusIn: unknown[] = [];
      let journalIn: unknown[] = [];
      let customCatsIn: unknown[] = [];
      let reflectionsIn: unknown[] = [];

      if (Array.isArray(parsed)) {
        // The oldest backup files are just a list of thoughts.
        thoughtsIn = parsed;
      } else if (isRaw(parsed) && parsed.app === "clearmind") {
        thoughtsIn = list(parsed.thoughts);
        stepsIn = list(parsed.subtasks);
        notesIn = list(parsed.notes);
        goalsIn = list(parsed.goals);
        milestonesIn = list(parsed.goalMilestones);
        habitsIn = list(parsed.habits);
        checkinsIn = list(parsed.habitCheckins);
        focusIn = list(parsed.focusSessions);
        journalIn = list(parsed.journal);
        customCatsIn = list(parsed.customCategories);
        reflectionsIn = list(parsed.reflections);
      } else {
        setMessage("That file doesn't look like a ClearMind backup.");
        return;
      }

      // My own categories
      const customCatRows = customCatsIn.filter(isRaw).flatMap((c) => {
        const id = str(c.id);
        const label = str(c.label);
        if (!id || !label) return [];
        const emoji =
          typeof c.emoji === "string" && c.emoji.length > 0 && c.emoji.length <= 16
            ? c.emoji
            : "\u{1F3F7}\uFE0F";
        return [
          { id, label: label.slice(0, 30), emoji, created_at: isoOrNow(c.created_at) },
        ];
      });
      const customCatIds = new Set(customCatRows.map((c) => c.id));

      // Thoughts
      const thoughtRows = thoughtsIn.filter(isRaw).flatMap((t) => {
        const id = str(t.id);
        const text = str(t.text);
        if (!id || !text) return [];
        const created = isoOrNow(t.created_at ?? t.createdAt);
        const done = t.done === true;
        return [
          {
            id,
            text,
            list: pick(t.list, LISTS) ?? "inbox",
            done,
            status:
              pick(t.status, STATUSES) ?? (done ? "completed" : "not_started"),
            priority: pick(t.priority, PRIORITIES),
            category: pick(t.category, CATEGORIES),
            title: str(t.title),
            top_for: dateOnly(t.top_for),
            due_date: dateOnly(t.due_date),
            due_time: timeOnly(t.due_time), repeat_rule: pick(t.repeat_rule, ["daily", "weekdays", "weekly", "monthly", "yearly"]), series_id: str(t.series_id),
            custom_category_id: (() => {
              const c = str(t.custom_category_id);
              return c && customCatIds.has(c) ? c : null;
            })(),
            sort_order:
              typeof t.sort_order === "number" && Number.isFinite(t.sort_order)
                ? t.sort_order
                : null,
            completed_at: done ? isoOrNull(t.completed_at) : null,
            created_at: created,
            updated_at: isoOrNow(t.updated_at ?? t.updatedAt ?? created),
          },
        ];
      });

      const anythingElse =
        notesIn.length +
        goalsIn.length +
        habitsIn.length +
        focusIn.length +
        journalIn.length;
      if (thoughtsIn.length > 0 && thoughtRows.length === 0 && anythingElse === 0) {
        setMessage("That file doesn't look like a ClearMind backup.");
        return;
      }
      const thoughtIds = new Set(thoughtRows.map((t) => t.id));

      // Steps
      const stepRows = stepsIn.filter(isRaw).flatMap((s) => {
        const id = str(s.id);
        const thoughtId = str(s.thought_id);
        const text = str(s.text);
        if (!id || !thoughtId || !text || !thoughtIds.has(thoughtId)) return [];
        const done = s.done === true;
        return [
          {
            id,
            thought_id: thoughtId,
            text,
            done,
            position: wholeNumber(s.position, 0),
            completed_at: done ? isoOrNull(s.completed_at) : null,
            created_at: isoOrNow(s.created_at),
          },
        ];
      });

      // Notes
      const noteRows = notesIn.filter(isRaw).flatMap((n) => {
        const id = str(n.id);
        if (!id) return [];
        const title = typeof n.title === "string" ? n.title.slice(0, 200) : "";
        const body = typeof n.body === "string" ? n.body.slice(0, 100000) : "";
        if (title.trim() === "" && body.trim() === "") return [];
        const created = isoOrNow(n.created_at);
        return [
          {
            id,
            title,
            body,
            pinned: n.pinned === true,
            created_at: created,
            updated_at: isoOrNow(n.updated_at ?? created),
          },
        ];
      });

      // Goals and milestones
      const goalRows = goalsIn.filter(isRaw).flatMap((g) => {
        const id = str(g.id);
        const title = str(g.title);
        if (!id || !title) return [];
        const status = pick(g.status, GOAL_STATUSES) ?? "dreaming";
        const created = isoOrNow(g.created_at);
        return [
          {
            id,
            kind: pick(g.kind, GOAL_KINDS) ?? "goal",
            area: pick(g.area, GOAL_AREAS),
            title,
            description: str(g.description),
            target_date: dateOnly(g.target_date),
            status,
            achieved_at: status === "achieved" ? isoOrNull(g.achieved_at) : null,
            created_at: created,
            updated_at: isoOrNow(g.updated_at ?? created),
          },
        ];
      });
      const goalIds = new Set(goalRows.map((g) => g.id));

      const milestoneRows = milestonesIn.filter(isRaw).flatMap((m) => {
        const id = str(m.id);
        const goalId = str(m.goal_id);
        const text = str(m.text);
        if (!id || !goalId || !text || !goalIds.has(goalId)) return [];
        return [
          {
            id,
            goal_id: goalId,
            text,
            done: m.done === true,
            position: wholeNumber(m.position, 0),
            created_at: isoOrNow(m.created_at),
          },
        ];
      });

      // Habits and check-ins
      const habitRows = habitsIn.filter(isRaw).flatMap((h) => {
        const id = str(h.id);
        const name = str(h.name);
        if (!id || !name) return [];
        const emoji =
          typeof h.emoji === "string" && h.emoji.length > 0 && h.emoji.length <= 8
            ? h.emoji
            : null;
        const target = wholeNumber(h.weekly_target, 0);
        return [
          {
            id,
            name,
            emoji,
            weekly_target: target >= 1 && target <= 7 ? target : null,
            active: h.active !== false,
            position: wholeNumber(h.position, 0),
            created_at: isoOrNow(h.created_at),
          },
        ];
      });
      const habitIds = new Set(habitRows.map((h) => h.id));

      const checkinRows = checkinsIn.filter(isRaw).flatMap((c) => {
        const habitId = str(c.habit_id);
        const day = dateOnly(c.day);
        if (!habitId || !day || !habitIds.has(habitId)) return [];
        return [{ habit_id: habitId, day, created_at: isoOrNow(c.created_at) }];
      });

      // Focus sessions
      const focusRows = focusIn.filter(isRaw).flatMap((f) => {
        const id = str(f.id);
        const minutes = wholeNumber(f.minutes, 0);
        const planned = wholeNumber(f.planned_minutes, minutes);
        if (!id || minutes < 1 || minutes > 240 || planned < 1 || planned > 240) {
          return [];
        }
        const thoughtId = str(f.thought_id);
        const finished = isoOrNow(f.finished_at);
        return [
          {
            id,
            thought_id: thoughtId && thoughtIds.has(thoughtId) ? thoughtId : null,
            minutes,
            planned_minutes: planned,
            finished_at: finished,
            created_at: isoOrNow(f.created_at ?? finished),
          },
        ];
      });

      // Reflections (private, like the journal)
      const reflectionRows = reflectionsIn.filter(isRaw).flatMap((r) => {
        const period = pick(r.period, ["month", "year"]);
        const key = str(r.period_key);
        if (!period || !key || !/^\d{4}(-\d{2})?$/.test(key)) return [];
        const created = isoOrNow(r.created_at);
        const clip = (v: unknown) => (typeof v === "string" ? v.slice(0, 20000) : null);
        return [
          {
            period,
            period_key: key,
            highlights: clip(r.highlights),
            lessons: clip(r.lessons),
            hopes: clip(r.hopes),
            created_at: created,
            updated_at: isoOrNow(r.updated_at ?? created),
          },
        ];
      });

      // Journal entries
      const journalRows = journalIn.filter(isRaw).flatMap((j) => {
        const id = str(j.id);
        const body = str(j.body);
        if (!id || !body) return [];
        const created = isoOrNow(j.created_at);
        return [
          {
            id,
            body,
            kind: pick(j.kind, KINDS) ?? "daily",
            mood: pick(j.mood, MOODS),
            entry_date: dateOnly(j.entry_date) ?? created.slice(0, 10),
            created_at: created,
            updated_at: isoOrNow(j.updated_at ?? created),
          },
        ];
      });

      // Put things back in an order that keeps everything connected.
      const steps: [string, string, Raw[], string?][] = [
        ["my own categories", "custom_categories", customCatRows],
        ["thoughts", "brain_dumps", thoughtRows],
        ["steps", "subtasks", stepRows],
        ["notes", "notes", noteRows],
        ["goals", "goals", goalRows],
        ["milestones", "goal_milestones", milestoneRows],
        ["habits", "habits", habitRows],
        ["habit check-ins", "habit_checkins", checkinRows, "habit_id,day"],
        ["focus sessions", "focus_sessions", focusRows],
        ["journal entries", "journal_entries", journalRows],
        ["reflections", "reflections", reflectionRows, "user_id,period,period_key"],
      ];

      for (const [niceName, table, rows, conflict] of steps) {
        const problem = await restore(table, rows, conflict ?? "id");
        if (problem) {
          setMessage(
            `I restored everything before your ${niceName}, but then hit a problem: ${problem}. Nothing already in your account was changed.`
          );
          return;
        }
      }

      setMessage(
        `Checked ${thoughtRows.length} thoughts, ${stepRows.length} steps, ${noteRows.length} notes, ${goalRows.length} goals, ${habitRows.length} habits, ${focusRows.length} focus sessions and ${journalRows.length} journal entries. Anything missing was added. Refreshing... 🌸`
      );
      setTimeout(() => window.location.reload(), 1500);
    } catch {
      setMessage("Sorry, I couldn't read that file.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return (
    <div className="rounded-3xl bg-pond-100 p-5">
      <h2 className="text-lg font-bold">Backup</h2>
      <p className="mt-1 text-sm text-cocoa-500">
        Your thoughts, notes, goals, habits and focus time are saved in your
        account. A downloaded copy is an extra safety net. Restoring adds back
        anything missing and never changes what you already have. Dream board
        pictures stay safe in your account and aren&apos;t in the file.
      </p>

      <label className="mt-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={includeJournal}
          onChange={(e) => setIncludeJournal(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-sage-600"
        />
        <span>
          Include my private journal and reflections in the backup file. (The file will contain
          your personal writing, so keep it somewhere safe.)
        </span>
      </label>

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={() => exportBackup("download")}
          disabled={busy}
          className="rounded-full bg-sage-600 px-5 py-2 font-bold text-white disabled:opacity-40"
        >
          Download backup
        </button>
        <button
          onClick={() => exportBackup("share")}
          disabled={busy}
          className="rounded-full bg-butter-300 px-5 py-2 font-bold text-cocoa-700 disabled:opacity-40"
        >
          Save to Google Drive
        </button>
        {readyFile && (
          <button
            onClick={() => shareFile(readyFile)}
            className="rounded-full bg-blush-300 px-5 py-2 font-bold text-cocoa-700"
          >
            Send it to Drive now
          </button>
        )}
        <button
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className="rounded-full bg-lavender-100 px-5 py-2 font-bold disabled:opacity-40"
        >
          Restore from backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          onChange={importBackup}
          className="hidden"
        />
      </div>

      <p className="mt-2 text-xs text-cocoa-500">
        On a phone, &quot;Save to Google Drive&quot; opens the share menu, and you pick Drive
        there. On a computer it downloads the file, and you can drag it into
        drive.google.com.
      </p>

      {message && <p className="mt-3 text-sm">{message}</p>}
    </div>
  );
}