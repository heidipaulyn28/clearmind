"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecCtor = new () => Rec;

const LANGS = [
  { code: "en-US", label: "English" },
  { code: "fil-PH", label: "Filipino / Tagalog" },
];

export default function VoiceNote() {
  const [supabase] = useState(() => createClient());
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState("en-US");
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const recRef = useRef<Rec | null>(null);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: RecCtor;
      webkitSpeechRecognition?: RecCtor;
    };
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recRef.current?.stop();
    };
  }, []);

  function start() {
    const w = window as unknown as {
      SpeechRecognition?: RecCtor;
      webkitSpeechRecognition?: RecCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    setMsg("");
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let live = "";
      let finalPart = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalPart += r[0].transcript;
        else live += r[0].transcript;
      }
      if (finalPart) {
        setText((prev) => (prev ? prev.trimEnd() + " " : "") + finalPart.trim());
      }
      setInterim(live);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setMsg("The microphone is blocked. Allow it in your browser's site settings, then try again 🌱");
      } else if (e.error === "no-speech") {
        setMsg("I didn't hear anything. Tap the mic and try again 🌱");
      } else if (e.error === "network") {
        setMsg("Voice typing needs internet. Check your connection and try again 🌱");
      } else if (e.error !== "aborted") {
        setMsg("Voice typing had a little hiccup. You can try again or type instead 🌱");
      }
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setMsg("Voice typing couldn't start. Try tapping the mic again 🌱");
    }
  }

  function stop() {
    recRef.current?.stop();
  }

  async function save() {
    const clean = text.trim();
    if (!clean) return;
    setSaving(true);
    setMsg("");
    const { error } = await supabase.from("brain_dumps").insert({ text: clean, list: "inbox" });
    setSaving(false);
    if (error) {
      setMsg("Couldn't save yet. Your words are still here. Try again in a moment 🌱");
    } else {
      setText("");
      setMsg("Saved to your Inbox ✓ It's waiting there, nothing was sorted.");
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-extrabold text-cocoa-700">Voice note 🎤</h1>
        <p className="mt-1 text-sm text-cocoa-500">
          Tap the mic and talk. Your words turn into text you can fix before saving. Only the
          text is saved, not the sound.
        </p>
      </div>

      {supported === false && (
        <div className="rounded-3xl border-2 border-butter-300 bg-butter-100 p-5 text-cocoa-700">
          This browser can&apos;t turn voice into text. Try <b>Chrome or Edge</b>, or just type
          below. Typing works everywhere 🌼
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-3xl border-2 border-sage-300 bg-cream-50 p-4 shadow-sm">
        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={supported === false}
          className={`rounded-full px-6 py-3 text-lg font-extrabold text-cocoa-700 shadow-sm disabled:opacity-50 ${
            listening ? "bg-blush-300" : "bg-sage-300"
          }`}
        >
          {listening ? "⏹ Stop" : "🎤 Tap to talk"}
        </button>
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          disabled={listening}
          className="rounded-2xl border-2 border-sage-100 bg-white px-3 py-2 text-base"
          aria-label="Language"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        {listening && <span className="text-sm font-bold text-sage-600">Listening… 🐰</span>}
      </div>

      <div className="flex flex-col gap-2 rounded-3xl border-2 border-sage-300 bg-cream-50 p-5 shadow-sm">
        <label htmlFor="voice-text" className="font-extrabold text-cocoa-700">
          What I said
        </label>
        <textarea
          id="voice-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          className="w-full rounded-2xl border-2 border-sage-100 bg-white p-3 text-base"
          placeholder="Your words will appear here. You can also type or fix them 🌼"
        />
        {interim && <p className="text-sm italic text-cocoa-500">…{interim}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={save}
            disabled={!text.trim() || saving}
            className="rounded-full bg-butter-300 px-6 py-3 font-extrabold text-cocoa-700 shadow-sm disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save to my Inbox 💌"}
          </button>
          {text && (
            <button
              type="button"
              onClick={() => setText("")}
              className="rounded-full bg-cream-100 px-5 py-3 font-bold text-cocoa-500"
            >
              Clear the box
            </button>
          )}
        </div>
        {msg && (
          <p className="text-sm font-bold text-sage-600" aria-live="polite">
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}
