"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Kind = "daily" | "gratitude" | "worries" | "lessons";
type Mood = "great" | "good" | "okay" | "low" | "hard";

type Entry = {
  id: string;
  kind: Kind;
  mood: Mood | null;
  body: string;
  entry_date: string;
  created_at: string;
  updated_at: string;
};

const KINDS: { key: Kind; label: string; emoji: string; prompts: string[] }[] = [
  {
    key: "daily",
    label: "Daily",
    emoji: "☀️",
    prompts: [
      "What was today like?",
      "What's one small thing that happened today?",
      "What would make tomorrow feel a little lighter?",
    ],
  },
  {
    key: "gratitude",
    label: "Gratitude",
    emoji: "🌼",
    prompts: [
      "What's one thing you're thankful for today?",
      "Who or what made today a little better?",
      "What's something small that felt good?",
    ],
  },
  {
    key: "worries",
    label: "Worries",
    emoji: "☁️",
    prompts: [
      "What's on your mind that you'd like to set down for a moment?",
      "What feels heavy right now?",
      "What would you tell a friend who felt this way?",
    ],
  },
  {
    key: "lessons",
    label: "Lessons",
    emoji: "🌱",
    prompts: [
      "What did you learn recently?",
      "What would you do differently next time?",
      "What are you proud of figuring out?",
    ],
  },
];

const MOODS: { key: Mood; label: string; emoji: string }[] = [
  { key: "great", label: "Great", emoji: "😊" },
  { key: "good", label: "Good", emoji: "🙂" },
  { key: "okay", label: "Okay", emoji: "😐" },
  { key: "low", label: "Low", emoji: "😔" },
  { key: "hard", label: "Hard day", emoji: "😣" },
];

// Today's date in YOUR time zone, like 2026-12-28.
function localToday() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function prettyDate(dateText: string) {
  return new Date(`${dateText}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function Journal() {
  const [supabase] = useState(() => createClient());

  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [body, setBody] = useState("");
  const [kind, setKind] = useState<Kind>("daily");
  const [mood, setMood] = useState<Mood | null>(null);
  const [promptIndex, setPromptIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editKind, setEditKind] = useState<Kind>("daily");
  const [editMood, setEditMood] = useState<Mood | null>(null);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("journal_entries")
        .select("*")
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) {
        setErrorMessage(
          `I couldn't open your journal: ${error.message}. Your entries are not lost. Try refreshing.`
        );
      } else {
        setEntries(data as Entry[]);
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  const currentKind = KINDS.find((k) => k.key === kind)!;

  function showAnIdea() {
    const count = currentKind.prompts.length;
    setPromptIndex((prev) => {
      if (prev === null) return 0;
      return (prev + 1) % count;
    });
  }

  async function saveEntry() {
    const trimmed = body.trim();
    if (trimmed === "") return;
    setErrorMessage("");
    setSaving(true);

    const { data, error } = await supabase
      .from("journal_entries")
      .insert({
        body: trimmed,
        kind,
        mood,
        entry_date: localToday(),
      })
      .select()
      .single();

    setSaving(false);

    if (error) {
      setErrorMessage(
        `Your entry wasn't saved: ${error.message}. It's still in the box, so nothing is lost.`
      );
      return;
    }

    setEntries((prev) => [data as Entry, ...prev]);
    setBody("");
    setMood(null);
    setPromptIndex(null);
  }

  function startEdit(entry: Entry) {
    setEditingId(entry.id);
    setEditBody(entry.body);
    setEditKind(entry.kind);
    setEditMood(entry.mood);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditBody("");
  }

  async function saveEdit() {
    const trimmed = editBody.trim();
    if (trimmed === "" || !editingId) return;
    setErrorMessage("");

    const { data, error } = await supabase
      .from("journal_entries")
      .update({
        body: trimmed,
        kind: editKind,
        mood: editMood,
        updated_at: new Date().toISOString(),
      })
      .eq("id", editingId)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't save your changes: ${error.message}`);
      return;
    }
    setEntries((prev) =>
      prev.map((e) => (e.id === editingId ? (data as Entry) : e))
    );
    cancelEdit();
  }

  async function deleteEntry(id: string) {
    const sure = window.confirm(
      "Delete this journal entry? This can't be undone."
    );
    if (!sure) return;
    setErrorMessage("");

    const { error } = await supabase
      .from("journal_entries")
      .delete()
      .eq("id", id);
    if (error) {
      setErrorMessage(`I couldn't delete that: ${error.message}`);
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }

  const query = searchTerm.trim().toLowerCase();
  const visible = entries.filter((e) => {
    if (kindFilter !== "all" && e.kind !== kindFilter) return false;
    if (query !== "" && !e.body.toLowerCase().includes(query)) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-lavender-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">My journal 📔</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          A private space just for you. It&apos;s never turned into tasks and
          never sent to the AI. Write as much or as little as you like.
        </p>
      </section>

      {errorMessage && (
        <p className="rounded-2xl bg-blush-100 p-3 text-sm">{errorMessage}</p>
      )}

      {/* WRITE */}
      <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              key={k.key}
              onClick={() => {
                setKind(k.key);
                setPromptIndex(null);
              }}
              aria-pressed={kind === k.key}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                kind === k.key ? "bg-sage-600 text-white" : "bg-cream-50"
              }`}
            >
              {k.emoji} {k.label}
            </button>
          ))}
        </div>

        {promptIndex !== null && (
          <p className="mt-3 rounded-2xl bg-cream-50 p-3 text-sm italic">
            {currentKind.prompts[promptIndex]}
          </p>
        )}

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write whatever is on your heart. There's no right way."
          rows={6}
          className="mt-3 w-full resize-y rounded-2xl border-2 border-butter-300 bg-cream-50 p-4 text-base focus:outline-none focus:border-sage-600"
        />

        <div className="mt-3">
          <p className="text-sm text-cocoa-500">How are you feeling? (optional)</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <button
                key={m.key}
                onClick={() => setMood(mood === m.key ? null : m.key)}
                aria-pressed={mood === m.key}
                className={`rounded-full px-3 py-1 text-sm ${
                  mood === m.key ? "bg-pond-300 font-bold" : "bg-cream-50"
                }`}
              >
                {m.emoji} {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={saveEntry}
            disabled={body.trim() === "" || saving}
            className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save entry"}
          </button>
          <button
            onClick={showAnIdea}
            className="rounded-full bg-lavender-100 px-6 py-3 font-bold"
          >
            Need a gentle idea?
          </button>
        </div>
      </section>

      {/* READ */}
      <section className="rounded-3xl bg-cream-50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 Search your journal"
            aria-label="Search your journal"
            className="min-w-0 flex-1 rounded-full border-2 border-butter-300 bg-white px-4 py-2 focus:outline-none focus:border-sage-600"
          />
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as Kind | "all")}
            aria-label="Show entry type"
            className="rounded-full bg-lavender-100 px-3 py-2 text-sm"
          >
            <option value="all">All types</option>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.emoji} {k.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="mt-4 text-cocoa-500">Opening your journal... 🌱</p>
        ) : visible.length === 0 ? (
          <p className="mt-4 text-cocoa-500">
            {entries.length === 0
              ? "Your journal is empty. Whenever you feel like it, this space is here. 🌸"
              : "Nothing found. Try a different word or type. 🌱"}
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {visible.map((entry) => {
              const k = KINDS.find((x) => x.key === entry.kind);
              const m = MOODS.find((x) => x.key === entry.mood);
              return (
                <li key={entry.id} className="rounded-2xl bg-white p-4">
                  {editingId === entry.id ? (
                    <div>
                      <div className="flex flex-wrap gap-2">
                        {KINDS.map((opt) => (
                          <button
                            key={opt.key}
                            onClick={() => setEditKind(opt.key)}
                            aria-pressed={editKind === opt.key}
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              editKind === opt.key
                                ? "bg-sage-600 text-white"
                                : "bg-cream-50"
                            }`}
                          >
                            {opt.emoji} {opt.label}
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={6}
                        className="mt-3 w-full resize-y rounded-2xl border-2 border-sage-300 bg-white p-3 focus:outline-none focus:border-sage-600"
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        {MOODS.map((opt) => (
                          <button
                            key={opt.key}
                            onClick={() =>
                              setEditMood(editMood === opt.key ? null : opt.key)
                            }
                            aria-pressed={editMood === opt.key}
                            className={`rounded-full px-3 py-1 text-xs ${
                              editMood === opt.key
                                ? "bg-pond-300 font-bold"
                                : "bg-cream-50"
                            }`}
                          >
                            {opt.emoji} {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={saveEdit}
                          disabled={editBody.trim() === ""}
                          className="rounded-full bg-sage-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                        >
                          Save changes
                        </button>
                        <button
                          onClick={cancelEdit}
                          className="rounded-full bg-lavender-100 px-4 py-2 text-sm font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-cocoa-500">
                        <span>{prettyDate(entry.entry_date)}</span>
                        {k && (
                          <span className="rounded-full bg-lavender-100 px-3 py-1 font-bold text-cocoa-700">
                            {k.emoji} {k.label}
                          </span>
                        )}
                        {m && (
                          <span className="rounded-full bg-pond-100 px-3 py-1 font-bold text-cocoa-700">
                            {m.emoji} {m.label}
                          </span>
                        )}
                        {entry.updated_at !== entry.created_at && (
                          <span>· edited</span>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap">{entry.body}</p>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => startEdit(entry)}
                          className="rounded-full bg-pond-100 px-3 py-1 text-sm"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteEntry(entry.id)}
                          className="rounded-full bg-blush-100 px-3 py-1 text-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}