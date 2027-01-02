import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { getPublicRouteUrl, type PublicRoute } from '../../shared/publicPages';
import { useHoverAccordion } from '../../lib/useHoverAccordion';
import {
  accordionPanelVariants,
  EASE_APPLE,
  staggerContainer,
  staggerItem,
} from '../../lib/motion';

interface FaqPageProps {
  onNavigate?: (route: PublicRoute) => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'migration-v2',
    question: 'I was using @wideway-studio/next-watch — how do I migrate to v2?',
    answer:
      'In v2.0.0, @wideway-studio/next-watch is deprecated and replaced by unscoped next-depwatcher. Run `npm uninstall @wideway-studio/next-watch && npm install --save-dev next-depwatcher` (or install from /registry/next-depwatcher/-/latest.tgz), remove any @wideway-studio:registry line from .npmrc, and switch imports to `withNextDepWatcher` from `next-depwatcher`. Existing API keys (wdw_live_), WIDWAY_* env vars, and CLI aliases continue to work.',
  },
  {
    id: 'scripts',
    question: 'Does next-depwatcher execute install or postinstall scripts from my project?',
    answer:
      'No. Both the next-depwatcher CLI and the server-side scanner analyze manifests, lockfiles, next.config.*, and static import statements without running preinstall, install, postinstall, build, or arbitrary repository scripts.',
  },
  {
    id: 'package-managers',
    question: 'Which package managers and lockfiles are supported?',
    answer:
      'next-depwatcher supports npm (package-lock.json), pnpm (pnpm-lock.yaml), and yarn (yarn.lock) dependency manifests, plus direct package.json uploads and GitHub repository inspection.',
  },
  {
    id: 'registry-hosting',
    question: 'Do I have to publish to npmjs.com or can I self-host?',
    answer:
      'Both work out of the box. next-depwatcher serves a live npm-compatible registry endpoint directly from this server (/registry/) and downloadable .tgz tarball. If you prefer public distribution, the publish-ready package lives in packages/wid-way-next-watch for npm publish --access public or GitHub Packages.',
  },
  {
    id: 'device-login',
    question: 'How does next-depwatcher login device authorization work?',
    answer:
      'Running npx next-depwatcher login generates a short-lived, single-use device code (expires after 10 minutes). After you approve the code in your Developer Hub, the CLI polls once to retrieve a scoped wdw_live_… API key and saves it to ~/.widway/config.json with mode 0600. The server only keeps a SHA-256 hash.',
  },
  {
    id: 'gemini-required',
    question: 'Is GEMINI_API_KEY required to scan projects and inspect vulnerabilities?',
    answer:
      'No. Dependency parsing, hidden-dependency detection, risk scoring, rescan diffs, OSV/npm registry lookups, 3D graph inspection, and live browser voice dictation all work without GEMINI_API_KEY. The key is only needed when you request optional AI advisory explanations.',
  },
  {
    id: 'voice-dictation',
    question: 'How does live voice-to-text dictation in Ctrl+K work?',
    answer:
      'Voice dictation runs locally in your browser using tinyasr WebAssembly inside a Web Worker with a live Web Audio API waveform—audio never leaves your browser tab and requires no server-side AI audio transcription.',
  },
  {
    id: 'email-alerts',
    question: 'What happens if RESEND_API_KEY is not configured?',
    answer:
      'In-app alerts, real-time Server-Sent Event banners, and optional browser notifications still fire immediately on qualifying scans. Formatted email alert previews remain visible inside your Notification Center and Developer Hub even without RESEND_API_KEY.',
  },
];

export const FaqPage: React.FC<FaqPageProps> = ({ onNavigate }) => {
  const { openId, getItemProps, toggle } = useHoverAccordion('');

  const go = (e: React.MouseEvent, route: PublicRoute) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_APPLE }}
        className="space-y-3 border-b border-black/[0.07] pb-8 dark:border-white/[0.08]"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
          <HelpCircle className="h-4 w-4" />
          <span>FAQ &amp; Support</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-5xl">
          Frequently Asked Questions
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
          Answers on safe static scanning, registry installation, CLI login, CI usage, and optional
          integrations for{' '}
          <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">
            next-depwatcher
          </span>
          .
        </p>
      </motion.header>

      <motion.section
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="space-y-3"
        aria-label="Frequently asked questions"
      >
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <motion.div
              key={item.id}
              variants={staggerItem}
              {...getItemProps(item.id)}
              className={`apple-card overflow-hidden rounded-[20px] transition-shadow duration-200 ${
                isOpen ? 'shadow-[0_10px_30px_rgba(0,0,0,0.06)]' : ''
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${item.id}`}
                onClick={() => toggle(item.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-[#FBFBFD] dark:hover:bg-white/[0.03] sm:gap-4 sm:px-6 sm:py-5"
              >
                <span className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-white sm:text-[16px]">
                  {item.question}
                </span>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={{ duration: 0.22, ease: EASE_APPLE }}
                  className="shrink-0"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-colors ${
                      isOpen
                        ? 'text-[#0071E3] dark:text-[#7AA2FF]'
                        : 'text-[#6E6E73] dark:text-[#9CA3AF]'
                    }`}
                  />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    key={`panel-${item.id}`}
                    id={`faq-panel-${item.id}`}
                    variants={accordionPanelVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="overflow-hidden border-t border-black/[0.05] bg-[#FBFBFD] dark:border-white/[0.06] dark:bg-[#121318]"
                  >
                    <p className="px-4 py-3.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0] sm:px-6 sm:py-4">
                      {item.answer}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.34, ease: EASE_APPLE }}
        className="apple-card flex flex-col items-start justify-between gap-4 rounded-[22px] p-5 sm:flex-row sm:items-center sm:rounded-[24px] sm:p-7"
      >
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            Still need help?
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
            Browse the full setup guide or verify package integrity and files on the Registry page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={getPublicRouteUrl('docs')}
            onClick={(e) => go(e, 'docs')}
            className="rounded-full bg-[#1D1D1F] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-black dark:bg-white dark:text-[#121318]"
          >
            Read Docs
          </a>
          <a
            href={getPublicRouteUrl('registry')}
            onClick={(e) => go(e, 'registry')}
            className="rounded-full border border-black/[0.12] bg-white px-5 py-2 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-white"
          >
            Open Registry
          </a>
        </div>
      </motion.section>
    </div>
  );
};
