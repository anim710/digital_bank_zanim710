import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import type { Role } from "@/generated/prisma/enums";
import { authConfig } from "./auth.config";
import { homeFor } from "./lib/roles";

const { auth } = NextAuth(authConfig);

// Which roles may open each page area. Route guards are UX only: every API handler re-checks on the server.
const AREA_ROLES: Record<string, Role[]> = {
  admin: ["ADMIN"],
  staff: ["STAFF", "ADMIN"],
  customer: ["CUSTOMER"],
};

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;

  if (pathname === "/login") {
    return user?.role ? NextResponse.redirect(new URL(homeFor(user.role), req.url)) : NextResponse.next();
  }
  if (!user?.role) {
    const login = new URL("/login", req.url);
    login.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(login);
  }
  const allowed = AREA_ROLES[pathname.split("/")[1]];
  if (allowed && !allowed.includes(user.role)) {
    return NextResponse.redirect(new URL(homeFor(user.role), req.url));
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/login", "/admin/:path*", "/staff/:path*", "/customer/:path*", "/notifications", "/profile"],
};
