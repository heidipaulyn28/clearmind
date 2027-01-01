"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { BOOK_ICON, COLORS, DEFAULT_BOOKS } from "@/components/shelfData";
import type { ColorKey, ShelfBook } from "@/components/shelfData";

const BUCKET = "book-covers";
const SEEDED_FLAG = "clearmind-shelf-seeded";

function chunk<T>(list: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += size) rows.push(list.slice(i, i + size));
  return rows;
}

async function resizeImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const max = 640;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/webp", 0.85)
  );
}

const seedRows = DEFAULT_BOOKS.map((b, i) => ({
  label: b.label,
  category_key: b.key,
  color: b.color,
  sort_order: (i + 1) * 1000,
}));

export default function Bookshelf() {
  const [supabase] = useState(() => createClient());
  const [books, setBooks] = useState<ShelfBook[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<ColorKey>("sage");
  const fileRef = useRef<HTMLInputElement>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const first = await supabase.from("shelf_books").select("*").order("sort_order", { ascending: true });
    if (first.error) {
      setStatus("error");
      return;
    }
    let rows = (first.data ?? []) as ShelfBook[];
    let seeded = false;
    try {
      seeded = !!localStorage.getItem(SEEDED_FLAG);
    } catch {}
    if (rows.length === 0 && !seeded) {
      const up = await supabase
        .from("shelf_books")
        .upsert(seedRows, { onConflict: "user_id,category_key", ignoreDuplicates: true });
      if (up.error) {
        setStatus("error");
        return;
      }
      try {
        localStorage.setItem(SEEDED_FLAG, "1");
      } catch {}
      const again = await supabase.from("shelf_books").select("*").order("sort_order", { ascending: true });
      rows = (again.data ?? []) as ShelfBook[];
    }
    const paths = rows.filter((r) => r.cover_path).map((r) => r.cover_path as string);
    const map: Record<string, string> = {};
    if (paths.length > 0) {
      const signed = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
      (signed.data ?? []).forEach((s) => {
        if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
      });
    }
    const cres = await supabase.from("brain_dumps").select("category,custom_category_id");
    const tally: Record<string, number> = {};
    (cres.data ?? []).forEach((r: { category: string | null; custom_category_id: string | null }) => {
      const k = r.custom_category_id ?? r.category;
      if (k) tally[k] = (tally[k] ?? 0) + 1;
    });
    setCounts(tally);
    setCovers(map);
    setBooks(rows);
    setStatus("ready");
  }, [supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = books.find((b) => b.id === selectedId) ?? null;
  const missingStarters = DEFAULT_BOOKS.some((d) => !books.some((b) => b.category_key === d.key));

  function pick(b: ShelfBook) {
    setSelectedId(b.id);
    setNameDraft(b.label);
    setConfirmRemove(false);
    setNote("");
  }

  function patchLocal(id: string, changes: Partial<ShelfBook>) {
    setBooks((list) => list.map((b) => (b.id === id ? { ...b, ...changes } : b)));
  }

  async function saveName() {
    if (!selected) return;
    const clean = nameDraft.trim();
    if (clean.length < 1 || clean.length > 24) {
      setNote("Please use 1 to 24 letters for the name.");
      return;
    }
    const { error } = await supabase.from("shelf_books").update({ label: clean }).eq("id", selected.id);
    if (error) {
      setNote("Hmm, the name did not save. Please try again.");
      return;
    }
    patchLocal(selected.id, { label: clean });
    setNote("Name saved.");
  }

  async function changeColor(c: ColorKey) {
    if (!selected) return;
    const before = selected.color;
    patchLocal(selected.id, { color: c });
    const { error } = await supabase.from("shelf_books").update({ color: c }).eq("id", selected.id);
    if (error) {
      patchLocal(selected.id, { color: before });
      setNote("Hmm, the color did not save. Please try again.");
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selected) return;
    setBusy(true);
    setNote("");
    try {
      const blob = await resizeImage(file);
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) throw new Error("not signed in");
      const path = `${uid}/${selected.id}-${Date.now()}.webp`;
      const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/webp" });
      if (up.error) throw up.error;
      const upd = await supabase.from("shelf_books").update({ cover_path: path }).eq("id", selected.id);
      if (upd.error) throw upd.error;
      const old = selected.cover_path;
      if (old) await supabase.storage.from(BUCKET).remove([old]);
      const signed = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (signed.data?.signedUrl) setCovers((m) => ({ ...m, [path]: signed.data!.signedUrl }));
      patchLocal(selected.id, { cover_path: path });
      setNote("Your picture is on the book!");
    } catch {
      setNote("I could not use that picture. Please try a JPG or PNG photo.");
    }
    setBusy(false);
  }

  async function removePicture() {
    if (!selected || !selected.cover_path) return;
    const old = selected.cover_path;
    const { error } = await supabase.from("shelf_books").update({ cover_path: null }).eq("id", selected.id);
    if (error) {
      setNote("Hmm, that did not work. Please try again.");
      return;
    }
    await supabase.storage.from(BUCKET).remove([old]);
    patchLocal(selected.id, { cover_path: null });
    setNote("Picture removed.");
  }

  async function removeBook() {
    if (!selected) return;
    const old = selected.cover_path;
    const { error } = await supabase.from("shelf_books").delete().eq("id", selected.id);
    if (error) {
      setNote("Hmm, that did not work. Please try again.");
      return;
    }
    if (old) await supabase.storage.from(BUCKET).remove([old]);
    setBooks((list) => list.filter((b) => b.id !== selected.id));
    setSelectedId(null);
    setConfirmRemove(false);
  }

  async function createBook() {
    const clean = newName.trim();
    if (clean.length < 1 || clean.length > 24) {
      setNote("Please use 1 to 24 letters for the book name.");
      return;
    }
    setBusy(true);
    setNote("");
    const cat = await supabase.from("custom_categories").insert({ label: clean }).select("id").single();
    if (cat.error || !cat.data) {
      setBusy(false);
      setNote("Hmm, I could not make the book. Please try again.");
      return;
    }
    const last = books.reduce((m, b) => Math.max(m, b.sort_order), 0);
    const ins = await supabase
      .from("shelf_books")
      .insert({ label: clean, custom_category_id: cat.data.id, color: newColor, sort_order: last + 1000 })
      .select("*")
      .single();
    setBusy(false);
    if (ins.error || !ins.data) {
      setNote("Hmm, I could not make the book. Please try again.");
      return;
    }
    setBooks((list) => [...list, ins.data as ShelfBook]);
    setNewName("");
    setNewOpen(false);
    setNote("Your new book is on the shelf!");
  }

  async function restoreStarters() {
    setBusy(true);
    await supabase.from("shelf_books").upsert(seedRows, { onConflict: "user_id,category_key", ignoreDuplicates: true });
    await load();
    setBusy(false);
  }

  function ColorDots({ value, onPick }: { value: ColorKey; onPick: (c: ColorKey) => void }) {
    return (
      <div className="flex flex-wrap gap-2">
        {(Object.keys(COLORS) as ColorKey[]).map((c) => (
          <button
            key={c}
            type="button"
            aria-label={COLORS[c].name}
            onClick={() => onPick(c)}
            className={`h-9 w-9 rounded-full border-2 ${value === c ? "ring-4 ring-sage-600" : ""}`}
            style={{ background: COLORS[c].bg, borderColor: COLORS[c].bd }}
          />
        ))}
      </div>
    );
  }

  function Tile({ b }: { b: ShelfBook }) {
    const colors = COLORS[b.color] ?? COLORS.sage;
    const icon = DEFAULT_BOOKS.find((d) => d.key === b.category_key)?.icon ?? BOOK_ICON;
    const cover = b.cover_path ? covers[b.cover_path] : undefined;
    const count = counts[b.custom_category_id ?? b.category_key ?? ""] ?? 0;
    const ring = editing && selectedId === b.id ? "ring-4 ring-sage-600" : "";
    const inner = (
      <div className="relative h-52 w-full">
        <div
          className={`absolute inset-0 overflow-hidden rounded-[22px] border shadow-md ${ring}`}
          style={{
            background: colors.bg,
            borderColor: colors.bd,
            backgroundImage: cover ? `url("${cover}")` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          {!cover && (
            <div className="flex h-3/5 items-center justify-center">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#5a4636" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {icon.map((d, n) => (
                  <path key={n} d={d} />
                ))}
              </svg>
            </div>
          )}
        </div>
        <div className="absolute right-[-6px] top-[28%] flex h-9 w-14 items-center justify-center rounded-l-2xl border border-dashed border-cocoa-500/40 bg-cream-50 shadow">
          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-cocoa-500/50">
            <span className="h-0.5 w-2.5 rounded bg-cocoa-500/60" />
          </span>
        </div>
        <div className="absolute inset-x-[-4px] bottom-3 rounded-xl bg-cream-50 p-1 shadow">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-cocoa-500/40 px-3 py-1.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{b.label}</div>
              <div className="text-xs text-cocoa-500">
                {count} {count === 1 ? "thought" : "thoughts"}
              </div>
            </div>
            {editing ? (
              <span className="text-xs font-bold">Edit</span>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a6a55" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            )}
          </div>
        </div>
      </div>
    );
    if (editing) {
      return (
        <button type="button" onClick={() => pick(b)} className="block w-full text-left">
          {inner}
        </button>
      );
    }
    return (
      <Link href={`/shelf/${b.id}`} className="block w-full">
        {inner}
      </Link>
    );
  }
  if (status === "loading") return <p className="font-semibold">Opening your bookshelf...</p>;
  if (status === "error") {
    return (
      <div className="rounded-3xl bg-cream-100 p-4">
        <p className="font-semibold">Hmm, I could not open your bookshelf.</p>
        <button type="button" onClick={() => void load()} className="mt-2 rounded-full bg-sage-600 px-4 py-2 font-bold text-white">
          Try again
        </button>
      </div>
    );
  }

  const rows = chunk(books, 2);

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xl font-bold">My bookshelf</h2>
        <button
          type="button"
          onClick={() => {
            setEditing(!editing);
            setSelectedId(null);
            setNewOpen(false);
            setNote("");
          }}
          className={`rounded-full border-2 border-sage-300 px-4 py-1.5 text-sm font-bold ${editing ? "bg-sage-600 text-white" : "bg-white"}`}
        >
          {editing ? "Done" : "Customize"}
        </button>
      </div>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />

      {editing && (
        <div className="mb-3 flex flex-col gap-3 rounded-3xl border-2 border-sage-300 bg-white p-4 shadow-sm">
          {!selected && !newOpen && <p className="text-sm font-semibold">Tap a book to change its picture, name or color.</p>}
          {selected && (
            <div className="flex flex-col gap-3">
              <p className="font-bold">Editing: {selected.label}</p>
              <div className="flex gap-2">
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={24}
                  className="min-w-0 flex-1 rounded-2xl border-2 border-cream-100 bg-cream-50 px-3 py-2"
                  aria-label="Book name"
                />
                <button type="button" onClick={() => void saveName()} className="rounded-full bg-sage-600 px-4 font-bold text-white">
                  Save name
                </button>
              </div>
              <ColorDots value={selected.color} onPick={(c) => void changeColor(c)} />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                  className="rounded-full bg-butter-100 px-4 py-2 font-bold disabled:opacity-50"
                >
                  {busy ? "Adding..." : "Choose a picture"}
                </button>
                {selected.cover_path && (
                  <button type="button" onClick={() => void removePicture()} className="rounded-full bg-pond-100 px-4 py-2 font-bold">
                    Remove picture
                  </button>
                )}
                {!confirmRemove && (
                  <button type="button" onClick={() => setConfirmRemove(true)} className="rounded-full bg-blush-100 px-4 py-2 font-bold">
                    Remove book
                  </button>
                )}
              </div>
              {confirmRemove && (
                <div className="rounded-2xl bg-blush-100 p-3">
                  <p className="text-sm font-semibold">Take this book off your shelf? Your thoughts are never deleted.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => void removeBook()} className="rounded-full bg-white px-4 py-1.5 font-bold">
                      Yes, remove it
                    </button>
                    <button type="button" onClick={() => setConfirmRemove(false)} className="rounded-full bg-white px-4 py-1.5 font-bold">
                      Keep it
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {newOpen && (
            <div className="flex flex-col gap-3">
              <p className="font-bold">Make a new book</p>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={24}
                placeholder="Book name, like Pottery"
                className="rounded-2xl border-2 border-cream-100 bg-cream-50 px-3 py-2"
                aria-label="New book name"
              />
              <ColorDots value={newColor} onPick={setNewColor} />
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void createBook()} className="rounded-full bg-sage-600 px-4 py-2 font-bold text-white disabled:opacity-50">
                  Make book
                </button>
                <button type="button" onClick={() => setNewOpen(false)} className="rounded-full bg-cream-100 px-4 py-2 font-bold">
                  Not now
                </button>
              </div>
            </div>
          )}

          {!newOpen && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewOpen(true);
                  setSelectedId(null);
                  setNote("");
                }}
                className="rounded-full border-2 border-dashed border-sage-300 px-4 py-2 font-bold"
              >
                + New book
              </button>
              {missingStarters && (
                <button type="button" disabled={busy} onClick={() => void restoreStarters()} className="rounded-full bg-lavender-100 px-4 py-2 font-bold disabled:opacity-50">
                  Bring back starter books
                </button>
              )}
            </div>
          )}
          {note && <p className="text-sm font-semibold">{note}</p>}
        </div>
      )}

      {books.length === 0 && <p className="rounded-3xl bg-cream-100 p-4">Your shelf is empty. Tap Customize to make a book or bring back the starter books.</p>}

      <div className="flex flex-col gap-4">
        {rows.map((row, i) => (
          <div key={i}>
            <div className="grid grid-cols-2 gap-5 px-2">
              {row.map((b) => (
                <Tile key={b.id} b={b} />
              ))}
            </div>
            <div className="mt-[-1px] h-2.5 rounded bg-[#d9b98f] shadow" />
          </div>
        ))}
      </div>
    </section>
  );
}