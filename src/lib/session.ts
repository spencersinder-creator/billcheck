import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { sign, unsign } from "./crypto";
import { useSupabase } from "./env";
import { LocalSystemStore, LocalUserStore } from "./store/local";
import { SupabaseSystemStore, SupabaseUserStore } from "./store/supabase";
import type { SystemStore, UserStore } from "./store/types";

export const MOCK_COOKIE = "bc_uid";

export async function supabaseServer() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Called from a Server Component; the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Returns the store for the current visitor. People start anonymously (no
 * sign-up form standing between a stressed person and their answer); the
 * proxy creates the anonymous session on first visit.
 */
export async function getUserStore(opts: { create?: boolean } = {}): Promise<UserStore | null> {
  if (useSupabase()) {
    const sb = await supabaseServer();
    let { data } = await sb.auth.getUser();
    if (!data.user && opts.create) {
      const res = await sb.auth.signInAnonymously();
      data = { user: res.data.user } as typeof data;
    }
    return data.user ? new SupabaseUserStore(data.user.id, sb) : null;
  }
  const jar = await cookies();
  let uid = unsign(jar.get(MOCK_COOKIE)?.value);
  if (!uid && opts.create) {
    uid = randomUUID();
    jar.set(MOCK_COOKIE, sign(uid), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return uid ? new LocalUserStore(uid) : null;
}

export function getSystemStore(): SystemStore {
  return useSupabase() ? new SupabaseSystemStore() : new LocalSystemStore();
}
