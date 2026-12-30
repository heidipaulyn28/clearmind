"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Note = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updated_at: string;
};

type PendingDelete = { key: string; id: string; label: string };

const UNDO_MS = 8000;
const COLUMNS = "id,title,body,pinned,updated_at";

function noteLabel(n: { title: string; body: string }) {
  const s = n.title.trim() || n.body.trim().split("\n")[0] || "Empty note";
  return s.length > 40 ? s.slice(0, 37) + "..." : s;
}

function preview(n: Note) {
  const text = n.title.trim() ? n.body : n.body.split("\n").slice(1).join("\n");
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 120 ? flat.slice(0, 117) + "..." : flat;
}

function prettyWhen(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function Notes() {
  const [supabase] = useState(() => createClient());

  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pending, setPending] = useState<PendingDelete[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // Editor
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [status, setStatus] = useState("");

  const idRef = useRef<string | null>(null);
  const latest = useRef({ title: "", body: "", pinned: false });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const dirty = useRef(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef<number | null>(null);

  const loadNotes = useCallback(async () => {
    const { data, error } = await supabase
      .from("notes")
      .select(COLUMNS)
      .order("pinned", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) {
      setMessage(`I couldn't open your notes: ${error.message}. Nothing is lost.`);
    } else {
      setNotes(data as Note[]);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  // Put the cursor back where it belongs after a bullet is added.
  useLayoutEffect(() => {
    if (caretRef.current !== null && bodyRef.current) {
      bodyRef.current.selectionStart = caretRef.current;
      bodyRef.current.selectionEnd = caretRef.current;
      caretRef.current = null;
    }
  }, [body]);

  // ---------- AUTO-SAVE ----------

  const flush = useCallback(async () => {
    if (inFlight.current || !dirty.current) return;
    inFlight.current = true;
    dirty.current = false;
    const { title: t, body: b, pinned: p } = latest.current;

    try {
      if (idRef.current === null) {
        if (t.trim() === "" && b.trim() === "") return;
        const { data, error } = await supabase
          .from("notes")
          .insert({ title: t, body: b, pinned: p })
          .select("id")
          .single();
        if (error) throw error;
        idRef.current = data.id as string;
      } else {
        const { error } = await supabase
          .from("notes")
          .update({
            title: t,
            body: b,
            pinned: p,
            updated_at: new Date().toISOString(),
          })
          .eq("id", idRef.current);
        if (error) throw error;
      }
      setStatus("Saved ✓");
    } catch (err) {
      dirty.current = true;
      setStatus("Couldn't save yet. I'll keep trying. Your words are still here.");
      setMessage(
        `A save didn't go through: ${err instanceof Error ? err.message : "unknown problem"}. Your words are still on screen.`
      );
    } finally {
      inFlight.current = false;
      if (dirty.current && !saveTimer.current) {
        saveTimer.current = setTimeout(() => {
          saveTimer.current = null;
          flush();
        }, 3000);
      }
    }
  }, [supabase]);

  function scheduleSave() {
    dirty.current = true;
    setStatus("Writing...");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      flush();
    }, 800);
  }

  // Save right away if you switch apps or lock your phone.
  useEffect(() => {
    function onHide() {
      if (document.visibilityState === "hidden" && editing) {
        if (saveTimer.current) {
          clearTimeout(saveTimer.current);
          saveTimer.current = null;
        }
        flush();
      }
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [editing, flush]);

  async function waitUntilIdle() {
    while (inFlight.current) {
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  // ---------- OPENING AND CLOSING ----------

  function openNote(note: Note | null) {
    setMessage("");
    idRef.current = note ? note.id : null;
    const t = note ? note.title : "";
    const b = note ? note.body : "";
    const p = note ? note.pinned : false;
    latest.current = { title: t, body: b, pinned: p };
    dirty.current = false;
    setTitle(t);
    setBody(b);
    setPinned(p);
    setStatus(note ? "Saved ✓" : "");
    setEditing(true);
  }

  async function closeEditor() {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await waitUntilIdle();
    await flush();
    await waitUntilIdle();

    // A note with nothing in it isn't worth keeping.
    const { title: t, body: b } = latest.current;
    if (idRef.current && t.trim() === "" && b.trim() === "") {
      await supabase.from("notes").delete().eq("id", idRef.current);
    }

    idRef.current = null;
    setEditing(false);
    setStatus("");
    await loadNotes();
  }

  function changeTitle(value: string) {
    setTitle(value);
    latest.current.title = value;
    scheduleSave();
  }

  function changeBody(value: string) {
    setBody(value);
    latest.current.body = value;
    scheduleSave();
  }

  function togglePin() {
    const next = !pinned;
    setPinned(next);
    latest.current.pinned = next;
    scheduleSave();
  }

  // ---------- BULLETS ----------

  function applyBody(next: string, caret: number) {
    caretRef.current = caret;
    changeBody(next);
  }

  function onBodyKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    const pos = el.selectionStart;
    if (pos !== el.selectionEnd) return;

    const value = el.value;
    const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
    const line = value.slice(lineStart, pos);
    const m = line.match(/^(\s*)(•|-|\*|(\d+)\.)\s(.*)$/);
    if (!m) return;

    e.preventDefault();
    const indent = m[1];
    const marker = m[2];
    const num = m[3];
    const rest = m[4];

    if (rest.trim() === "") {
      // Enter on an empty bullet ends the list.
      applyBody(value.slice(0, lineStart) + value.slice(pos), lineStart);
      return;
    }
    const nextMarker = num ? `${Number(num) + 1}.` : marker;
    const insert = `\n${indent}${nextMarker} `;
    applyBody(
      value.slice(0, pos) + insert + value.slice(pos),
      pos + insert.length
    );
  }

  function addMarker(kind: "bullet" | "number") {
    const el = bodyRef.current;
    if (!el) return;
    const value = el.value;
    const pos = el.selectionStart;
    const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
    const lineEnd = value.indexOf("\n", pos);
    const end = lineEnd === -1 ? value.length : lineEnd;
    const line = value.slice(lineStart, end);

    if (/^\s*(•|-|\*|\d+\.)\s/.test(line)) {
      el.focus();
      return;
    }
    const marker = kind === "bullet" ? "• " : "1. ";
    applyBody(
      value.slice(0, lineStart) + marker + value.slice(lineStart),
      pos + marker.length
    );
    el.focus();
  }

  // ---------- DELETING (with Undo) ----------

  async function finishDelete(key: string, id: string) {
    timers.current.delete(key);
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) {
      setMessage(`I couldn't delete that, so I brought it back: ${error.message}`);
    } else {
      setNotes((prev) => prev.filter((n) => n.id !== id));
    }
    setPending((prev) => prev.filter((p) => p.key !== key));
  }

  function requestDelete(note: { id: string; title: string; body: string }) {
    const key = crypto.randomUUID();
    setPending((prev) => [...prev, { key, id: note.id, label: noteLabel(note) }]);
    timers.current.set(
      key,
      setTimeout(() => finishDelete(key, note.id), UNDO_MS)
    );
  }

  function undoDelete(key: string) {
    const timer = timers.current.get(key);
    if (timer) clearTimeout(timer);
    timers.current.delete(key);
    setPending((prev) => prev.filter((p) => p.key !== key));
  }

  async function deleteOpenNote() {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await waitUntilIdle();
    await flush();
    await waitUntilIdle();

    const id = idRef.current;
    if (id) {
      requestDelete({ id, title: latest.current.title, body: latest.current.body });
    }
    idRef.current = null;
    dirty.current = false;
    setEditing(false);
    setStatus("");
    await loadNotes();
  }

  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((t) => clearTimeout(t));
      active.clear();
    };
  }, []);

  // ---------- WHAT TO SHOW ----------

  const pendingIds = new Set(pending.map((p) => p.id));
  const query = searchTerm.trim().toLowerCase();
  const visible = notes.filter(
    (n) =>
      !pendingIds.has(n.id) &&
      (query === "" ||
        n.title.toLowerCase().includes(query) ||
        n.body.toLowerCase().includes(query))
  );

  const undoBar = pending.length > 0 && (
    <div className="fixed bottom-6 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-2">
      {pending.map((p) => (
        <div
          key={p.key}
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl bg-cocoa-700 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span className="min-w-0 truncate">Deleted: {p.label}</span>
          <button
            onClick={() => undoDelete(p.key)}
            className="shrink-0 rounded-full bg-cream-50 px-4 py-1 font-bold text-cocoa-700"
          >
            Undo
          </button>
        </div>
      ))}
    </div>
  );

  // ---------- THE EDITOR ----------

  if (editing) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={closeEditor}
            className="rounded-full bg-lavender-100 px-4 py-2 text-sm font-bold"
          >
            ← My notes
          </button>
          <span className="text-xs text-cocoa-500" aria-live="polite">
            {status}
          </span>
          <div className="flex gap-2">
            <button
              onClick={togglePin}
              aria-pressed={pinned}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                pinned ? "bg-butter-300" : "bg-cream-50"
              }`}
            >
              {pinned ? "📌 Pinned" : "📌 Pin"}
            </button>
            <button
              onClick={deleteOpenNote}
              className="rounded-full bg-blush-100 px-4 py-2 text-sm font-bold"
            >
              🗑️ Delete
            </button>
          </div>
        </div>

        {message && (
          <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
        )}

        <section className="rounded-3xl bg-butter-100 p-4 shadow-sm">
          <input
            type="text"
            value={title}
            maxLength={200}
            onChange={(e) => changeTitle(e.target.value)}
            placeholder="Title (optional)"
            aria-label="Title"
            className="w-full rounded-2xl bg-cream-50 px-4 py-3 text-lg font-bold focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => addMarker("bullet")}
              className="rounded-full bg-cream-50 px-4 py-2 text-sm font-bold"
            >
              • Bullet
            </button>
            <button
              onClick={() => addMarker("number")}
              className="rounded-full bg-cream-50 px-4 py-2 text-sm font-bold"
            >
              1. Numbered
            </button>
          </div>

          <textarea
            ref={bodyRef}
            value={body}
            maxLength={100000}
            onChange={(e) => changeBody(e.target.value)}
            onKeyDown={onBodyKeyDown}
            placeholder="Write whatever you like. Type a dash or a bullet to start a list."
            aria-label="Note"
            className="mt-3 min-h-[50vh] w-full resize-y rounded-2xl bg-cream-50 p-4 text-base leading-relaxed focus:outline-none"
          />
        </section>

        <p className="text-xs text-cocoa-500">
          Notes save by themselves as you type. Everything here is plain text.
        </p>
        {undoBar}
      </div>
    );
  }

  // ---------- THE LIST ----------

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">My notes 📝</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          A quiet place for longer writing, lists and ideas. It saves as you
          type.
        </p>
        <button
          onClick={() => openNote(null)}
          className="mt-3 rounded-full bg-sage-600 px-6 py-3 font-bold text-white"
        >
          + New note
        </button>
      </section>

      {message && (
        <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      <input
        type="search"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder="🔍 Search your notes"
        aria-label="Search your notes"
        className="w-full rounded-full border-2 border-butter-300 bg-cream-50 px-4 py-2 focus:outline-none focus:border-sage-600"
      />

      {loading ? (
        <p className="text-cocoa-500">Opening your notes... 🌱</p>
      ) : visible.length === 0 ? (
        <p className="text-cocoa-500">
          {notes.length === 0
            ? "No notes yet. Tap New note whenever you'd like to write. 🌸"
            : "Nothing matches that search. Try a different word. 🌱"}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((note) => (
            <li key={note.id}>
              <button
                onClick={() => openNote(note)}
                className="w-full rounded-3xl bg-cream-50 p-4 text-left shadow-sm"
              >
                <p className="font-bold">
                  {note.pinned ? "📌 " : ""}
                  {note.title.trim() || note.body.trim().split("\n")[0] || "Empty note"}
                </p>
                {preview(note) && (
                  <p className="mt-1 text-sm text-cocoa-500">{preview(note)}</p>
                )}
                <p className="mt-2 text-xs text-cocoa-500">
                  {prettyWhen(note.updated_at)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
      {undoBar}
    </div>
  );
}