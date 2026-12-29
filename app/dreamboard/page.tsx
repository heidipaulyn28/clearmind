import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import DreamBoard from "@/components/DreamBoard";

export default function DreamBoardPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <div className="flex flex-wrap gap-4 text-sm font-bold">
          <Link href="/" className="underline">
            &larr; Back home
          </Link>
          <Link href="/goals" className="underline">
            My goals &rarr;
          </Link>
        </div>
        <DreamBoard />
      </main>
    </AuthGate>
  );
}
