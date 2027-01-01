"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ListName = "inbox" | "todo" | "plan" | "remember";

type CategoryKey =
  | "school_career"
  | "personal"
  | "money"
  | "hobbies"
  | "health"
  | "ideas_future"
  | "home_errands"
  | "random"
  | "food"
  | "travel"
  | "entertainment_learning";

type Priority = "urgent" | "high" | "medium" | "low" | "someday";
type Status =
  | "not_started"
  | "in_progress"
  | "completed"
  | "postponed"
  | "cancelled";

type Thought = {
  id: string;
  text: string;
  list: ListName;
  done: boolean;
  category: CategoryKey | null;
  title: string | null;
  priority: Priority | null;
  status: Status;
  custom_category_id: string | null;
  sort_order: number | null;
  created_at: string;
  updated_at: string;
};

type Subtask = {
  id: string;
  thought_id: string;
  text: string;
  done: boolean;
  position: number;
  created_at: string;
};

type StepDraft = { thoughtId: string; steps: string[] };

type CustomCat = { id: string; label: string; emoji: string };

type Suggestion = {
  id: string;
  title: string;
  list: ListName;
  category: CategoryKey | null;
  reason: string;
};

type PendingDelete = { key: string; ids: string[]; label: string };

type OldThought = {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  list?: ListName;
  done?: boolean;
};

const OLD_STORAGE_KEY = "clearmind-thoughts";
const UNDO_MS = 8000;

const LISTS: { key: ListName; label: string; emoji: string }[] = [
  { key: "inbox", label: "Inbox", emoji: "📥" },
  { key: "todo", label: "To-Do", emoji: "✅" },
  { key: "plan", label: "To Plan", emoji: "🗓️" },
  { key: "remember", label: "To Remember", emoji: "💭" },
];

const CATEGORIES: { key: CategoryKey; label: string; emoji: string }[] = [
  { key: "school_career", label: "School & Career", emoji: "🎓" },
  { key: "personal", label: "Personal Life", emoji: "🌷" },
  { key: "money", label: "Money & Finances", emoji: "💰" },
  { key: "hobbies", label: "Hobbies & Creativity", emoji: "🎨" },
  { key: "health", label: "Health & Wellness", emoji: "🌿" },
  { key: "ideas_future", label: "Ideas & Future Plans", emoji: "✨" },
  { key: "home_errands", label: "Home & Errands", emoji: "🏡" },
  { key: "random", label: "Random Thoughts", emoji: "💭" },
  { key: "food", label: "Food & Cooking", emoji: "🍪" },
  { key: "travel", label: "Travel & Adventures", emoji: "🧳" },
  { key: "entertainment_learning", label: "Entertainment & Learning", emoji: "📚" },
];

const PRIORITIES: { key: Priority; label: string; badge: string }[] = [
  { key: "urgent", label: "Urgent", badge: "bg-blush-300" },
  { key: "high", label: "High", badge: "bg-butter-300" },
  { key: "medium", label: "Medium", badge: "bg-pond-300" },
  { key: "low", label: "Low", badge: "bg-sage-300" },
  { key: "someday", label: "Someday", badge: "bg-lavender-300" },
];

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  someday: 4,
};

const STATUSES: { key: Status; label: string; emoji: string }[] = [
  { key: "not_started", label: "Not started", emoji: "🌰" },
  { key: "in_progress", label: "In progress", emoji: "🌿" },
  { key: "completed", label: "Completed", emoji: "🌸" },
  { key: "postponed", label: "Postponed", emoji: "🌙" },
  { key: "cancelled", label: "Cancelled", emoji: "🍂" },
];

const EMPTY_MESSAGES: Record<ListName, string> = {
  inbox: "Nothing here yet. Whatever's on your mind can go in the box above. 🌱",
  todo: "No to-dos yet. Move a thought here when it's something to do.",
  plan: "Nothing to plan yet. Bigger ideas that need steps can live here.",
  remember: "Nothing to remember yet. Facts and little notes can live here.",
};

function categoryInfo(key: CategoryKey | null) {
  return CATEGORIES.find((c) => c.key === key);
}

function shortLabel(t: { title: string | null; text: string }) {
  const s = (t.title && t.title.trim()) || t.text;
  return s.length > 40 ? s.slice(0, 37) + "..." : s;
}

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
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [activeTab, setActiveTab] = useState<ListName>("inbox");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all" | "none">("all");
  const [statusFilter, setStatusFilter] = useState<Status | "active" | "all">("all");
  const [sortMode, setSortMode] = useState<"newest" | "priority" | "mine">("newest");

  // My own categories and my own order
  const [customCats, setCustomCats] = useState<CustomCat[]>([]);
  const [manageCats, setManageCats] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatEmoji, setNewCatEmoji] = useState("\u{1F3F7}\uFE0F");
  const [confirmCatId, setConfirmCatId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [hideDone, setHideDone] = useState(false);

  const [oldCount, setOldCount] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [organizing, setOrganizing] = useState(false);
  const [organizeMessage, setOrganizeMessage] = useState("");

  const [stepDraft, setStepDraft] = useState<StepDraft | null>(null);
  const [breakingId, setBreakingId] = useState<string | null>(null);
  const [stepMessage, setStepMessage] = useState("");

  // The three-dot menu, selecting several, and undoable deletes
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<PendingDelete[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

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

      const { data: stepData, error: stepError } = await supabase
        .from("subtasks")
        .select("*")
        .order("position", { ascending: true });

      if (stepError) {
        setErrorMessage(
          `I couldn't load your steps: ${stepError.message}. Your thoughts are still safe.`
        );
      } else {
        setSubtasks(stepData as Subtask[]);
      }

      const { data: catData } = await supabase
        .from("custom_categories")
        .select("id,label,emoji")
        .order("created_at", { ascending: true });
      if (catData) setCustomCats(catData as CustomCat[]);

      setLoading(false);
    }
    load();
    setOldCount(readOldThoughts().length);
  }, [supabase]);

  // Close the three-dot menu when you tap elsewhere or press Escape.
  useEffect(() => {
    if (!menuId) return;
    function onDown(e: PointerEvent) {
      const el = e.target as HTMLElement | null;
      if (!el?.closest("[data-menu-root]")) setMenuId(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuId(null);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  // If you leave the page, waiting deletes are simply cancelled (nothing is lost).
  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((t) => clearTimeout(t));
      active.clear();
    };
  }, []);

  async function updateThought(
    id: string,
    changes: Partial<
      Pick<
        Thought,
        | "list"
        | "category"
        | "title"
        | "done"
        | "priority"
        | "status"
        | "custom_category_id"
        | "sort_order"
      >
    >
  ): Promise<boolean> {
    setErrorMessage("");
    const { data, error } = await supabase
      .from("brain_dumps")
      .update(changes.category ? { ...changes, custom_category_id: null } : changes)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't save that change: ${error.message}`);
      return false;
    }
    setThoughts((prev) => prev.map((t) => (t.id === id ? (data as Thought) : t)));
    return true;
  }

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
      return;
    }

    setThoughts((prev) => [data as Thought, ...prev]);
    setText("");
    setSearchTerm("");
    setActiveTab("inbox");
  }

  // ---------- MY OWN CATEGORIES ----------

  function catValue(t: Thought): string {
    return t.category ?? (t.custom_category_id ? `custom:${t.custom_category_id}` : "");
  }

  function categoryChanges(value: string) {
    if (value === "") return { category: null, custom_category_id: null };
    if (value.startsWith("custom:")) {
      return { category: null, custom_category_id: value.slice(7) };
    }
    return { category: value as CategoryKey, custom_category_id: null };
  }

  function catBadge(t: Thought) {
    return categoryInfo(t.category) ?? customCats.find((c) => c.id === t.custom_category_id);
  }

  async function addCustomCat() {
    const label = newCatName.trim();
    if (label === "" || customCats.length >= 30) return;
    setErrorMessage("");
    const emoji = newCatEmoji.trim() || "\u{1F3F7}\uFE0F";
    const { data, error } = await supabase
      .from("custom_categories")
      .insert({ label: label.slice(0, 30), emoji })
      .select("id,label,emoji")
      .single();
    if (error) {
      setErrorMessage(`I couldn't save that category: ${error.message}`);
      return;
    }
    setCustomCats((prev) => [...prev, data as CustomCat]);
    setNewCatName("");
  }

  async function removeCustomCat(id: string) {
    setErrorMessage("");
    const { error } = await supabase.from("custom_categories").delete().eq("id", id);
    if (error) {
      setErrorMessage(`I couldn't remove that category: ${error.message}`);
      return;
    }
    setCustomCats((prev) => prev.filter((c) => c.id !== id));
    setThoughts((prev) =>
      prev.map((t) => (t.custom_category_id === id ? { ...t, custom_category_id: null } : t))
    );
    setConfirmCatId(null);
    if (categoryFilter === `custom:${id}`) setCategoryFilter("all");
  }

  // ---------- MY OWN ORDER ----------

  async function reorder(ids: string[]) {
    const changes: { id: string; value: number }[] = [];
    ids.forEach((id, i) => {
      const t = thoughts.find((x) => x.id === id);
      const value = (i + 1) * 1000;
      if (t && t.sort_order !== value) changes.push({ id, value });
    });
    if (changes.length === 0) return;

    setErrorMessage("");
    const before = thoughts;
    setThoughts((prev) =>
      prev.map((t) => {
        const c = changes.find((x) => x.id === t.id);
        return c ? { ...t, sort_order: c.value } : t;
      })
    );

    const results = await Promise.all(
      changes.map((c) =>
        supabase.from("brain_dumps").update({ sort_order: c.value }).eq("id", c.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setThoughts(before);
      setErrorMessage(
        `I couldn't save the new order: ${failed.error.message}. Nothing was lost.`
      );
    }
  }

  function moveBy(id: string, delta: number) {
    const ids = visibleThoughts.map((t) => t.id);
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setMenuId(null);
    reorder(ids);
  }

  function dropOn(targetId: string) {
    const from = dragId;
    setDragId(null);
    setOverId(null);
    if (!from || from === targetId) return;
    const shown = visibleThoughts.map((t) => t.id);
    const fromIdx = shown.indexOf(from);
    const toIdx = shown.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const ids = shown.filter((x) => x !== from);
    const at = ids.indexOf(targetId);
    ids.splice(fromIdx < toIdx ? at + 1 : at, 0, from);
    reorder(ids);
  }

  // ---------- DELETING (with Undo) ----------

  async function finishDelete(key: string, ids: string[]) {
    timers.current.delete(key);

    const { error: stepsError } = await supabase
      .from("subtasks")
      .delete()
      .in("thought_id", ids);
    if (stepsError) {
      setErrorMessage(`I couldn't delete that, so I brought it back: ${stepsError.message}`);
      setPending((prev) => prev.filter((p) => p.key !== key));
      return;
    }

    const { error } = await supabase.from("brain_dumps").delete().in("id", ids);
    if (error) {
      setErrorMessage(`I couldn't delete that, so I brought it back: ${error.message}`);
      setPending((prev) => prev.filter((p) => p.key !== key));
      return;
    }

    setThoughts((prev) => prev.filter((t) => !ids.includes(t.id)));
    setSubtasks((prev) => prev.filter((s) => !ids.includes(s.thought_id)));
    setPending((prev) => prev.filter((p) => p.key !== key));
  }

  function requestDelete(ids: string[], label: string) {
    if (ids.length === 0) return;
    const key = crypto.randomUUID();
    setPending((prev) => [...prev, { key, ids, label }]);

    if (editingId && ids.includes(editingId)) {
      setEditingId(null);
      setEditText("");
    }
    setStepDraft((prev) => (prev && ids.includes(prev.thoughtId) ? null : prev));
    setSuggestions((prev) => prev.filter((s) => !ids.includes(s.id)));
    setMenuId(null);

    timers.current.set(
      key,
      setTimeout(() => finishDelete(key, ids), UNDO_MS)
    );
  }

  function undoDelete(key: string) {
    const timer = timers.current.get(key);
    if (timer) clearTimeout(timer);
    timers.current.delete(key);
    setPending((prev) => prev.filter((p) => p.key !== key));
  }

  function deleteSelected() {
    const ids = selected;
    requestDelete(ids, `${ids.length} thought${ids.length === 1 ? "" : "s"}`);
    setSelected([]);
    setSelectMode(false);
  }

  function toggleSelected(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function leaveSelectMode() {
    setSelectMode(false);
    setSelected([]);
  }

  // ---------- EDITING ----------

  function startEdit(thought: Thought) {
    setMenuId(null);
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
    setThoughts((prev) =>
      prev.map((t) => (t.id === editingId ? (data as Thought) : t))
    );
    cancelEdit();
  }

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

  // ---------- AI ORGANIZING ----------

  async function organizeThoughts() {
    setOrganizeMessage("");
    setErrorMessage("");

    const inbox = liveThoughts.filter((t) => t.list === "inbox").slice(0, 40);
    if (inbox.length === 0) {
      setOrganizeMessage("Your inbox is empty, so there's nothing to organize. 🌱");
      return;
    }

    setOrganizing(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setOrganizeMessage("Please sign in again, then try once more.");
        return;
      }

      const response = await fetch("/api/organize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          thoughts: inbox.map((t) => ({ id: t.id, text: t.text })),
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setOrganizeMessage(result.error ?? "Something went wrong. Nothing was changed.");
        return;
      }

      const found: Suggestion[] = result.suggestions ?? [];
      setSuggestions(found);
      setOrganizeMessage(
        found.length === 0
          ? "I wasn't sure about any of these, so nothing changed. That's okay! 🌱"
          : ""
      );
    } catch {
      setOrganizeMessage(
        "I couldn't reach the helper. Check your internet and try again. Nothing was changed."
      );
    } finally {
      setOrganizing(false);
    }
  }

  function editSuggestion(id: string, changes: Partial<Suggestion>) {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, ...changes } : s)));
  }

  async function approveSuggestion(s: Suggestion) {
    const ok = await updateThought(s.id, {
      list: s.list,
      category: s.category,
      title: s.title.trim() === "" ? null : s.title.trim(),
    });
    if (ok) {
      setSuggestions((prev) => prev.filter((x) => x.id !== s.id));
    }
  }

  function skipSuggestion(id: string) {
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  }

  async function approveAll() {
    const done = new Set<string>();
    for (const s of suggestions) {
      const ok = await updateThought(s.id, {
        list: s.list,
        category: s.category,
        title: s.title.trim() === "" ? null : s.title.trim(),
      });
      if (ok) done.add(s.id);
    }
    setSuggestions((prev) => prev.filter((s) => !done.has(s.id)));
  }

  // ---------- BREAKING A TASK INTO STEPS ----------

  async function breakIntoSteps(thought: Thought) {
    setStepMessage("");
    setErrorMessage("");
    setBreakingId(thought.id);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setStepMessage("Please sign in again, then try once more.");
        return;
      }

      const response = await fetch("/api/breakdown", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: thought.text }),
      });
      const result = await response.json();

      if (!response.ok) {
        setStepMessage(result.error ?? "Something went wrong. Nothing was changed.");
        return;
      }

      setStepDraft({ thoughtId: thought.id, steps: result.steps ?? [] });
    } catch {
      setStepMessage(
        "I couldn't reach the helper. Check your internet and try again. Nothing was changed."
      );
    } finally {
      setBreakingId(null);
    }
  }

  function changeDraftStep(index: number, value: string) {
    setStepDraft((prev) =>
      prev
        ? { ...prev, steps: prev.steps.map((s, i) => (i === index ? value : s)) }
        : prev
    );
  }

  function removeDraftStep(index: number) {
    setStepDraft((prev) =>
      prev ? { ...prev, steps: prev.steps.filter((_, i) => i !== index) } : prev
    );
  }

  function addDraftStep() {
    setStepDraft((prev) => (prev ? { ...prev, steps: [...prev.steps, ""] } : prev));
  }

  async function saveSteps() {
    if (!stepDraft) return;
    setErrorMessage("");

    const cleaned = stepDraft.steps.map((s) => s.trim()).filter((s) => s !== "");
    if (cleaned.length === 0) {
      setStepDraft(null);
      return;
    }

    const start = subtasks.filter((s) => s.thought_id === stepDraft.thoughtId).length;
    const rows = cleaned.map((stepText, i) => ({
      thought_id: stepDraft.thoughtId,
      text: stepText,
      position: start + i,
    }));

    const { data, error } = await supabase.from("subtasks").insert(rows).select();
    if (error) {
      setErrorMessage(`I couldn't save those steps: ${error.message}. Nothing was lost.`);
      return;
    }
    setSubtasks((prev) => [...prev, ...(data as Subtask[])]);
    setStepDraft(null);
  }

  async function toggleStep(step: Subtask) {
    setErrorMessage("");
    const { data, error } = await supabase
      .from("subtasks")
      .update({ done: !step.done })
      .eq("id", step.id)
      .select()
      .single();

    if (error) {
      setErrorMessage(`I couldn't update that step: ${error.message}`);
      return;
    }
    setSubtasks((prev) => prev.map((s) => (s.id === step.id ? (data as Subtask) : s)));
  }

  async function deleteStep(id: string) {
    setErrorMessage("");
    const { error } = await supabase.from("subtasks").delete().eq("id", id);
    if (error) {
      setErrorMessage(`I couldn't remove that step: ${error.message}`);
      return;
    }
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  }

  function openTab(list: ListName) {
    setActiveTab(list);
    setSearchTerm("");
  }

  // --- Work out what to show ---
  // Thoughts waiting for their Undo timer are hidden everywhere.
  const pendingIds = new Set(pending.flatMap((p) => p.ids));
  const liveThoughts = thoughts.filter((t) => !pendingIds.has(t.id));

  const query = searchTerm.trim().toLowerCase();
  const isSearching = query !== "";

  let visibleThoughts = isSearching
    ? liveThoughts.filter(
        (t) =>
          t.text.toLowerCase().includes(query) ||
          (t.title ?? "").toLowerCase().includes(query)
      )
    : liveThoughts.filter((t) => t.list === activeTab);

  if (categoryFilter !== "all") {
    visibleThoughts = visibleThoughts.filter((t) =>
      categoryFilter.startsWith("custom:")
        ? t.custom_category_id === categoryFilter.slice(7)
        : t.category === categoryFilter
    );
  }

  if (priorityFilter !== "all") {
    visibleThoughts = visibleThoughts.filter((t) =>
      priorityFilter === "none" ? t.priority === null : t.priority === priorityFilter
    );
  }

  if (statusFilter === "active") {
    visibleThoughts = visibleThoughts.filter(
      (t) => t.status === "not_started" || t.status === "in_progress"
    );
  } else if (statusFilter !== "all") {
    visibleThoughts = visibleThoughts.filter((t) => t.status === statusFilter);
  }

  if (!isSearching && activeTab === "todo" && hideDone) {
    visibleThoughts = visibleThoughts.filter((t) => !t.done);
  }

  if (sortMode === "mine") {
    visibleThoughts = [...visibleThoughts].sort((a, b) => {
      const ao = a.sort_order ?? Number.POSITIVE_INFINITY;
      const bo = b.sort_order ?? Number.POSITIVE_INFINITY;
      if (ao === bo) return b.created_at.localeCompare(a.created_at);
      return ao < bo ? -1 : 1;
    });
  }

  if (sortMode === "priority") {
    visibleThoughts = [...visibleThoughts].sort(
      (a, b) =>
        (a.priority ? PRIORITY_RANK[a.priority] : 5) -
        (b.priority ? PRIORITY_RANK[b.priority] : 5)
    );
  }

  const todoItems = liveThoughts.filter(
    (t) => t.list === "todo" && t.status !== "cancelled"
  );
  const todoTotal = todoItems.length;
  const todoDone = todoItems.filter((t) => t.done).length;
  const inboxCount = liveThoughts.filter((t) => t.list === "inbox").length;

  const filtersActive =
    categoryFilter !== "all" ||
    priorityFilter !== "all" ||
    statusFilter !== "all";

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
          onClick={organizeThoughts}
          disabled={organizing || inboxCount === 0}
          className="rounded-full bg-lavender-300 px-6 py-3 font-bold text-cocoa-700 disabled:opacity-40"
        >
          {organizing ? "Thinking... 🌸" : "Organize My Thoughts ♡"}
        </button>
      </div>
      <p className="mt-2 text-xs text-cocoa-500">
        Organizing and breaking into steps send that thought to Google&apos;s
        Gemini for suggestions. Your journal is never sent.
      </p>

      {organizeMessage && <p className="mt-3 text-sm">{organizeMessage}</p>}

      {/* REVIEW BOX: nothing changes until you approve */}
      {suggestions.length > 0 && (
        <div className="mt-4 rounded-2xl bg-lavender-100 p-4">
          <h3 className="text-lg font-bold">Here&apos;s what I suggest 🌸</h3>
          <p className="mt-1 text-sm text-cocoa-500">
            Nothing is saved until you approve it. Your original words are never
            changed, and you can edit anything below.
          </p>

          <ul className="mt-3 flex flex-col gap-3">
            {suggestions.map((s) => {
              const original = thoughts.find((t) => t.id === s.id);
              if (!original) return null;
              return (
                <li key={s.id} className="rounded-2xl bg-cream-50 p-4">
                  <p className="text-xs font-bold text-cocoa-500">Your words</p>
                  <p className="whitespace-pre-wrap">{original.text}</p>
                  {s.reason && (
                    <p className="mt-1 text-xs text-cocoa-500">{s.reason}</p>
                  )}

                  <label className="mt-3 block text-sm font-bold">
                    Title
                    <input
                      type="text"
                      value={s.title}
                      maxLength={80}
                      onChange={(e) => editSuggestion(s.id, { title: e.target.value })}
                      className="mt-1 w-full rounded-2xl border-2 border-butter-300 bg-white px-3 py-2 font-normal focus:outline-none focus:border-sage-600"
                    />
                  </label>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <label className="text-sm text-cocoa-500">
                      List:{" "}
                      <select
                        value={s.list}
                        onChange={(e) =>
                          editSuggestion(s.id, { list: e.target.value as ListName })
                        }
                        className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                      >
                        {LISTS.map((list) => (
                          <option key={list.key} value={list.key}>
                            {list.emoji} {list.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-sm text-cocoa-500">
                      Category:{" "}
                      <select
                        value={s.category ?? ""}
                        onChange={(e) =>
                          editSuggestion(s.id, {
                            category:
                              e.target.value === ""
                                ? null
                                : (e.target.value as CategoryKey),
                          })
                        }
                        className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                      >
                        <option value="">No category</option>
                        {CATEGORIES.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.emoji} {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => approveSuggestion(s)}
                      className="rounded-full bg-sage-600 px-4 py-1 text-sm font-bold text-white"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => skipSuggestion(s.id)}
                      className="rounded-full bg-blush-100 px-4 py-1 text-sm font-bold"
                    >
                      Keep as is
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={approveAll}
              className="rounded-full bg-sage-600 px-5 py-2 text-sm font-bold text-white"
            >
              Approve all
            </button>
            <button
              onClick={() => setSuggestions([])}
              className="rounded-full bg-cream-50 px-5 py-2 text-sm font-bold"
            >
              I&apos;ll sort these myself
            </button>
          </div>
        </div>
      )}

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
          const count = liveThoughts.filter((t) => t.list === list.key).length;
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

      {/* FILTERS AND SORTING */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-cocoa-500">
        <label>
          Category:{" "}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">All</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.emoji} {c.label}
              </option>
            ))}
            {customCats.map((c) => (
              <option key={c.id} value={`custom:${c.id}`}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Priority:{" "}
          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as Priority | "all" | "none")
            }
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">All</option>
            {PRIORITIES.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            <option value="none">No priority</option>
          </select>
        </label>

        <label>
          Status:{" "}
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as Status | "active" | "all")
            }
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">All</option>
            <option value="active">Active (not started + in progress)</option>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.emoji} {s.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Sort:{" "}
          <select
            value={sortMode}
            onChange={(e) =>
              setSortMode(e.target.value as "newest" | "priority" | "mine")
            }
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="newest">Newest first</option>
            <option value="priority">Priority first</option>
            <option value="mine">My own order</option>
          </select>
        </label>

        {filtersActive && (
          <button
            onClick={() => {
              setCategoryFilter("all");
              setPriorityFilter("all");
              setStatusFilter("all");
            }}
            className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold text-cocoa-700"
          >
            Clear filters
          </button>
        )}

        <button
          onClick={() => (selectMode ? leaveSelectMode() : setSelectMode(true))}
          aria-pressed={selectMode}
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            selectMode ? "bg-sage-600 text-white" : "bg-pond-100 text-cocoa-700"
          }`}
        >
          {selectMode ? "Done selecting" : "Select several"}
        </button>

        <button
          onClick={() => setManageCats((v) => !v)}
          aria-pressed={manageCats}
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            manageCats ? "bg-sage-600 text-white" : "bg-lavender-100 text-cocoa-700"
          }`}
        >
          {"\u{1F3F7}\uFE0F"} My own categories
        </button>
      </div>

      {sortMode === "mine" && !isSearching && (
        <p className="mt-2 text-xs text-cocoa-500">
          On a computer, drag the {"\u283F"} handle to reorder. On a phone, use {"\u22EF"}{" "}
          and then Move up or Move down.
        </p>
      )}

      {manageCats && (
        <div className="mt-3 rounded-2xl bg-lavender-100 p-4 text-sm">
          <p className="font-bold">My own categories</p>
          <p className="mt-1 text-xs text-cocoa-500">
            Make your own labels, like &quot;Pottery club&quot;. Removing a category never
            deletes thoughts. They just lose that label.
          </p>

          {customCats.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {customCats.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-cream-50 px-3 py-2"
                >
                  <span className="min-w-0 truncate">
                    {c.emoji} {c.label}
                  </span>
                  {confirmCatId === c.id ? (
                    <span className="flex shrink-0 gap-2">
                      <button
                        onClick={() => removeCustomCat(c.id)}
                        className="rounded-full bg-blush-300 px-3 py-1 text-xs font-bold"
                      >
                        Yes, remove
                      </button>
                      <button
                        onClick={() => setConfirmCatId(null)}
                        className="rounded-full bg-white px-3 py-1 text-xs font-bold"
                      >
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmCatId(c.id)}
                      className="shrink-0 rounded-full bg-blush-100 px-3 py-1 text-xs font-bold"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newCatEmoji}
              maxLength={8}
              onChange={(e) => setNewCatEmoji(e.target.value)}
              aria-label="Emoji for the category"
              className="w-16 rounded-2xl border-2 border-butter-300 bg-white px-3 py-2 text-center focus:outline-none focus:border-sage-600"
            />
            <input
              type="text"
              value={newCatName}
              maxLength={30}
              onChange={(e) => setNewCatName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addCustomCat();
              }}
              placeholder="Name your category"
              aria-label="Category name"
              className="min-w-0 flex-1 rounded-2xl border-2 border-butter-300 bg-white px-3 py-2 focus:outline-none focus:border-sage-600"
            />
            <button
              onClick={addCustomCat}
              disabled={newCatName.trim() === "" || customCats.length >= 30}
              className="rounded-full bg-sage-600 px-4 py-2 font-bold text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </div>
      )}

      {/* BAR FOR SELECTING SEVERAL */}
      {selectMode && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-pond-100 p-3 text-sm">
          <span className="font-bold">
            {selected.length} selected
          </span>
          <button
            onClick={() => setSelected(visibleThoughts.map((t) => t.id))}
            className="rounded-full bg-cream-50 px-3 py-1 text-xs font-bold"
          >
            Select all shown
          </button>
          <button
            onClick={() => setSelected([])}
            disabled={selected.length === 0}
            className="rounded-full bg-cream-50 px-3 py-1 text-xs font-bold disabled:opacity-40"
          >
            Clear
          </button>
          <button
            onClick={deleteSelected}
            disabled={selected.length === 0}
            className="rounded-full bg-blush-300 px-4 py-1 text-xs font-bold disabled:opacity-40"
          >
            Delete selected
          </button>
          <span className="text-xs text-cocoa-500">You can undo for a few seconds.</span>
        </div>
      )}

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

      {stepMessage && (
        <p className="mt-3 rounded-2xl bg-blush-100 p-3 text-sm">{stepMessage}</p>
      )}

      {loading ? (
        <p className="mt-4 text-cocoa-500">Opening your thoughts... 🌱</p>
      ) : visibleThoughts.length === 0 ? (
        <p className="mt-4 text-cocoa-500">
          {isSearching
            ? `Nothing found for "${searchTerm.trim()}". Try a different word. 🌱`
            : filtersActive
            ? "Nothing here matches those filters. Try clearing them. 🌱"
            : hideDone && activeTab === "todo" && todoTotal > 0
            ? "Everything here is done. Lovely work! 🌸"
            : EMPTY_MESSAGES[activeTab]}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {visibleThoughts.map((thought) => {
            const home = LISTS.find((l) => l.key === thought.list);
            const cat = catBadge(thought);
            const priority = PRIORITIES.find((p) => p.key === thought.priority);
            const statusInfo = STATUSES.find((s) => s.key === thought.status);
            const steps = subtasks
              .filter((s) => s.thought_id === thought.id)
              .sort((a, b) => a.position - b.position);
            const stepsDone = steps.filter((s) => s.done).length;
            const isDrafting = stepDraft?.thoughtId === thought.id;
            const canBreakDown = thought.list === "todo" || thought.list === "plan";
            const muted = thought.status === "cancelled" || thought.status === "postponed";
            const isSelected = selected.includes(thought.id);
            const menuOpen = menuId === thought.id;

            return (
              <li
                key={thought.id}
                onDragOver={(e) => {
                  if (dragId) {
                    e.preventDefault();
                    if (overId !== thought.id) setOverId(thought.id);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  dropOn(thought.id);
                }}
                className={`rounded-2xl bg-cream-50 p-4 ${muted ? "opacity-70" : ""} ${
                  isSelected ? "ring-2 ring-sage-600" : ""
                } ${dragId === thought.id ? "opacity-40" : ""} ${
                  dragId && overId === thought.id && dragId !== thought.id
                    ? "ring-2 ring-lavender-300"
                    : ""
                }`}
              >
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
                    <div className="flex items-start gap-3">
                      {sortMode === "mine" && !isSearching && !selectMode && (
                        <span
                          draggable
                          onDragStart={(e) => {
                            const row = e.currentTarget.closest("li");
                            if (row) e.dataTransfer.setDragImage(row, 20, 20);
                            e.dataTransfer.setData("text/plain", thought.id);
                            e.dataTransfer.effectAllowed = "move";
                            setDragId(thought.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOverId(null);
                          }}
                          title="Drag to reorder"
                          aria-hidden="true"
                          className="mt-1 hidden shrink-0 cursor-grab select-none text-xl text-cocoa-500 sm:block"
                        >
                          {"\u283F"}
                        </span>
                      )}

                      {selectMode && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelected(thought.id)}
                          aria-label="Select this thought"
                          className="mt-1 h-6 w-6 shrink-0 accent-sage-600"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap gap-2">
                          {isSearching && home && (
                            <span className="rounded-full bg-sage-100 px-3 py-1 text-xs font-bold">
                              {home.emoji} {home.label}
                            </span>
                          )}
                          {priority && (
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${priority.badge}`}
                            >
                              {priority.label}
                            </span>
                          )}
                          {statusInfo && thought.status !== "not_started" && (
                            <span className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold">
                              {statusInfo.emoji} {statusInfo.label}
                            </span>
                          )}
                          {cat && (
                            <span className="rounded-full bg-pond-100 px-3 py-1 text-xs font-bold">
                              {cat.emoji} {cat.label}
                            </span>
                          )}
                        </div>

                        <div className="flex items-start gap-3">
                          {thought.list === "todo" && (
                            <input
                              type="checkbox"
                              checked={thought.done}
                              onChange={() =>
                                updateThought(thought.id, { done: !thought.done })
                              }
                              aria-label="Mark as done"
                              className="mt-1 h-5 w-5 shrink-0 accent-sage-600"
                            />
                          )}
                          <div className="min-w-0">
                            {thought.title && (
                              <p
                                className={`font-bold ${
                                  thought.list === "todo" && thought.done
                                    ? "text-cocoa-500 line-through"
                                    : ""
                                }`}
                              >
                                {thought.title}
                              </p>
                            )}
                            <p
                              className={`whitespace-pre-wrap break-words ${
                                thought.title ? "text-sm text-cocoa-500" : ""
                              } ${
                                thought.list === "todo" && thought.done
                                  ? "line-through"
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
                      </div>

                      {/* THE THREE-DOT MENU */}
                      <div className="relative shrink-0" data-menu-root>
                        <button
                          onClick={() => setMenuId(menuOpen ? null : thought.id)}
                          aria-label="More options"
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl font-bold"
                        >
                          ⋯
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 top-full z-20 mt-1 flex w-64 flex-col gap-2 rounded-2xl bg-white p-3 shadow-lg"
                          >
                            <label className="text-xs text-cocoa-500">
                              Move to
                              <select
                                value={thought.list}
                                onChange={(e) =>
                                  updateThought(thought.id, {
                                    list: e.target.value as ListName,
                                  })
                                }
                                className="mt-1 w-full rounded-full bg-lavender-100 px-3 py-2 text-sm text-cocoa-700"
                              >
                                {LISTS.map((list) => (
                                  <option key={list.key} value={list.key}>
                                    {list.emoji} {list.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs text-cocoa-500">
                              Category
                              <select
                                value={catValue(thought)}
                                onChange={(e) =>
                                  updateThought(thought.id, categoryChanges(e.target.value))
                                }
                                className="mt-1 w-full rounded-full bg-lavender-100 px-3 py-2 text-sm text-cocoa-700"
                              >
                                <option value="">None</option>
                                {CATEGORIES.map((c) => (
                                  <option key={c.key} value={c.key}>
                                    {c.emoji} {c.label}
                                  </option>
                                ))}
                                {customCats.map((c) => (
                                  <option key={c.id} value={`custom:${c.id}`}>
                                    {c.emoji} {c.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs text-cocoa-500">
                              Priority
                              <select
                                value={thought.priority ?? ""}
                                onChange={(e) =>
                                  updateThought(thought.id, {
                                    priority:
                                      e.target.value === ""
                                        ? null
                                        : (e.target.value as Priority),
                                  })
                                }
                                className="mt-1 w-full rounded-full bg-lavender-100 px-3 py-2 text-sm text-cocoa-700"
                              >
                                <option value="">None</option>
                                {PRIORITIES.map((p) => (
                                  <option key={p.key} value={p.key}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs text-cocoa-500">
                              Status
                              <select
                                value={thought.status}
                                onChange={(e) =>
                                  updateThought(thought.id, {
                                    status: e.target.value as Status,
                                  })
                                }
                                className="mt-1 w-full rounded-full bg-lavender-100 px-3 py-2 text-sm text-cocoa-700"
                              >
                                {STATUSES.map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.emoji} {s.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {sortMode === "mine" && !isSearching && (
                              <div className="flex gap-2">
                                <button
                                  role="menuitem"
                                  onClick={() => moveBy(thought.id, -1)}
                                  className="flex-1 rounded-full bg-sage-100 px-3 py-2 text-sm font-bold"
                                >
                                  {"\u2191"} Move up
                                </button>
                                <button
                                  role="menuitem"
                                  onClick={() => moveBy(thought.id, 1)}
                                  className="flex-1 rounded-full bg-sage-100 px-3 py-2 text-sm font-bold"
                                >
                                  {"\u2193"} Move down
                                </button>
                              </div>
                            )}
                            <button
                              role="menuitem"
                              onClick={() => startEdit(thought)}
                              className="rounded-full bg-pond-100 px-3 py-2 text-left text-sm font-bold"
                            >
                              ✏️ Edit text
                            </button>
                            <button
                              role="menuitem"
                              onClick={() =>
                                requestDelete([thought.id], shortLabel(thought))
                              }
                              className="rounded-full bg-blush-100 px-3 py-2 text-left text-sm font-bold"
                            >
                              🗑️ Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* SAVED STEPS */}
                    {steps.length > 0 && (
                      <div className="mt-3 rounded-2xl bg-sage-100 p-3">
                        <p className="text-xs font-bold text-cocoa-500">
                          {stepsDone} of {steps.length} steps done 🌱
                        </p>
                        <ul className="mt-2 flex flex-col gap-2">
                          {steps.map((step) => (
                            <li key={step.id} className="flex items-start gap-2">
                              <input
                                type="checkbox"
                                checked={step.done}
                                onChange={() => toggleStep(step)}
                                aria-label="Mark step as done"
                                className="mt-1 h-4 w-4 shrink-0 accent-sage-600"
                              />
                              <span
                                className={`flex-1 text-sm ${
                                  step.done ? "text-cocoa-500 line-through" : ""
                                }`}
                              >
                                {step.text}
                              </span>
                              <button
                                onClick={() => deleteStep(step.id)}
                                aria-label="Remove step"
                                className="shrink-0 rounded-full bg-cream-50 px-2 text-xs"
                              >
                                ✕
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* STEP REVIEW BOX: nothing is saved until you approve */}
                    {isDrafting && stepDraft && (
                      <div className="mt-3 rounded-2xl bg-lavender-100 p-3">
                        <p className="text-sm font-bold">Suggested steps 🌸</p>
                        <p className="text-xs text-cocoa-500">
                          Edit, remove or add steps. Nothing is saved until you
                          click Save steps.
                        </p>
                        <ul className="mt-2 flex flex-col gap-2">
                          {stepDraft.steps.map((stepText, index) => (
                            <li key={index} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={stepText}
                                maxLength={120}
                                onChange={(e) => changeDraftStep(index, e.target.value)}
                                aria-label={`Step ${index + 1}`}
                                className="w-full rounded-2xl border-2 border-butter-300 bg-white px-3 py-1 text-sm focus:outline-none focus:border-sage-600"
                              />
                              <button
                                onClick={() => removeDraftStep(index)}
                                aria-label="Remove this suggested step"
                                className="shrink-0 rounded-full bg-blush-100 px-3 py-1 text-xs"
                              >
                                ✕
                              </button>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            onClick={saveSteps}
                            className="rounded-full bg-sage-600 px-4 py-1 text-sm font-bold text-white"
                          >
                            Save steps
                          </button>
                          <button
                            onClick={addDraftStep}
                            className="rounded-full bg-cream-50 px-4 py-1 text-sm font-bold"
                          >
                            + Add a step
                          </button>
                          <button
                            onClick={() => setStepDraft(null)}
                            className="rounded-full bg-blush-100 px-4 py-1 text-sm font-bold"
                          >
                            Not now
                          </button>
                        </div>
                      </div>
                    )}

                    {canBreakDown && !isDrafting && (
                      <button
                        onClick={() => breakIntoSteps(thought)}
                        disabled={breakingId === thought.id}
                        className="mt-3 rounded-full bg-lavender-300 px-3 py-1 text-sm font-bold text-cocoa-700 disabled:opacity-40"
                      >
                        {breakingId === thought.id
                          ? "Thinking... 🌸"
                          : steps.length > 0
                          ? "Add more steps"
                          : "Break into steps"}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* UNDO BAR: appears after deleting */}
      {pending.length > 0 && (
        <div className="fixed bottom-28 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-2">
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
      )}
    </section>
  );
}