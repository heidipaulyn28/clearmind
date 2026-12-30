import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import Greeting from "@/components/Greeting";
import RescueMode from "@/components/RescueMode";
import TopThree from "@/components/TopThree";
import ComingUp from "@/components/ComingUp";
import Reminders from "@/components/Reminders";
import BulkAdd from "@/components/BulkAdd";
import BrainDump from "@/components/BrainDump";
import Garden from "@/components/Garden";
import BackupButtons from "@/components/BackupButtons";

export default function Home() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <Greeting />
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/write"
            className="rounded-3xl bg-butter-100 p-5 text-center text-lg font-bold shadow-sm"
          >
            Quick write ✍️
          </Link>
          <Link
            href="/todo"
            className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm"
          >
            Quick to-do ✅
          </Link>
        </div>
        <RescueMode />
        <TopThree />
        <Link
          href="/notes"
          className="rounded-3xl bg-butter-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my notepad 📝
        </Link>
        <Link
          href="/habits"
          className="rounded-3xl bg-sage-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my habits 🌿
        </Link>
        <Link
          href="/focus"
          className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my Focus Room ⏱️
        </Link>
        <ComingUp />
        <Link
          href="/calendar"
          className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my calendar 🗓️
        </Link>
        <Reminders />
        <BulkAdd />
        <BrainDump />
        <Garden />
        <Link
          href="/goals"
          className="rounded-3xl bg-butter-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my goals & bucket list 🌟
        </Link>
        <Link
          href="/dreamboard"
          className="rounded-3xl bg-lavender-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my dream board 🖼️
        </Link>
        <Link
          href="/journal"
          className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm"
        >
          Open my private journal 📔
        </Link>
        <BackupButtons />
      </main>
    </AuthGate>
  );
}