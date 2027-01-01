import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import TopThree from "@/components/TopThree";
import ComingUp from "@/components/ComingUp";
import Reminders from "@/components/Reminders";

export default function TodayPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <h1 className="text-3xl font-bold text-cocoa-700">Today</h1>
        <TopThree />
        <ComingUp />
        <Reminders />
        <div className="grid grid-cols-2 gap-3">
          <Link href="/todo" className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm">
            All my to-dos
          </Link>
          <Link href="/calendar" className="rounded-3xl bg-lavender-100 p-5 text-center text-lg font-bold shadow-sm">
            My calendar
          </Link>
        </div>
      </main>
    </AuthGate>
  );
}