import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import BackupButtons from "@/components/BackupButtons";
import SignOutButton from "@/components/SignOutButton";

const rooms = [
  { href: "/inbox", title: "My inbox and organizer", note: "Organize thoughts, bulk add", color: "bg-butter-100" },
  { href: "/journal", title: "Journal", note: "Private, just for you", color: "bg-blush-100" },
  { href: "/reflections", title: "Reflections", note: "Monthly and yearly look-backs", color: "bg-lavender-100" },
  { href: "/goals", title: "Goals and bucket list", note: "Big dreams, small steps", color: "bg-sage-100" },
  { href: "/dreamboard", title: "Dream board", note: "Pictures of your dreams", color: "bg-lavender-100" },
  { href: "/calendar", title: "Calendar", note: "Day, week and month", color: "bg-pond-100" },
  { href: "/notes", title: "Notepad", note: "Notes and photos", color: "bg-butter-100" },
  { href: "/voice", title: "Voice note", note: "Talk and it types for you", color: "bg-pond-100" },
  { href: "/assistant", title: "Ask my assistant", note: "Find things, plan my week", color: "bg-lavender-100" },
];

export default function MorePage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-5 sm:p-8">
        <h1 className="mb-2 text-3xl font-bold text-cocoa-700">More little rooms</h1>
        {rooms.map((r) => (
          <Link key={r.href} href={r.href} className={`rounded-3xl ${r.color} p-4 shadow-sm`}>
            <div className="text-lg font-bold">{r.title}</div>
            <div className="text-sm">{r.note}</div>
          </Link>
        ))}
        <div className="rounded-3xl bg-cream-100 p-4 opacity-70">
          <div className="text-lg font-bold">Import notes</div>
          <div className="text-sm">Coming soon</div>
        </div>
        <div className="mt-4">
          <SignOutButton />
          <div className="mt-4"><BackupButtons /></div>
        </div>
      </main>
    </AuthGate>
  );
}