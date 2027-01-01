import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import BulkAdd from "@/components/BulkAdd";
import BrainDump from "@/components/BrainDump";

export default function InboxPage() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <Link href="/" className="text-sm font-bold underline">&larr; Back home</Link>
        <h1 className="text-3xl font-bold">My inbox</h1>
        <BulkAdd />
        <BrainDump />
      </main>
    </AuthGate>
  );
}