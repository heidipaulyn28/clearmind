"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton() {
  const [supabase] = useState(() => createClient());
  const [email, setEmail] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, [supabase]);

  return (
    <section className="rounded-3xl bg-lavender-100 p-4 shadow-sm">
      <h2 className="text-lg font-bold">Settings</h2>
      <p className="mt-1 text-sm text-cocoa-500">{email ? `Signed in as ${email}` : "Signed in"}</p>
      <button
        type="button"
        onClick={() => void supabase.auth.signOut()}
        className="mt-3 rounded-full bg-white px-5 py-2 font-bold text-cocoa-700"
      >
        Sign out
      </button>
    </section>
  );
}