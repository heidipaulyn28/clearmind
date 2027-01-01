"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

type TabKey = "home" | "today" | "calm" | "more";

function tabFor(path: string): TabKey {
  if (path === "/" || ["/write", "/notes", "/voice"].some((p) => path.startsWith(p))) return "home";
  if (["/today", "/todo", "/calendar"].some((p) => path.startsWith(p))) return "today";
  if (["/calm", "/focus", "/habits"].some((p) => path.startsWith(p))) return "calm";
  return "more";
}

const svgProps = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const tabs: { key: TabKey; href: string; label: string; icon: ReactNode }[] = [
  { key: "home", href: "/", label: "Home", icon: (<svg {...svgProps}><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></svg>) },
  { key: "today", href: "/today", label: "Today", icon: (<svg {...svgProps}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></svg>) },
  { key: "calm", href: "/calm", label: "Calm", icon: (<svg {...svgProps}><path d="M12 21C5 16 3 11 6 7.5c2-2.3 5-1.5 6 .8 1-2.3 4-3.1 6-.8 3 3.5 1 8.5-6 13.5z" /></svg>) },
  { key: "more", href: "/more", label: "More", icon: (<svg {...svgProps}><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" /></svg>) },
];

export default function BottomNav() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!signedIn) return null;
  const active = tabFor(pathname || "/");

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-cream-100 bg-white/95 backdrop-blur"
    >
      <div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`flex min-w-[72px] flex-col items-center gap-0.5 rounded-2xl px-4 py-1.5 text-xs font-bold ${
              active === t.key ? "bg-sage-100 text-sage-600" : "text-cocoa-500"
            }`}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}