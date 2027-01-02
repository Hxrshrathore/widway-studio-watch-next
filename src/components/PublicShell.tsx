import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Download, Menu, PlugZap, X } from 'lucide-react';
import {
  getPublicRouteUrl,
  type PublicRoute,
} from '../shared/publicPages';
import { useTheme } from '../lib/theme';
import { EASE_APPLE, SPRING_SNAPPY } from '../lib/motion';
import { AnimatedThemeToggler } from './ui/animated-theme-toggler';
import { BrandLogo } from './BrandLogo';

interface PublicShellProps {
  activeRoute: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onSignIn: () => void;
  onGetStarted: () => void;
  onExploreDemo: () => void;
  children: React.ReactNode;
}

const HEADER_LINKS: Array<{ route: PublicRoute; label: string }> = [
  { route: 'mcp', label: 'MCP' },
  { route: 'pricing', label: 'Pricing' },
  { route: 'registry', label: 'Registry' },
  { route: 'docs', label: 'Docs' },
  { route: 'faq', label: 'FAQ' },
];

export const PublicShell: React.FC<PublicShellProps> = ({
  activeRoute,
  onNavigate,
  onSignIn,
  onGetStarted,
  onExploreDemo,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mcpBannerDismissed, setMcpBannerDismissed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const updateScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  }, [activeRoute]);

  const isLanding = activeRoute === 'landing';
  const showTransparent = !scrolled && !mobileMenuOpen;

  const linkClick = (e: React.MouseEvent, route: PublicRoute) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F5F7] text-[#1D1D1F] transition-colors duration-200 dark:bg-[#0F1013] dark:text-[#F2F3F5]">
      {/* Thin Top MCP Announcement Banner on Homepage */}
      <AnimatePresence initial={false}>
        {isLanding && !mcpBannerDismissed && (
          <motion.div
            key="mcp-banner"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_APPLE }}
            className="relative z-40 overflow-hidden"
          >
            <div
              role="region"
              aria-label="MCP Server announcement"
              className="relative flex min-h-9 items-center justify-center gap-2 border-b border-black/[0.06] bg-[#EEF4FF] px-9 py-1.5 text-center text-[12px] text-[#1D1D1F] transition-colors dark:border-white/[0.08] dark:bg-[#16181D] dark:text-[#E5E7EB]"
            >
              <PlugZap className="h-3.5 w-3.5 shrink-0 text-[#0071E3] dark:text-[#7AA2FF]" />
              <span className="truncate text-[11.5px] sm:whitespace-normal sm:text-[12px]">
                <strong className="font-semibold">MCP is live on Pro</strong>
                <span className="hidden text-[#4A4F5A] dark:text-[#A1A6B0] sm:inline">
                  {' '}
                  — connect Claude Code, Cursor &amp; VS Code to inspect and fix dependency bugs.
                </span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('mcp')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#0071E3] transition-colors hover:underline dark:text-[#7AA2FF]"
              >
                Explore MCP
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setMcpBannerDismissed(true)}
                aria-label="Dismiss MCP banner"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#6E6E73] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:text-[#8E95A2] dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky Header: compositor-only frosted surface transition */}
      <header
        data-scrolled={scrolled ? 'true' : 'false'}
        data-surface={showTransparent ? 'transparent' : 'frosted'}
        className="glass-header-surface sticky top-0 z-30 border-b"
      >
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
          <a
            href={getPublicRouteUrl('landing')}
            onClick={(e) => linkClick(e, 'landing')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-display text-[17px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white"
          >
            <BrandLogo size={22} title="next-depwatcher logo" />
            next-depwatcher
          </a>

          <nav
            aria-label="Public site navigation"
            className="hidden items-center gap-6 text-[13px] font-medium md:flex"
          >
            {HEADER_LINKS.map((item) => {
              const isActive = activeRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={getPublicRouteUrl(item.route)}
                  onClick={(e) => linkClick(e, item.route)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative whitespace-nowrap py-1 transition-colors ${
                    isActive
                      ? 'text-[#1D1D1F] dark:text-white'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="public-nav-indicator"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[15px] h-[2px] rounded-full bg-[#1D1D1F] dark:bg-white"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <AnimatedThemeToggler
              theme={theme}
              onThemeChange={setTheme}
              duration={450}
              variant="circle"
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                showTransparent
                  ? 'border-black/[0.1] bg-white/55 text-[#1D1D1F] backdrop-blur-md hover:bg-white/80 dark:border-white/[0.18] dark:bg-white/10 dark:text-[#F2F3F5] dark:hover:bg-white/18'
                  : 'border-black/[0.08] bg-white/85 text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]'
              }`}
            />
            <button
              type="button"
              onClick={onSignIn}
              className="hidden whitespace-nowrap text-[13px] font-medium text-[#1D1D1F] transition-colors hover:text-[#0071E3] dark:text-[#E5E7EB] dark:hover:text-[#7AA2FF] sm:inline-block"
            >
              Sign In
            </button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onGetStarted}
              className="whitespace-nowrap rounded-full bg-[#0071E3] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#0077ED] sm:px-4"
            >
              Get Started
            </motion.button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle public navigation"
              aria-expanded={mobileMenuOpen}
              className="rounded-lg p-1.5 text-[#1D1D1F] hover:bg-black/[0.05] dark:text-white dark:hover:bg-white/[0.08] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.nav
              key="mobile-public-nav"
              aria-label="Mobile public navigation"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_APPLE }}
              className="overflow-hidden border-t border-black/[0.06] bg-white/95 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#16181D]/95 md:hidden"
            >
              <div className="flex flex-wrap items-center gap-1.5 px-3 py-3 sm:px-4">
                {HEADER_LINKS.map((item) => {
                  const isActive = activeRoute === item.route;
                  return (
                    <a
                      key={item.route}
                      href={getPublicRouteUrl(item.route)}
                      onClick={(e) => linkClick(e, item.route)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#1D1D1F] text-white dark:bg-white dark:text-[#121318]'
                          : 'text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#9CA3AF] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignIn();
                  }}
                  className="ml-auto whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-medium text-[#0071E3] sm:hidden"
                >
                  Sign In
                </button>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">{children}</main>

      {/* Complete Public npm Package Footer */}
      <footer className="border-t border-black/[0.06] bg-white px-4 pt-10 pb-[calc(5.5rem+env(safe-area-inset-bottom))] transition-colors dark:border-white/[0.08] dark:bg-[#121318] sm:px-6 sm:py-12">
        <div className="mx-auto max-w-[1120px]">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <a
                href={getPublicRouteUrl('landing')}
                onClick={(e) => linkClick(e, 'landing')}
                className="inline-flex items-center gap-2 font-display text-[18px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white"
              >
                <BrandLogo size={24} title="next-depwatcher logo" />
                next-depwatcher
              </a>
              <p className="max-w-xs text-xs leading-relaxed text-[#6E6E73] dark:text-[#9CA3AF]">
                Zero-script npm &amp; Next.js dependency observatory (
                <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">
                  next-depwatcher
                </span>
                ) built by{' '}
                <a
                  href="https://github.com/Hxrshrathore"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#1D1D1F] underline decoration-black/20 underline-offset-2 transition-colors hover:text-[#0071E3] dark:text-[#E5E7EB] dark:decoration-white/25 dark:hover:text-[#7AA2FF]"
                >
                  Hxrshrathore
                </a>
                 — maintained by Hxrshrathore.
              </p>
              <a
                href="/registry/next-depwatcher/-/latest.tgz"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#FBFBFD] px-3.5 py-1.5 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]"
              >
                <Download className="h-3 w-3 text-[#0071E3] dark:text-[#7AA2FF]" />
                Download latest (.tgz)
              </a>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#767C87]">
                Package
              </p>
              <ul className="mt-3 space-y-2 text-xs text-[#6E6E73] dark:text-[#9CA3AF]">
                <li>
                  <a
                    href={getPublicRouteUrl('landing')}
                    onClick={(e) => linkClick(e, 'landing')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Overview
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('registry')}
                    onClick={(e) => linkClick(e, 'registry')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Package &amp; Registry
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('mcp')}
                    onClick={(e) => linkClick(e, 'mcp')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    MCP Server (Pro)
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('pricing')}
                    onClick={(e) => linkClick(e, 'pricing')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Pricing &amp; Plans
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('docs')}
                    onClick={(e) => linkClick(e, 'docs')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Documentation
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('changelog')}
                    onClick={(e) => linkClick(e, 'changelog')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Changelog
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('faq')}
                    onClick={(e) => linkClick(e, 'faq')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    FAQ &amp; Support
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#767C87]">
                Trust &amp; Legal
              </p>
              <ul className="mt-3 space-y-2 text-xs text-[#6E6E73] dark:text-[#9CA3AF]">
                <li>
                  <a
                    href={getPublicRouteUrl('security')}
                    onClick={(e) => linkClick(e, 'security')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Security Policy
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('privacy')}
                    onClick={(e) => linkClick(e, 'privacy')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('terms')}
                    onClick={(e) => linkClick(e, 'terms')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('refund')}
                    onClick={(e) => linkClick(e, 'refund')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Cancellation &amp; Refunds
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('shipping')}
                    onClick={(e) => linkClick(e, 'shipping')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Shipping &amp; Delivery
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('contact')}
                    onClick={(e) => linkClick(e, 'contact')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Contact Us
                  </a>
                </li>
                <li>
                  <a
                    href={getPublicRouteUrl('license')}
                    onClick={(e) => linkClick(e, 'license')}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    MIT License
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#767C87]">
                Workspace
              </p>
              <ul className="mt-3 space-y-2 text-xs text-[#6E6E73] dark:text-[#9CA3AF]">
                <li>
                  <button
                    type="button"
                    onClick={onExploreDemo}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Explore Live Studio
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Sign In
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Create Account
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-black/[0.06] pt-6 text-[11px] text-[#86868B] dark:border-white/[0.08] dark:text-[#767C87] sm:flex-row">
            <span>
              © 2026{' '}
              <a
                href="https://github.com/Hxrshrathore"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A6B0] dark:hover:text-white"
              >
                Hxrshrathore
              </a>{' '}
              · Maintained by Hxrshrathore
            </span>
            <span className="font-mono">
              <a
                href="https://next-depwatcher.website/"
                className="transition-colors hover:text-[#1D1D1F] dark:hover:text-white"
              >
                next-depwatcher.website
              </a>{' '}
              · MIT
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
