"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ShelfBook } from "@/components/shelfData";

type Item = { id: string; title: string | null; text: string; done: boolean; due_date: string | null };

export default function ShelfList() {
  const params = useParams<{ key: string }>();
  const id = params?.key ?? "";
  const [book, setBook] = useState<ShelfBook | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const supabase = createClient();
      const b = await supabase.from("shelf_books").select("*").eq("id", id).maybeSingle();
      if (cancelled) return;
      if (b.error) {
        setState("missing");
        return;
      }
      if (!b.data) {
        setState("missing");
        return;
      }
      const found = b.data as ShelfBook;
      setBook(found);
      let q = supabase.from("brain_dumps").select("id,title,text,done,due_date");
      if (found.category_key) q = q.eq("category", found.category_key);
      else if (found.custom_category_id) q = q.eq("custom_category_id", found.custom_category_id);
      else {
        setItems([]);
        setState("ready");
        return;
      }
      const r = await q.order("created_at", { ascending: false });
      if (cancelled) return;
      if (r.error) {
        setState("error");
        return;
      }
      setItems((r.data ?? []) as Item[]);
      setState("ready");
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state === "loading") return <p>Opening your book...</p>;
  if (state === "missing") return <p className="font-bold">I could not find that book.</p>;
  if (state === "error") return <p>Hmm, I could not open this book. Please try again in a moment.</p>;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{book?.label}</h1>
      {items.length === 0 && (
        <p className="rounded-3xl bg-cream-100 p-4">
          This book is empty for now. Thoughts you organize into {book?.label} will show up here.
        </p>
      )}
      {items.map((it) => (
        <div key={it.id} className="rounded-3xl border-2 border-cream-100 bg-white p-4 shadow-sm">
          <div className={`font-bold ${it.done ? "line-through opacity-60" : ""}`}>{it.title || it.text}</div>
          {it.title && <div className="mt-1 text-sm">{it.text}</div>}
          {it.due_date && <div className="mt-1 text-xs font-bold">Date: {it.due_date}</div>}
        </div>
      ))}
      <Link href="/inbox" className="font-bold underline">
        Edit or move thoughts in my inbox
      </Link>
    </div>
  );
}