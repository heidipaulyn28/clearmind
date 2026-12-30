import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import QuickWrite from "@/components/QuickWrite";

export default function WritePage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-5 sm:p-8">
        <Link href="/" className="text-sm font-bold underline">
          &larr; Back home
        </Link>
        <QuickWrite />
      </main>
    </AuthGate>
  );
}
