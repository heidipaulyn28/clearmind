"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // When the page opens, check whether someone is already logged in.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setChecking(false);
    });

    // Listen for logging in or out, and update the screen.
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setBusy(true);

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setMessage(error.message);
      } else if (!data.session) {
        setMessage(
          "Almost there! Check your email for a confirmation link, then come back and sign in. 💌"
        );
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) setMessage(error.message);
    }

    setBusy(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (checking) {
    return <p className="p-8 text-center text-cocoa-500">Opening the cottage... 🌱</p>;
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-md p-5 sm:p-8">
        <div className="rounded-3xl bg-butter-100 p-6 shadow-sm">
          <div className="text-center text-5xl">🐰</div>
          <h1 className="mt-2 text-center text-2xl font-bold">ClearMind ♡</h1>
          <p className="mt-1 text-center text-sm text-cocoa-500">
            {mode === "signin"
              ? "Welcome back. Sign in to open your thoughts."
              : "Make your own private little corner."}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3">
            <label className="text-sm font-bold">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-2xl border-2 border-butter-300 bg-cream-50 p-3 font-normal focus:outline-none focus:border-sage-600"
              />
            </label>
            <label className="text-sm font-bold">
              Password (at least 8 characters)
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-2xl border-2 border-butter-300 bg-cream-50 p-3 font-normal focus:outline-none focus:border-sage-600"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-sage-600 px-6 py-3 font-bold text-white disabled:opacity-40"
            >
              {busy ? "One moment..." : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          {message && <p className="mt-3 text-sm">{message}</p>}

          <button
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setMessage("");
            }}
            className="mt-4 w-full text-center text-sm underline"
          >
            {mode === "signin"
              ? "New here? Create an account"
              : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-5 pt-4 text-sm text-cocoa-500 sm:px-8">
        <span className="truncate">Signed in as {user.email}</span>
        <button
          onClick={signOut}
          className="shrink-0 rounded-full bg-lavender-100 px-4 py-1 font-bold text-cocoa-700"
        >
          Sign out
        </button>
      </div>
      {children}
    </>
  );
}