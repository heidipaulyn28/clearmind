import Link from "next/link";

const DOORS = [
  { href: "/reflections", emoji: "🌸", title: "Reflections", note: "Monthly and yearly look-backs" },
  { href: "/voice", emoji: "🎤", title: "Voice note", note: "Talk, and I'll type it for you" },
];

export default function MoreDoors() {
  return (
    <section className="rounded-3xl border-2 border-lavender-300 bg-lavender-100 p-5 shadow-sm">
      <h2 className="mb-3 text-lg font-extrabold text-cocoa-700">More little rooms 🏡</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {DOORS.map((d) => (
          <Link
            key={d.href}
            href={d.href}
            className="flex items-center gap-3 rounded-2xl bg-cream-50 p-4 shadow-sm"
          >
            <span className="text-3xl" aria-hidden="true">{d.emoji}</span>
            <span className="flex flex-col">
              <span className="font-extrabold text-cocoa-700">{d.title}</span>
              <span className="text-sm text-cocoa-500">{d.note}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
