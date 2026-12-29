import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import CalendarView from "@/components/CalendarView";

export default function CalendarPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <Link href="/" className="text-sm font-bold underline">
          &larr; Back home
        </Link>
        <CalendarView />
      </main>
    </AuthGate>
  );
}
