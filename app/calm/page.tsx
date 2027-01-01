import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import RescueMode from "@/components/RescueMode";
import Habits from "@/components/Habits";

export default function CalmPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <h1 className="text-3xl font-bold text-cocoa-700">Calm corner</h1>
        <RescueMode />
        <Link href="/focus" className="rounded-3xl bg-pond-100 p-5 text-center text-lg font-bold shadow-sm">
          Open my Focus Room
        </Link>
        <Habits />
      </main>
    </AuthGate>
  );
}