"use client";

import { useEffect, useState } from "react";

export default function HomeHeader() {
  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(
      new Date()
        .toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
        .toUpperCase()
    );
  }, []);

  return (
    <div
      className="relative h-56 w-full overflow-hidden sm:rounded-b-3xl"
      style={{ backgroundImage: "url(/garden.webp)", backgroundSize: "cover", backgroundPosition: "center" }}
    >
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, rgba(60,45,30,0.55) 0%, rgba(60,45,30,0) 70%)" }}
      />
      <div className="relative p-5 text-white drop-shadow-md">
        <div className="text-xs font-bold tracking-widest">{date || "\u00a0"}</div>
        <h1 className="text-3xl font-bold">Hello, Heidi!</h1>
      </div>
    </div>
  );
}