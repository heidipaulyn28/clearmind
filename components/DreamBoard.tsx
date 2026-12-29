"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Card = {
  id: string;
  goal_id: string | null;
  image_path: string;
  caption: string | null;
  x: number;
  y: number;
};

type GoalOption = { id: string; title: string };

const CARD_WIDTH = 42; // percent of the board's width
const MAX_X = 100 - CARD_WIDTH;
const MAX_Y = 88;
const KEY_STEP = 2;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

// Shrinks a photo and re-saves it as a JPEG. This also removes hidden
// details in the photo, like where it was taken.
async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no blob"))),
      "image/jpeg",
      0.85
    );
  });
}

export default function DreamBoard() {
  const [supabase] = useState(() => createClient());

  const [cards, setCards] = useState<Card[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [goals, setGoals] = useState<GoalOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Add form
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [goalId, setGoalId] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Caption editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState("");

  // Dragging
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
  } | null>(null);
  const latest = useRef<Record<string, { x: number; y: number }>>({});
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadUrls = useCallback(
    async (list: Card[]) => {
      if (list.length === 0) {
        setUrls({});
        return;
      }
      const { data, error } = await supabase.storage
        .from("dream-board")
        .createSignedUrls(
          list.map((c) => c.image_path),
          3600
        );
      if (error || !data) {
        setMessage("I couldn't load your pictures just now. Try refreshing. Nothing is lost.");
        return;
      }
      const map: Record<string, string> = {};
      for (const entry of data) {
        if (entry.path && entry.signedUrl) map[entry.path] = entry.signedUrl;
      }
      setUrls(map);
    },
    [supabase]
  );

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("dream_cards")
        .select("id,goal_id,image_path,caption,x,y")
        .order("created_at", { ascending: true });

      if (error) {
        setMessage(`I couldn't open your board: ${error.message}. Nothing is lost.`);
        setLoading(false);
        return;
      }
      const list = (data as Card[]).map((c) => ({
        ...c,
        x: Number(c.x),
        y: Number(c.y),
      }));
      setCards(list);
      await loadUrls(list);

      const { data: goalData } = await supabase
        .from("goals")
        .select("id,title")
        .order("created_at", { ascending: false });
      if (goalData) setGoals(goalData as GoalOption[]);

      setLoading(false);
    }
    load();
  }, [supabase, loadUrls]);

  // ---------- ADDING A PICTURE ----------

  async function addCard() {
    if (!file) return;
    setMessage("");
    setUploading(true);

    let uploadedPath: string | null = null;
    try {
      let blob: Blob;
      try {
        blob = await prepareImage(file);
      } catch {
        setMessage(
          "I couldn't read that picture. Try a JPG, PNG or WebP image."
        );
        return;
      }

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setMessage("Please sign in again, then try once more.");
        return;
      }

      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("dream-board")
        .upload(path, blob, { contentType: "image/jpeg" });
      if (uploadError) {
        setMessage(`The picture wasn't saved: ${uploadError.message}`);
        return;
      }
      uploadedPath = path;

      // A gentle starting spot, so new cards don't all pile up.
      const n = cards.length;
      const startX = 5 + (n % 2) * 50;
      const startY = 3 + (Math.floor(n / 2) % 3) * 30;

      const { data, error } = await supabase
        .from("dream_cards")
        .insert({
          image_path: path,
          caption: caption.trim() === "" ? null : caption.trim(),
          goal_id: goalId === "" ? null : goalId,
          x: startX,
          y: startY,
        })
        .select("id,goal_id,image_path,caption,x,y")
        .single();

      if (error) {
        await supabase.storage.from("dream-board").remove([path]);
        setMessage(`The card wasn't saved: ${error.message}`);
        return;
      }

      const card = { ...(data as Card), x: Number(data.x), y: Number(data.y) };
      const next = [...cards, card];
      setCards(next);
      await loadUrls(next);

      uploadedPath = null;
      setFile(null);
      setCaption("");
      setGoalId("");
      if (fileInput.current) fileInput.current.value = "";
    } finally {
      if (uploadedPath) {
        await supabase.storage.from("dream-board").remove([uploadedPath]);
      }
      setUploading(false);
    }
  }

  // ---------- CHANGING A CARD ----------

  async function updateCard(
    id: string,
    changes: Partial<Pick<Card, "caption" | "goal_id" | "x" | "y">>
  ): Promise<boolean> {
    const { error } = await supabase
      .from("dream_cards")
      .update(changes)
      .eq("id", id);
    if (error) {
      setMessage(`I couldn't save that change: ${error.message}`);
      return false;
    }
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...changes } : c)));
    return true;
  }

  async function saveCaption() {
    if (!editingId) return;
    const text = editCaption.trim();
    const ok = await updateCard(editingId, { caption: text === "" ? null : text });
    if (ok) setEditingId(null);
  }

  async function deleteCard(card: Card) {
    const sure = window.confirm("Remove this picture from your board? This can't be undone.");
    if (!sure) return;
    setMessage("");

    const { error } = await supabase.from("dream_cards").delete().eq("id", card.id);
    if (error) {
      setMessage(`I couldn't remove that: ${error.message}`);
      return;
    }
    setCards((prev) => prev.filter((c) => c.id !== card.id));

    const { error: fileError } = await supabase.storage
      .from("dream-board")
      .remove([card.image_path]);
    if (fileError) {
      setMessage(
        "The card is gone from your board, but I couldn't clear the picture file. It stays private to you."
      );
    }
  }

  // ---------- DRAGGING ----------

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>, card: Card) {
    const board = boardRef.current;
    if (!board) return;
    const rect = board.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: card.id,
      startX: e.clientX,
      startY: e.clientY,
      originX: card.x,
      originY: card.y,
      width: rect.width,
      height: rect.height,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    const x = clamp(d.originX + ((e.clientX - d.startX) / d.width) * 100, 0, MAX_X);
    const y = clamp(d.originY + ((e.clientY - d.startY) / d.height) * 100, 0, MAX_Y);
    latest.current[d.id] = { x, y };
    setCards((prev) => prev.map((c) => (c.id === d.id ? { ...c, x, y } : c)));
  }

  async function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const pos = latest.current[d.id];
    if (!pos) return;
    await updateCard(d.id, {
      x: Math.round(pos.x * 10) / 10,
      y: Math.round(pos.y * 10) / 10,
    });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, card: Card) {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-KEY_STEP, 0],
      ArrowRight: [KEY_STEP, 0],
      ArrowUp: [0, -KEY_STEP],
      ArrowDown: [0, KEY_STEP],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();

    const current = latest.current[card.id] ?? { x: card.x, y: card.y };
    const x = clamp(current.x + move[0], 0, MAX_X);
    const y = clamp(current.y + move[1], 0, MAX_Y);
    latest.current[card.id] = { x, y };
    setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, x, y } : c)));

    if (keyTimer.current) clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => {
      updateCard(card.id, {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
      });
    }, 500);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-lavender-100 p-5 shadow-sm">
        <h1 className="text-2xl font-bold">My dream board 🖼️</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          Pin pictures that make you smile, then drag them wherever you like.
          Your pictures are private to your account.
        </p>
      </section>

      {message && (
        <p className="rounded-2xl bg-blush-100 p-3 text-sm">{message}</p>
      )}

      {/* ADD A PICTURE */}
      <section className="rounded-3xl bg-cream-50 p-5 shadow-sm">
        <h2 className="text-lg font-bold">Add a picture</h2>

        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          aria-label="Choose a picture"
          className="mt-3 block w-full text-sm"
        />

        <input
          type="text"
          value={caption}
          maxLength={120}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="A short caption (optional)"
          aria-label="Caption"
          className="mt-3 w-full rounded-2xl border-2 border-butter-300 bg-white px-4 py-2 focus:outline-none focus:border-sage-600"
        />

        {goals.length > 0 && (
          <label className="mt-3 block text-sm text-cocoa-500">
            Link to a goal (optional):{" "}
            <select
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="max-w-full rounded-full bg-lavender-100 px-3 py-1 text-sm text-cocoa-700"
            >
              <option value="">No link</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title.length > 50 ? g.title.slice(0, 47) + "..." : g.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <p className="mt-3 text-xs text-cocoa-500">
          Pictures are resized before saving, and hidden details like the place a
          photo was taken are removed.
        </p>

        <button
          onClick={addCard}
          disabled={!file || uploading}
          className="mt-3 rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
        >
          {uploading ? "Pinning... 📌" : "Add to my board"}
        </button>
      </section>

      {/* THE BOARD */}
      <section>
        {loading ? (
          <p className="text-cocoa-500">Opening your board... 🌱</p>
        ) : cards.length === 0 ? (
          <p className="text-cocoa-500">
            Your board is empty. Add a picture of somewhere you&apos;d love to
            go, something you want to make, or anything that feels like home. 🌸
          </p>
        ) : (
          <>
            <p className="mb-2 text-xs text-cocoa-500">
              Drag a picture by its ✥ handle. With a keyboard, focus the handle
              and use the arrow keys.
            </p>
            <div
              ref={boardRef}
              className="relative h-[640px] w-full overflow-hidden rounded-3xl bg-butter-100 shadow-inner"
            >
              {cards.map((card) => {
                const url = urls[card.image_path];
                const goal = goals.find((g) => g.id === card.goal_id);
                return (
                  <div
                    key={card.id}
                    className="absolute rounded-2xl bg-white p-2 shadow-md"
                    style={{
                      left: `${card.x}%`,
                      top: `${card.y}%`,
                      width: `${CARD_WIDTH}%`,
                    }}
                  >
                    <div className="relative">
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url}
                          alt={card.caption ?? "Dream board picture"}
                          draggable={false}
                          className="h-32 w-full rounded-xl object-cover select-none"
                        />
                      ) : (
                        <div className="flex h-32 w-full items-center justify-center rounded-xl bg-cream-50 text-xs text-cocoa-500">
                          Loading... 🌱
                        </div>
                      )}
                      <button
                        onPointerDown={(e) => onPointerDown(e, card)}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                        onKeyDown={(e) => onKeyDown(e, card)}
                        aria-label="Move this picture"
                        style={{ touchAction: "none" }}
                        className="absolute left-1 top-1 cursor-grab rounded-full bg-white/90 px-2 py-1 text-sm shadow active:cursor-grabbing"
                      >
                        ✥
                      </button>
                    </div>

                    {editingId === card.id ? (
                      <div className="mt-2 flex flex-col gap-1">
                        <input
                          type="text"
                          value={editCaption}
                          maxLength={120}
                          onChange={(e) => setEditCaption(e.target.value)}
                          aria-label="Caption"
                          className="w-full rounded-full border-2 border-butter-300 px-3 py-1 text-xs focus:outline-none focus:border-sage-600"
                        />
                        <div className="flex gap-1">
                          <button
                            onClick={saveCaption}
                            className="rounded-full bg-sage-600 px-3 py-1 text-xs font-bold text-white"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1">
                        {card.caption && (
                          <p className="text-xs font-bold">{card.caption}</p>
                        )}
                        {goal && (
                          <p className="text-[11px] text-cocoa-500">
                            🌟 {goal.title.length > 30 ? goal.title.slice(0, 27) + "..." : goal.title}
                          </p>
                        )}
                        <div className="mt-1 flex gap-1">
                          <button
                            onClick={() => {
                              setEditingId(card.id);
                              setEditCaption(card.caption ?? "");
                            }}
                            className="rounded-full bg-pond-100 px-2 py-0.5 text-[11px]"
                          >
                            Caption
                          </button>
                          <button
                            onClick={() => deleteCard(card)}
                            className="rounded-full bg-blush-100 px-2 py-0.5 text-[11px]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-cocoa-500">
              If pictures stop showing after you&apos;ve had this page open for a
              long while, refresh it. Their private links refresh every hour.
            </p>
          </>
        )}
      </section>
    </div>
  );
}