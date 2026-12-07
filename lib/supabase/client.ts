import { createBrowserClient } from "@supabase/ssr";

// This builds the "phone line" our screens use to talk to the database.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}