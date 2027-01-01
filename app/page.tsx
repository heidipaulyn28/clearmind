import AuthGate from "@/components/AuthGate";
import HomeHeader from "@/components/HomeHeader";
import HomeWrite from "@/components/HomeWrite";
import Bookshelf from "@/components/Bookshelf";

export default function Home() {
  return (
    <AuthGate>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-6">
        <HomeHeader />
        <div className="relative z-10 -mt-12 px-4">
          <HomeWrite />
        </div>
        <div className="px-4">
          <Bookshelf />
        </div>
      </main>
    </AuthGate>
  );
}