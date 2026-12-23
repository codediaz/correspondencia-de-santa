import { NextResponse, type NextRequest } from "next/server";
import { preferredLocale } from "@/lib/locale";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/es" || pathname === "/en-US") return NextResponse.next();
  // "/ES", "/en" o "/en-us": idioma válido mal escrito.
  const escrito = pathname === "/" ? null : pathname.toLowerCase() === "/es" ? "es" : "en-US";
  const saved = request.cookies.get("santa-language")?.value;
  const locale = escrito ?? (saved === "en-US" || saved === "es" ? saved : preferredLocale(request.headers.get("accept-language")));
  const url = request.nextUrl.clone();
  url.pathname = "/" + locale;
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/", "/((?!es$|en-US$)(?:[eE][sS]|[eE][nN]|[eE][nN]-[uU][sS]))"] };
