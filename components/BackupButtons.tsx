"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const LIST_NAMES = ["inbox", "todo", "plan", "remember"];

type BackupThought = {
  id: string;
  text: string;
  list: string;
  done: boolean;
  created_at: string;
  updated_at: string;
};

export default function BackupButtons() {
  const [supabase] = useState(() => createClient());
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  async function exportBackup() {
    setMessage("");
    const { data, error } = await supabase
      .from("brain_dumps")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`I couldn't make the backup: ${error.message}`);
      return;
    }
    if (!data || data.length === 0) {
      setMessage("There's nothing to back up yet. 🌱");
      return;
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `clearmind-backup-${date}.json`;
    link.click();
    URL.revokeObjectURL(url);

    setMessage(
      `Backup downloaded (${data.length} thought${data.length === 1 ? "" : "s"}). Keep that file somewhere safe. 💾`
    );
  }

  async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage("");

    try {
      const incoming = JSON.parse(await file.text());

      const looksValid =
        Array.isArray(incoming) &&
        incoming.every(
          (t) => typeof t?.id === "string" && typeof t?.text === "string"
        );
      if (!looksValid) {
        setMessage("That file doesn't look like a ClearMind backup.");
        return;
      }

      // Works with both new backups and the older browser-style ones.
      const rows = incoming.map((t: Partial<BackupThought> & { createdAt?: string; updatedAt?: string }) => {
        const created = t.created_at ?? t.createdAt ?? new Date().toISOString();
        return {
          id: t.id,
          text: t.text,
          list: LIST_NAMES.includes(t.list ?? "") ? t.list : "inbox",
          done: t.done ?? false,
          created_at: created,
          updated_at: t.updated_at ?? t.updatedAt ?? created,
        };
      });

      // ignoreDuplicates: anything you already have is left untouched.
      const { error } = await supabase
        .from("brain_dumps")
        .upsert(rows, { onConflict: "id", ignoreDuplicates: true });

      if (error) {
        setMessage(`I couldn't restore that: ${error.message}`);
        return;
      }

      setMessage("Restored! Refreshing... 🌸");
      setTimeout(() => window.location.reload(), 800);
    } catch {
      setMessage("Sorry, I couldn't read that file.");
    } finally {
      event.target.value = "";
    }
  }

  return (
    <div className="rounded-3xl bg-pond-100 p-5">
      <h2 className="text-lg font-bold">Backup</h2>
      <p className="mt-1 text-sm text-cocoa-500">
        Your thoughts are saved in your account. A downloaded copy is an extra
        safety net.
      </p>

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={exportBackup}
          className="rounded-full bg-sage-600 px-5 py-2 font-bold text-white"
        >
          Download backup
        </button>
        <button
          onClick={() => fileInput.current?.click()}
          className="rounded-full bg-lavender-100 px-5 py-2 font-bold"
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

      {message && <p className="mt-3 text-sm">{message}</p>}
    </div>
  );
}