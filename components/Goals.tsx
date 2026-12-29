"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Kind = "goal" | "bucket";
type Area =
  | "personal"
  | "career"
  | "financial"
  | "travel"
  | "hobby"
  | "experience"
  | "skill"
  | "home"
  | "business"
  | "living"
  | "health"
  | "other";
type GoalStatus = "dreaming" | "in_progress" | "achieved" | "paused";

type Goal = {
  id: string;
  kind: Kind;
  area: Area | null;
  title: string;
  description: string | null;
  target_date: string | null;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
};

type Milestone = {
  id: string;
  goal_id: string;
  text: string;
  done: boolean;
  position: number;
};

const AREAS: { key: Area; label: string; emoji: string }[] = [
  { key: "personal", label: "Personal growth", emoji: "🌷" },
  { key: "career", label: "School & career", emoji: "🎓" },
  { key: "financial", label: "Financial", emoji: "💰" },
  { key: "travel", label: "Travel", emoji: "🧳" },
  { key: "hobby", label: "Hobby & creativity", emoji: "🎨" },
  { key: "experience", label: "Experience", emoji: "✨" },
  { key: "skill", label: "Skill to learn", emoji: "📚" },
  { key: "home", label: "Dream home", emoji: "🏡" },
  { key: "business", label: "Future business", emoji: "🌟" },
  { key: "living", label: "Place to live", emoji: "🗺️" },
  { key: "health", label: "Health & wellness", emoji: "🌿" },
  { key: "other", label: "Something else", emoji: "🌸" },
];

const STATUSES: { key: GoalStatus; label: string; emoji: string }[] = [
  { key: "dreaming", label: "Dreaming", emoji: "☁️" },
  { key: "in_progress", label: "Growing", emoji: "🌿" },
  { key: "achieved", label: "Achieved", emoji: "🌸" },
  { key: "paused", label: "Resting", emoji: "🌙" },
];

function prettyDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function Goals() {
  const [supabase] = useState(() => createClient());

  const [goals, setGoals] = useState<Goal[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Add form
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("goal");
  const [area, setArea] = useState<Area | "">("");
  const [targetDate, setTargetDate] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // Filters
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");
  const [areaFilter, setAreaFilter] = useState<Area | "all">("all");
  const [statusFilter, setStatusFilter] = useState<GoalStatus | "all">("all");

  // Editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editArea, setEditArea] = useState<Area | "">("");
  const [editDate, setEditDate] = useState("");

  // New milestone text, one box per goal
  const [newMilestone, setNewMilestone] = useState<Record<string, string>>({});

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("goals")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        setMessage(
          `I couldn't open your goals: ${error.message}. Nothing is lost. Try refreshing.`
        );
        setLoading(false);
        return;
      }
      setGoals(data as Goal[]);

      const { data: ms, error: msError } = await supabase
        .from("goal_milestones")
        .select("id,goal_id,text,done,position")
        .order("position", { ascending: true });

      if (msError) {
        setMessage(`I couldn't load your milestones: ${msError.message}`);
      } else {
        setMilestones(ms as Milestone[]);
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function addGoal() {
    const trimmed = title.trim();
    if (trimmed === "") return;
    setMessage("");
    setSaving(true);

    const { data, error } = await supabase
      .from("goals")
      .insert({
        title: trimmed,
        kind,
        area: area === "" ? null : area,
        target_date: targetDate === "" ? null : targetDate,
        description: description.trim() === "" ? null : description.trim(),
      })
      .select()
      .single();

    setSaving(false);

    if (error) {
      setMessage(`That wasn't saved: ${error.message}. It's still in the box, so nothing is lost.`);
      return;
    }
    setGoals((prev) => [data as Goal, ...prev]);
    setTitle("");
    setArea("");
    setTargetDate("");
    setDescription("");
  }

  async function updateGoal(
    id: string,
    changes: Partial<
      Pick<Goal, "title" | "description" | "area" | "target_date" | "status">
    >
  ): Promise<boolean> {
    setMessage("");
    const { data, error } = await supabase
      .from("goals")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      setMessage(`I couldn't save that change: ${error.message}`);
      return false;
    }
    setGoals((prev) => prev.map((g) => (g.id === id ? (data as Goal) : g)));
    return true;
  }

  async function deleteGoal(goal: Goal) {
    const sure = window.confirm(
      `Delete "${goal.title}" and its milestones? This can't be undone.`
    );
    if (!sure) return;
    setMessage("");

    const { error } = await supabase.from("goals").delete().eq("id", goal.id);
    if (error) {
      setMessage(`I couldn't delete that: ${error.message}`);
      return;
    }
    setGoals((prev) => prev.filter((g) => g.id !== goal.id));
    setMilestones((prev) => prev.filter((m) => m.goal_id !== goal.id));
  }

  function startEdit(goal: Goal) {
    setEditingId(goal.id);
    setEditTitle(goal.title);
    setEditDescription(goal.description ?? "");
    setEditArea(goal.area ?? "");
    setEditDate(goal.target_date ?? "");
  }

  function cancelEdit() {
    setEditingId(null);
  }

  async function saveEdit() {
    const trimmed = editTitle.trim();
    if (trimmed === "" || !editingId) return;
    const ok = await updateGoal(editingId, {
      title: trimmed,
      description: editDescription.trim() === "" ? null : editDescription.trim(),
      area: editArea === "" ? null : editArea,
      target_date: editDate === "" ? null : editDate,
    });
    if (ok) setEditingId(null);
  }

  async function addMilestone(goalId: string) {
    const text = (newMilestone[goalId] ?? "").trim();
    if (text === "") return;
    setMessage("");

    const position = milestones.filter((m) => m.goal_id === goalId).length;
    const { data, error } = await supabase
      .from("goal_milestones")
      .insert({ goal_id: goalId, text, position })
      .select("id,goal_id,text,done,position")
      .single();

    if (error) {
      setMessage(`I couldn't add that milestone: ${error.message}`);
      return;
    }
    setMilestones((prev) => [...prev, data as Milestone]);
    setNewMilestone((prev) => ({ ...prev, [goalId]: "" }));
  }

  async function toggleMilestone(m: Milestone) {
    setMessage("");
    const { data, error } = await supabase
      .from("goal_milestones")
      .update({ done: !m.done })
      .eq("id", m.id)
      .select("id,goal_id,text,done,position")
      .single();

    if (error) {
      setMessage(`I couldn't update that: ${error.message}`);
      return;
    }
    setMilestones((prev) => prev.map((x) => (x.id === m.id ? (data as Milestone) : x)));
  }

  async function deleteMilestone(id: string) {
    setMessage("");
    const { error } = await supabase.from("goal_milestones").delete().eq("id", id);
    if (error) {
      setMessage(`I couldn't remove that: ${error.message}`);
      return;
    }
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  }

  const visible = goals.filter((g) => {
    if (kindFilter !== "all" && g.kind !== kindFilter) return false;
    if (areaFilter !== "all" && g.area !== areaFilter) return false;
    if (statusFilter !== "all" && g.status !== statusFilter) return false;
    return true;
  });

  const filtersActive =
    kindFilter !== "all" || areaFilter !== "all" || statusFilter !== "all";

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-butter-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">Goals & bucket list 🌟</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          Big dreams and small wishes, all in one place. There&apos;s no deadline
          you have to meet. Plans can change, and so can you.
        </p>
      </section>

      {message && (
        <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      {/* ADD */}
      <section className="rounded-3xl bg-cream-50 p-5 shadow-sm">
        <h2 className="text-lg font-bold">Add something</h2>

        <div className="mt-3 flex flex-wrap gap-2">
          {(["goal", "bucket"] as Kind[]).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                kind === k ? "bg-sage-600 text-white" : "bg-butter-100"
              }`}
            >
              {k === "goal" ? "🎯 A goal" : "🪣 Bucket list"}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={title}
          maxLength={150}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            kind === "goal"
              ? "What would you like to work toward?"
              : "What would you love to experience someday?"
          }
          aria-label="Title"
          className="mt-3 w-full rounded-2xl border-2 border-butter-300 bg-white px-4 py-3 focus:outline-none focus:border-sage-600"
        />

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="A few words about it (optional)"
          rows={2}
          className="mt-3 w-full resize-none rounded-2xl border-2 border-butter-300 bg-white px-4 py-3 focus:outline-none focus:border-sage-600"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm text-cocoa-500">
            Area:{" "}
            <select
              value={area}
              onChange={(e) => setArea(e.target.value as Area | "")}
              className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
            >
              <option value="">Choose later</option>
              {AREAS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.emoji} {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-cocoa-500">
            Target date (optional):{" "}
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
            />
          </label>
        </div>

        <button
          onClick={addGoal}
          disabled={title.trim() === "" || saving}
          className="mt-4 rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </section>

      {/* FILTERS */}
      <section className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-cocoa-500">
        <label>
          Show:{" "}
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as Kind | "all")}
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">Everything</option>
            <option value="goal">🎯 Goals</option>
            <option value="bucket">🪣 Bucket list</option>
          </select>
        </label>
        <label>
          Area:{" "}
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value as Area | "all")}
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">All</option>
            {AREAS.map((a) => (
              <option key={a.key} value={a.key}>
                {a.emoji} {a.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status:{" "}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as GoalStatus | "all")}
            className="rounded-full bg-cream-50 px-3 py-1 text-sm text-cocoa-700"
          >
            <option value="all">All</option>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.emoji} {s.label}
              </option>
            ))}
          </select>
        </label>
        {filtersActive && (
          <button
            onClick={() => {
              setKindFilter("all");
              setAreaFilter("all");
              setStatusFilter("all");
            }}
            className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold text-cocoa-700"
          >
            Clear filters
          </button>
        )}
      </section>

      {/* LIST */}
      {loading ? (
        <p className="text-cocoa-500">Opening your dreams... 🌱</p>
      ) : visible.length === 0 ? (
        <p className="text-cocoa-500">
          {goals.length === 0
            ? "Nothing here yet. Whenever a dream comes to mind, it has a home here. 🌸"
            : "Nothing matches those filters. Try clearing them. 🌱"}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {visible.map((goal) => {
            const areaInfo = AREAS.find((a) => a.key === goal.area);
            const statusInfo = STATUSES.find((s) => s.key === goal.status);
            const goalMilestones = milestones
              .filter((m) => m.goal_id === goal.id)
              .sort((a, b) => a.position - b.position);
            const doneCount = goalMilestones.filter((m) => m.done).length;
            const total = goalMilestones.length;
            const percent =
              goal.status === "achieved"
                ? 100
                : total > 0
                ? Math.round((doneCount / total) * 100)
                : null;
            const allDone = total > 0 && doneCount === total && goal.status !== "achieved";

            return (
              <li key={goal.id} className="rounded-3xl bg-cream-50 p-5 shadow-sm">
                {editingId === goal.id ? (
                  <div className="flex flex-col gap-3">
                    <input
                      type="text"
                      value={editTitle}
                      maxLength={150}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Title"
                      className="w-full rounded-2xl border-2 border-sage-300 bg-white px-4 py-2 focus:outline-none focus:border-sage-600"
                    />
                    <textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      rows={3}
                      aria-label="Description"
                      className="w-full resize-none rounded-2xl border-2 border-sage-300 bg-white px-4 py-2 focus:outline-none focus:border-sage-600"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="text-sm text-cocoa-500">
                        Area:{" "}
                        <select
                          value={editArea}
                          onChange={(e) => setEditArea(e.target.value as Area | "")}
                          className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                        >
                          <option value="">None</option>
                          {AREAS.map((a) => (
                            <option key={a.key} value={a.key}>
                              {a.emoji} {a.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm text-cocoa-500">
                        Target date:{" "}
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={saveEdit}
                        disabled={editTitle.trim() === ""}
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
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-butter-100 px-3 py-1 text-xs font-bold">
                        {goal.kind === "goal" ? "🎯 Goal" : "🪣 Bucket list"}
                      </span>
                      {areaInfo && (
                        <span className="rounded-full bg-pond-100 px-3 py-1 text-xs font-bold">
                          {areaInfo.emoji} {areaInfo.label}
                        </span>
                      )}
                      {statusInfo && (
                        <span className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold">
                          {statusInfo.emoji} {statusInfo.label}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 text-lg font-bold">{goal.title}</h3>
                    {goal.description && (
                      <p className="mt-1 whitespace-pre-wrap text-sm">
                        {goal.description}
                      </p>
                    )}
                    {goal.target_date && (
                      <p className="mt-1 text-xs text-cocoa-500">
                        Hoping for: {prettyDate(goal.target_date)}
                      </p>
                    )}

                    {/* PROGRESS */}
                    <div className="mt-3">
                      {percent === null ? (
                        <p className="text-xs text-cocoa-500">
                          Add a few small milestones to watch it grow. 🌱
                        </p>
                      ) : (
                        <>
                          <div
                            role="progressbar"
                            aria-valuenow={percent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label="Progress"
                            className="h-3 w-full rounded-full bg-white"
                          >
                            <div
                              className="h-3 rounded-full bg-sage-600"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <p className="mt-1 text-xs text-cocoa-500">
                            {goal.status === "achieved"
                              ? "Achieved 🌸"
                              : `${doneCount} of ${total} milestones done 🌱`}
                          </p>
                        </>
                      )}
                    </div>

                    {/* MILESTONES */}
                    {goalMilestones.length > 0 && (
                      <ul className="mt-3 flex flex-col gap-2 rounded-2xl bg-sage-100 p-3">
                        {goalMilestones.map((m) => (
                          <li key={m.id} className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={m.done}
                              onChange={() => toggleMilestone(m)}
                              aria-label="Mark milestone as done"
                              className="mt-1 h-4 w-4 shrink-0 accent-sage-600"
                            />
                            <span
                              className={`flex-1 text-sm ${
                                m.done ? "text-cocoa-500 line-through" : ""
                              }`}
                            >
                              {m.text}
                            </span>
                            <button
                              onClick={() => deleteMilestone(m.id)}
                              aria-label="Remove milestone"
                              className="shrink-0 rounded-full bg-cream-50 px-2 text-xs"
                            >
                              ✕
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newMilestone[goal.id] ?? ""}
                        maxLength={150}
                        onChange={(e) =>
                          setNewMilestone((prev) => ({
                            ...prev,
                            [goal.id]: e.target.value,
                          }))
                        }
                        placeholder="Add a small milestone"
                        aria-label="Add a small milestone"
                        className="min-w-0 flex-1 rounded-full border-2 border-butter-300 bg-white px-4 py-2 text-sm focus:outline-none focus:border-sage-600"
                      />
                      <button
                        onClick={() => addMilestone(goal.id)}
                        disabled={(newMilestone[goal.id] ?? "").trim() === ""}
                        className="rounded-full bg-sage-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>

                    {allDone && (
                      <button
                        onClick={() => updateGoal(goal.id, { status: "achieved" })}
                        className="mt-3 rounded-full bg-butter-300 px-4 py-2 text-sm font-bold"
                      >
                        Every milestone is done. Mark it achieved 🌸
                      </button>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <label className="text-sm text-cocoa-500">
                        Status:{" "}
                        <select
                          value={goal.status}
                          onChange={(e) =>
                            updateGoal(goal.id, {
                              status: e.target.value as GoalStatus,
                            })
                          }
                          className="rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
                        >
                          {STATUSES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.emoji} {s.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        onClick={() => startEdit(goal)}
                        className="rounded-full bg-pond-100 px-3 py-1 text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteGoal(goal)}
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
    </div>
  );
}