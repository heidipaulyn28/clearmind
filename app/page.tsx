import AuthGate from "@/components/AuthGate";
import Greeting from "@/components/Greeting";
import BrainDump from "@/components/BrainDump";
import BackupButtons from "@/components/BackupButtons";

export default function Home() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-8">
        <Greeting />
        <BrainDump />
        <BackupButtons />
      </main>
    </AuthGate>
  );
}