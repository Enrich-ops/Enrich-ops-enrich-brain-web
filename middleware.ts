export { auth as middleware } from '@/lib/auth';

export const config = {
  // Everything except /signin, /api/auth, static files, and the public sign-in flow.
  matcher: ['/((?!signin|api/auth|_next/static|_next/image|favicon.ico).*)'],
};
