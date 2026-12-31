import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  hasAuthCookie,
  isAdmin,
  isAppPath,
  isPublicViewPath,
  publicViewPath,
} from "@/features/auth/utils";

export async function updateSession(request: NextRequest) {
  const path = decodePath(request.nextUrl.pathname).replace(/\/$/, "").toLowerCase();
  const adminPage = isAppPath(path) && !isPublicViewPath(path);
  let canManage = false;
  let response = NextResponse.next({ request });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey && hasAuthCookie(request.cookies.getAll())) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(10000) }),
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });
    try {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (adminPage && user && !error) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role, status")
          .eq("id", user.id)
          .maybeSingle();
        canManage = !profileError && isAdmin(profile);
      }
    } catch {
      // Home and Statistics remain available during an Auth outage.
    }
    // Forward refreshed request cookies to Server Components.
    const refreshed = NextResponse.next({ request });
    response.cookies.getAll().forEach((cookie) => refreshed.cookies.set(cookie));
    response = refreshed;
  }

  if (adminPage && !canManage) {
    const viewerUrl = publicViewPath(request.nextUrl.pathname + request.nextUrl.search);
    const redirect = NextResponse.redirect(new URL(viewerUrl, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    response = redirect;
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function decodePath(path: string) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
