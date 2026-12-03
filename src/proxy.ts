import { type NextRequest, NextResponse } from "next/server";

import { getSessionCookie } from "better-auth/cookies";

/**
 * İyimser oturum kontrolü: oturum çerezi yoksa korumalı sayfalardan giriş ekranına yönlendirir.
 * Asıl yetki denetimi her sayfa, server action ve route handler içinde `requireTenantContext` ile yapılır;
 * çerez var ama oturum geçersizse oradaki kontrol yakalar.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/auth/v2/login", request.url);
  const target = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (target !== "/dashboard" && target !== "/dashboard/default") {
    loginUrl.searchParams.set("next", target);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding/:path*", "/admin/:path*"],
};
