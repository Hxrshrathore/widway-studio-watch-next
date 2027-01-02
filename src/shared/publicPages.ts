export type PublicPageId =
  | 'registry'
  | 'pricing'
  | 'mcp'
  | 'changelog'
  | 'security'
  | 'privacy'
  | 'terms'
  | 'refund'
  | 'shipping'
  | 'contact'
  | 'license'
  | 'faq';

export type PublicRoute = 'landing' | 'docs' | PublicPageId;

export interface PublicPageMeta {
  id: PublicPageId;
  label: string;
  title: string;
  group: 'package' | 'legal';
}

export const PUBLIC_PAGES: readonly PublicPageMeta[] = [
  { id: 'registry', label: 'Registry', title: 'Package & Registry', group: 'package' },
  { id: 'pricing', label: 'Pricing', title: 'Pricing & Tiers', group: 'package' },
  { id: 'mcp', label: 'MCP', title: 'MCP Server for AI Agents', group: 'package' },
  { id: 'changelog', label: 'Changelog', title: 'Changelog & Releases', group: 'package' },
  { id: 'faq', label: 'FAQ', title: 'FAQ & Support', group: 'package' },
  { id: 'security', label: 'Security', title: 'Security Policy', group: 'legal' },
  { id: 'privacy', label: 'Privacy', title: 'Privacy Policy', group: 'legal' },
  { id: 'terms', label: 'Terms', title: 'Terms of Service', group: 'legal' },
  { id: 'refund', label: 'Refund Policy', title: 'Cancellation & Refund Policy', group: 'legal' },
  { id: 'shipping', label: 'Shipping & Delivery', title: 'Shipping & Delivery Policy', group: 'legal' },
  { id: 'contact', label: 'Contact', title: 'Contact Us', group: 'legal' },
  { id: 'license', label: 'License', title: 'MIT License', group: 'legal' },
] as const;

const PUBLIC_PAGE_ID_SET = new Set<string>(PUBLIC_PAGES.map((p) => p.id));

export function isPublicPageId(value: string | null | undefined): value is PublicPageId {
  return typeof value === 'string' && PUBLIC_PAGE_ID_SET.has(value);
}

export function getPublicPageMeta(id: PublicPageId): PublicPageMeta {
  return PUBLIC_PAGES.find((p) => p.id === id) || PUBLIC_PAGES[0];
}

const STANDALONE_CLEAN_PAGES = new Set<PublicPageId>([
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

export function parsePublicRouteFromSearch(search: string): PublicRoute | null {
  const params = new URLSearchParams(search);
  const page = params.get('page');
  if (isPublicPageId(page)) return page;
  const view = params.get('view');
  if (view === 'docs') return 'docs';
  return null;
}

export function parsePublicRouteFromLocation(pathname: string, search: string): PublicRoute | null {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (cleanPath === '/docs') return 'docs';
  const slug = cleanPath.startsWith('/') ? cleanPath.slice(1) : cleanPath;
  if (isPublicPageId(slug) && STANDALONE_CLEAN_PAGES.has(slug)) return slug;
  return parsePublicRouteFromSearch(search);
}

export function getPublicRouteUrl(route: PublicRoute): string {
  if (route === 'landing') return '/';
  if (route === 'docs') return '/docs';
  if (route === 'registry' || route === 'mcp') return `/?page=${route}`;
  return `/${route}`;
}
