export function isMock(): boolean {
  return process.env.BILLCHECK_MOCK === "1";
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export function useSupabase(): boolean {
  return !isMock() && !!process.env.NEXT_PUBLIC_SUPABASE_URL;
}
