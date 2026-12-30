import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import QuickTodo from "@/components/QuickTodo";

export default function TodoPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-5 sm:p-8">
        <Link href="/" className="text-sm font-bold underline">
          &larr; Back home
        </Link>
        <QuickTodo />
      </main>
    </AuthGate>
  );
}
