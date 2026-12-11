import { NextResponse } from "next/server";
import { UserError } from "./service";
import { log } from "./log";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(err: unknown, event: string) {
  if (err instanceof UserError) return NextResponse.json({ error: err.message }, { status: err.status });
  log.error(event, err);
  return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}

export function noSession() {
  return NextResponse.json({ error: "Your session has expired. Please start again." }, { status: 401 });
}

export function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}
