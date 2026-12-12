import { NextResponse, type NextRequest } from "next/server";
import { preferredLocale } from "@/lib/locale";

export function proxy(request: NextRequest) {
  const saved = request.cookies.get("santa-language")?.value;
  const locale = saved === "en-US" || saved === "es" ? saved : preferredLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = "/" + locale;
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: "/" };
