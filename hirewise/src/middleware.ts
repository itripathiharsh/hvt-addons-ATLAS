import { NextResponse, type NextRequest } from 'next/server';
import { REF_COOKIE_MAX_AGE, refCookieName } from './lib/refcookie';

/**
 * 1. Subdomains: <slug>.<HIREWISE_ROOT_DOMAIN>/… is served from /c/<slug>/….
 * 2. Referral links: /c/<org>/r/<code> sets a first-touch cookie (never overwritten).
 */
export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const root = process.env.HIREWISE_ROOT_DOMAIN;
  const host = (req.headers.get('host') || '').split(':')[0]!;
  let res: NextResponse | null = null;
  let path = url.pathname;

  if (root && host.endsWith('.' + root)) {
    const sub = host.slice(0, -(root.length + 1));
    if (sub && sub !== 'www' && sub !== 'app' && !path.startsWith('/_next') && !path.startsWith('/api')) {
      path = `/c/${sub}${path === '/' ? '' : path}`;
      url.pathname = path;
      res = NextResponse.rewrite(url);
    }
  }

  const m = /^\/c\/([^/]+)\/r\/([^/]+)/.exec(path);
  if (m) {
    const [, org, code] = m;
    res ??= NextResponse.next();
    const name = refCookieName(org!);
    if (!req.cookies.get(name)) {
      res.cookies.set(name, code!.toLowerCase(), {
        maxAge: REF_COOKIE_MAX_AGE,
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      });
    }
  }
  return res ?? NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|brand/|favicon.ico).*)'],
};
