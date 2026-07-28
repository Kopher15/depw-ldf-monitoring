const SESSION_TOKEN_RE =
  /(?:^|,\s*)(?:__Secure-)?authjs\.session-token(?:\.\d+)?=/i;

export const isSessionTokenSetCookie = (header: string): boolean =>
  SESSION_TOKEN_RE.test(header) || /session-token/i.test(header);

export const stripSessionCookiePersistence = (setCookie: string): string => {
  if (!isSessionTokenSetCookie(setCookie)) return setCookie;
  if (/;\s*Max-Age=0(?:;|$)/i.test(setCookie)) return setCookie;
  return setCookie
    .replace(/;\s*Max-Age=\d+/gi, "")
    .replace(/;\s*Expires=[^;]*/gi, "");
};

export const withSessionCookies = (response: Response): Response => {
  const raw = response.headers.getSetCookie?.() ?? [];
  if (raw.length === 0) {
    const single = response.headers.get("set-cookie");
    if (!single) return response;
    const next = new Response(response.body, response);
    next.headers.delete("set-cookie");
    next.headers.append(
      "set-cookie",
      stripSessionCookiePersistence(single),
    );
    return next;
  }
  const next = new Response(response.body, response);
  next.headers.delete("set-cookie");
  for (const cookie of raw) {
    next.headers.append("set-cookie", stripSessionCookiePersistence(cookie));
  }
  return next;
};
