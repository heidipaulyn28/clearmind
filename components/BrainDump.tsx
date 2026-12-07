"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ListName = "inbox" | "todo" | "plan" | "remember";

type Thought = {
  id: string;
  text: string;
  list: ListName;
  done: boolean;
  created_at: string;
  updated_at: string;
};

// The old browser-saved format, only used for copying thoughts over.
type OldThought = {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  list?: ListName;
  done?: boolean;
};

const OLD_STORAGE_KEY = "clearmind-thoughts";

const LISTS: { key: ListName; label: string; emoji: string }[] = [
  { key: "inbox", label: "Inbox", emoji: "📥" },
  { key: "todo", label: "To-Do", emoji: "✅" },
  { key: "plan", label: "To Plan", emoji: "🗓️" },
  { key: "remember", label: "To Remember", emoji: "💭" },
];

const EMPTY_MESSAGES: Record<ListName, string> = {
  inbox: "Nothing here yet. Whatever's on your mind can go in the box above. 🌱",
  todo: "No to-dos yet. Move a thought here when it's something to do.",
  plan: "Nothing to plan yet. Bigger ideas that need steps can live here.",
  remember: "Nothing to remember yet. Facts and little notes can live here.",
};

function readOldThoughts(): OldThought[] {
  try {
    const saved = localStorage.getItem(OLD_STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed)
      ? parsed.filter(
          (t) => typeof t?.id === "string" && typeof t?.text === "string"
        )
      : [];
  } catch {
    return [];
  }
}

export default function BrainDump() {
  const [supabase] = useState(() => createClient());

  const [text, setText] = useState("");
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [activeTab, setActiveTab] = useState<ListName>("inbox");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [hideDone, setHideDone] = useState(false);

  const [oldCount, setOldCount] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");

  // Load thoughts from the database when the page opens.
  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("brain_dumps")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        setErrorMessage(
          `I couldn't load your thoughts: ${error.message}. Your thoughts are not lost. Try refreshing.`
        );
      } else {
        setThoughts(data as Thought[]);
      }
      setLoading(false);
    }
    load();
    setOldCount(readOldThoughts().length);
  }, [supabase]);

  async function saveThought() {
    const trimmed = text.trim();
    if (trimmed === "") return;
    setErrorMessage("");

    const { data, error } = await supabase
      .from("brain_dumps")
      .insert({ text: trimmed })
      .select()
      .single();

    if (error) {
      setErrorMessage(
        `Your thought wasn't saved: ${error.message}. It's still in the box, so nothing is lost.`
      );
      return; // keep the text in the box so nothing is lost
    }

    setThoughts([data as Thought, ...thoughts]);
    setText("");
    setSearchTerm("");
    setActiveTab("inbox");
  }

  async function deleteThought(id: string) {
    const sure = window.confirm("Delete this thought? This can't be undone.");
    if (!sure) return;
    setErrorMessage("");

    const { error } = await supabase.from("brain_dumps").delete().eq("id", id);
    if (error) {
      setErrorMessage(`I couldn't delete that: ${error.message}`);
      return;
    }
    setThoughts(thoughts.filter((t) => t.id !== id));
  }

  function startEdit(thought: Thought) {
    setEditingId(thought.id);
    setEditText(thought.text);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditText("");
  }

  async function saveEdit() {
    const trimmed = editText.trim();
    if (trimmed === "" || !editingId) return;
    setErrorMessage("");

    const { data, error } = await supabase
      .from("brain_dumps")
      .update({ text: trimmed, updated_at: new Date().toISOString() })
      .eq("id", editingId)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't save your changes: ${error.message}`);
      return;
    }
    setThoughts(thoughts.map((t) => (t.id === editingId ? (data as Thought) : t)));
    cancelEdit();
  }

  async function moveThought(id: string, list: ListName) {
    setErrorMessage("");
    const { data, error } = await supabase
      .from("brain_dumps")
      .update({ list })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't move that: ${error.message}`);
      return;
    }
    setThoughts(thoughts.map((t) => (t.id === id ? (data as Thought) : t)));
  }

  async function toggleDone(thought: Thought) {
    setErrorMessage("");
    const { data, error } = await supabase
      .from("brain_dumps")
      .update({ done: !thought.done })
      .eq("id", thought.id)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    setThoughts(thoughts.map((t) => (t.id === thought.id ? (data as Thought) : t)));
  }

  // Copies thoughts from this browser into the database. Deletes nothing.
  async function importOldThoughts() {
    setImporting(true);
    setImportMessage("");

    const rows = readOldThoughts().map((t) => ({
      id: t.id,
      text: t.text,
      list: t.list ?? "inbox",
      done: t.done ?? false,
      created_at: t.createdAt,
      updated_at: t.updatedAt ?? t.createdAt,
    }));

    const { error } = await supabase
      .from("brain_dumps")
      .upsert(rows, { onConflict: "id", ignoreDuplicates: true });

    if (error) {
      setImportMessage(
        `That didn't work: ${error.message}. Your old thoughts are still safe in this browser.`
      );
      setImporting(false);
      return;
    }

    const { data } = await supabase
      .from("brain_dumps")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setThoughts(data as Thought[]);

    setImportMessage(
      "Done! Your old thoughts are now in your account. 🌸 A copy also stays in this browser."
    );
    setImporting(false);
  }

  function openTab(list: ListName) {
    setActiveTab(list);
    setSearchTerm("");
  }

  // --- Work out what to show ---
  const query = searchTerm.trim().toLowerCase();
  const isSearching = query !== "";

  let visibleThoughts = isSearching
    ? thoughts.filter((t) => t.text.toLowerCase().includes(query))
    : thoughts.filter((t) => t.list === activeTab);

  if (!isSearching && activeTab === "todo" && hideDone) {
    visibleThoughts = visibleThoughts.filter((t) => !t.done);
  }

  const todoTotal = thoughts.filter((t) => t.list === "todo").length;
  const todoDone = thoughts.filter((t) => t.list === "todo" && t.done).length;

  return (
    <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
      <h2 className="text-xl font-bold">What&apos;s on your mind today?</h2>

      {oldCount > 0 && !importMessage.startsWith("Done") && (
        <div className="mt-3 rounded-2xl bg-pond-100 p-4 text-sm">
          <p>
            I found {oldCount} thought{oldCount === 1 ? "" : "s"} saved in this
            browser. Want to copy {oldCount === 1 ? "it" : "them"} into your
            account? Nothing gets deleted. 💾
          </p>
          <button
            onClick={importOldThoughts}
            disabled={importing}
            className="mt-2 rounded-full bg-sage-600 px-5 py-2 font-bold text-white disabled:opacity-40"
          >
            {importing ? "Copying..." : "Copy them to my account"}
          </button>
        </div>
      )}
      {importMessage && <p className="mt-3 text-sm">{importMessage}</p>}

      {errorMessage && (
        <p className="mt-3 rounded-2xl bg-blush-100 p-3 text-sm">
          {errorMessage}
        </p>
      )}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Write anything. You don't have to sort it yet."
        rows={4}
        className="mt-3 w-full resize-none rounded-2xl border-2 border-butter-300 bg-cream-50 p-4 text-base focus:outline-none focus:border-sage-600"
      />

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={saveThought}
          disabled={text.trim() === ""}
          className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
        >
          Save thought
        </button>

        <button
          disabled
          className="rounded-full bg-lavender-100 px-6 py-3 font-bold text-cocoa-500 opacity-70"
          title="Coming soon"
        >
          Organize My Thoughts ♡ (coming soon)
        </button>
      </div>

      <div className="mt-6 flex items-center gap-2">
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="🔍 Search all your thoughts"
          aria-label="Search all your thoughts"
          className="w-full rounded-full border-2 border-butter-300 bg-cream-50 px-4 py-2 focus:outline-none focus:border-sage-600"
        />
        {isSearching && (
          <button
            onClick={() => setSearchTerm("")}
            className="shrink-0 rounded-full bg-lavender-100 px-4 py-2 text-sm font-bold"
          >
            Clear
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {LISTS.map((list) => {
          const count = thoughts.filter((t) => t.list === list.key).length;
          const isActive = !isSearching && activeTab === list.key;
          return (
            <button
              key={list.key}
              onClick={() => openTab(list.key)}
              aria-pressed={isActive}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                isActive ? "bg-sage-600 text-white" : "bg-cream-50"
              }`}
            >
              {list.emoji} {list.label} ({count})
            </button>
          );
        })}
      </div>

      {isSearching && (
        <p className="mt-3 text-sm text-cocoa-500">
          Found {visibleThoughts.length} in all lists 🔍
        </p>
      )}

      {!isSearching && activeTab === "todo" && todoTotal > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-cocoa-500">
          <span>
            {todoDone} of {todoTotal} done 🌱
          </span>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
              className="h-4 w-4 accent-sage-600"
            />
            Hide done
          </label>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-cocoa-500">Opening your thoughts... 🌱</p>
      ) : visibleThoughts.length === 0 ? (
        <p className="mt-4 text-cocoa-500">
          {isSearching
            ? `Nothing found for "${searchTerm.trim()}". Try a different word. 🌱`
            : hideDone && activeTab === "todo" && todoTotal > 0
            ? "Everything here is done. Lovely work! 🌸"
            : EMPTY_MESSAGES[activeTab]}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {visibleThoughts.map((thought) => {
            const home = LISTS.find((l) => l.key === thought.list);
            return (
              <li key={thought.id} className="rounded-2xl bg-cream-50 p-4">
                {editingId === thought.id ? (
                  <div>
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      rows={3}
                      className="w-full resize-none rounded-2xl border-2 border-sage-300 bg-white p-3 focus:outline-none focus:border-sage-600"
                    />
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={saveEdit}
                        disabled={editText.trim() === ""}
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
                    {isSearching && home && (
                      <span className="mb-2 inline-block rounded-full bg-sage-100 px-3 py-1 text-xs font-bold">
                        {home.emoji} {home.label}
                      </span>
                    )}
                    <div className="flex items-start gap-3">
                      {thought.list === "todo" && (
                        <input
                          type="checkbox"
                          checked={thought.done}
                          onChange={() => toggleDone(thought)}
                          aria-label="Mark as done"
                          className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
                        />
                      )}
                      <div>
                        <p
                          className={`whitespace-pre-wrap ${
                            thought.list === "todo" && thought.done
                              ? "text-cocoa-500 line-through"
                              : ""
                          }`}
                        >
                          {thought.text}
                        </p>
                        <p className="mt-1 text-xs text-cocoa-500">
                          {new Date(thought.created_at).toLocaleString()}
                          {thought.updated_at !== thought.created_at
                            ? " · edited"
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label className="text-sm text-cocoa-500">
                        Move to:{" "}
                        <select
                          value={thought.list}
                          onChange={(e) =>
                            moveThought(thought.id, e.target.value as ListName)
                          }
                          className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                        >
                          {LISTS.map((list) => (
                            <option key={list.key} value={list.key}>
                              {list.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        onClick={() => startEdit(thought)}
                        className="rounded-full bg-pond-100 px-3 py-1 text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteThought(thought.id)}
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
  );
}