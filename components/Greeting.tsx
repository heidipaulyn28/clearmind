"use client";

import { useEffect, useState } from "react";

export default function Greeting() {
  const [greeting, setGreeting] = useState("Hello");
  const [today, setToday] = useState("");

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    if (hour < 12) setGreeting("Good morning");
    else if (hour < 18) setGreeting("Good afternoon");
    else setGreeting("Good evening");

    setToday(
      now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    );
  }, []);

  return (
    <header className="text-center">
      <div className="text-5xl">🐰</div>
      <h1 className="mt-2 text-3xl font-bold">{greeting} ♡</h1>
      <p className="mt-1 text-cocoa-500">{today}</p>
      <p className="mt-3 text-sm text-cocoa-500">
        There&apos;s no rush. One small step at a time.
      </p>
    </header>
  );
}