import { NextResponse, type NextRequest } from 'next/server';

const CLEAN_PUBLIC_PAGES = new Set([
  'pricing',
  'changelog',
  'security',
  'privacy',
  'terms',
  'refund',
  'shipping',
  'contact',
  'license',
  'faq',
]);

/**
 * Permanently redirects legacy query-param public URLs (e.g. `/?page=pricing`
 * or `/?view=docs`) to clean App Router paths (`/pricing`, `/docs`) while
 * stripping the consumed query param and leaving `/registry` and `/mcp`
 * protocol Route Handlers untouched.
 */
export function proxy(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const page = searchParams.get('page');
  const view = searchParams.get('view');

  if (page && CLEAN_PUBLIC_PAGES.has(page)) {
    const target = request.nextUrl.clone();
    target.pathname = `/${page}`;
    target.searchParams.delete('page');
    return NextResponse.redirect(target, 308);
  }

  if (view === 'docs') {
    const target = request.nextUrl.clone();
    target.pathname = '/docs';
    target.searchParams.delete('view');
    return NextResponse.redirect(target, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/'],
};
