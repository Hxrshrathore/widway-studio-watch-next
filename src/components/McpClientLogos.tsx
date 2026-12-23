import React from 'react';
import { motion } from 'framer-motion';
import { EASE_APPLE } from '../lib/motion';

export interface McpClientItem {
  id: string;
  name: string;
  /** Subtle accent color applied softly on hover (mark stays monochrome editorial at rest). */
  accentClass: string;
  icon: React.ReactNode;
}

export const MCP_COMPATIBLE_CLIENTS: readonly McpClientItem[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    accentClass: 'group-hover:text-[#D97757]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M12 2.2l1.35 6.08 4.42-4.42-2.66 5.64 6.19-1.08-5.16 3.58 5.16 3.58-6.19-1.08 2.66 5.64-4.42-4.42L12 21.8l-1.35-6.08-4.42 4.42 2.66-5.64-6.19 1.08 5.16-3.58-5.16-3.58 6.19 1.08-2.66-5.64 4.42 4.42z" />
      </svg>
    ),
  },
  {
    id: 'google-antigravity',
    name: 'Antigravity',
    accentClass: 'group-hover:text-[#4285F4]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3.2L4.4 18.8l7.6-4.2 7.6 4.2L12 3.2z" />
        <path d="M12 3.2v11.4" />
        <circle cx="12" cy="19.6" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'codex',
    name: 'Codex',
    accentClass: 'group-hover:text-[#10A37F]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3.4a4.5 4.5 0 0 1 4.2 2.9 4.5 4.5 0 0 1 3.7 5.2 4.5 4.5 0 0 1-2.5 5.4 4.5 4.5 0 0 1-5.4 3.7 4.5 4.5 0 0 1-5.4-2.5 4.5 4.5 0 0 1-2.5-5.8A4.5 4.5 0 0 1 7.8 6.3 4.5 4.5 0 0 1 12 3.4z" />
        <path d="M9.6 10.6l2.4-1.4 2.4 1.4v2.8L12 14.8l-2.4-1.4z" />
      </svg>
    ),
  },
  {
    id: 'cursor',
    name: 'Cursor',
    accentClass: 'group-hover:text-[#1D1D1F] dark:group-hover:text-white',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2.5L20.5 7.4v9.2L12 21.5 3.5 16.6V7.4L12 2.5z" />
        <path d="M3.5 7.4L12 12.2l8.5-4.8M12 12.2v9.3" />
        <path d="M12 12.2L20.5 7.4v9.2L12 21.5z" fill="currentColor" opacity="0.22" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'vscode',
    name: 'VS Code',
    accentClass: 'group-hover:text-[#007ACC]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M17.6 2.7l-7.2 6.8L5.2 5.6 3 6.8v10.4l2.2 1.2 5.2-3.9 7.2 6.8 3.4-1.7V4.4l-3.4-1.7zm-.2 14L12.7 12l4.7-4.7v9.4zM5.2 15.1V8.9L8.3 12l-3.1 3.1z" />
      </svg>
    ),
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    accentClass: 'group-hover:text-[#09B6A2]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M3.5 7.2c3.2-2.2 6.6-2.2 9.4 0 1.9 1.5 4.2 1.5 7.6 0l-1.3 2.5c-2.6 1.3-5.2 1.2-7.4-.5-2.1-1.6-4.4-1.6-7 0L3.5 7.2zm0 4.6c3.2-2.2 6.6-2.2 9.4 0 1.9 1.5 4.2 1.5 7.6 0l-1.3 2.5c-2.6 1.3-5.2 1.2-7.4-.5-2.1-1.6-4.4-1.6-7 0l-1.3-2zm0 4.6c3.2-2.2 6.6-2.2 9.4 0 1.9 1.5 4.2 1.5 7.6 0l-1.3 2.5c-2.6 1.3-5.2 1.2-7.4-.5-2.1-1.6-4.4-1.6-7 0l-1.3-2z" />
      </svg>
    ),
  },
  {
    id: 'ollama',
    name: 'Ollama',
    accentClass: 'group-hover:text-[#1D1D1F] dark:group-hover:text-white',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7.5 11.2V6.4a2 2 0 0 1 3.7-1l.8 1.5.8-1.5a2 2 0 0 1 3.7 1v4.8" />
        <path d="M6.2 14.2a5.8 5.8 0 0 1 11.6 0v3.3a3.5 3.5 0 0 1-3.5 3.5H9.7a3.5 3.5 0 0 1-3.5-3.5v-3.3z" />
        <circle cx="10" cy="14" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="14" cy="14" r="0.9" fill="currentColor" stroke="none" />
        <path d="M10.7 17.1c.7.5 1.9.5 2.6 0" />
      </svg>
    ),
  },
  {
    id: 'cline',
    name: 'Cline',
    accentClass: 'group-hover:text-[#7C3AED] dark:group-hover:text-[#A78BFA]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="6" width="16" height="12" rx="4" />
        <path d="M12 3v3" />
        <path d="M9 12h.01M15 12h.01" strokeWidth="2.4" />
        <path d="M9.6 15h4.8" />
      </svg>
    ),
  },
  {
    id: 'zed',
    name: 'Zed',
    accentClass: 'group-hover:text-[#084CCF] dark:group-hover:text-[#60A5FA]',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4.5h14L8.5 15.5H19" />
        <path d="M5 19.5h14" />
        <path d="M5 4.5v9" />
      </svg>
    ),
  },
];

export interface McpClientLogosProps {
  /** Optional click handler (e.g., open MCP page from homepage spotlight card). */
  onSelectClient?: (clientId: string) => void;
  /** Layout variant: 'card' sits below the command snippet inside the homepage card; 'centered' sits inside the MCP page hero. */
  variant?: 'card' | 'centered';
  className?: string;
}

export const McpClientLogos: React.FC<McpClientLogosProps> = ({
  onSelectClient,
  variant = 'card',
  className = '',
}) => {
  const isCentered = variant === 'centered';

  return (
    <div
      className={`${
        isCentered
          ? 'pt-3 text-center'
          : 'border-t border-black/[0.06] pt-5 dark:border-white/[0.08]'
      } ${className}`}
    >
      <p
        className={`text-[11.5px] font-medium text-[#86868B] dark:text-[#8E95A2] ${
          isCentered ? 'mb-3.5' : 'mb-3'
        }`}
      >
        Compatible with MCP-ready IDEs &amp; coding agents
      </p>

      <div
        className={`flex flex-wrap items-center gap-x-5 gap-y-2.5 ${
          isCentered ? 'justify-center' : 'justify-start'
        }`}
      >
        {MCP_COMPATIBLE_CLIENTS.map((item, idx) => {
          const inner = (
            <>
              <span
                className={`text-[#6E6E73] transition-colors duration-200 dark:text-[#98A0AC] ${item.accentClass}`}
              >
                {item.icon}
              </span>
              <span className="whitespace-nowrap text-[12.5px] font-medium tracking-[-0.01em] text-[#3A3A3C] transition-colors duration-200 group-hover:text-[#1D1D1F] dark:text-[#C7CDD6] dark:group-hover:text-white">
                {item.name}
              </span>
            </>
          );

          if (onSelectClient) {
            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => onSelectClient(item.id)}
                initial={{ opacity: 0, y: 4 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.28, delay: idx * 0.025, ease: EASE_APPLE }}
                className="group inline-flex items-center gap-1.5 rounded-lg px-1 py-0.5 transition-transform duration-150 hover:-translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                aria-label={`${item.name} MCP integration`}
              >
                {inner}
              </motion.button>
            );
          }

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 4 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.28, delay: idx * 0.025, ease: EASE_APPLE }}
              className="group inline-flex cursor-default items-center gap-1.5 px-1 py-0.5"
            >
              {inner}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

interface BackdropPlacement {
  clientId: string;
  className: string;
  sizeClass: string;
  rotate: number;
  driftY: number;
  duration: number;
  delay: number;
  tintClass: string;
}

/**
 * Hand-balanced "organic scatter" placements spanning the full width & height
 * of the MCP Spotlight card (large tilted marks peeking from edges & open fields).
 */
const BACKDROP_PLACEMENTS: readonly BackdropPlacement[] = [
  {
    clientId: 'claude-code',
    className: '-left-6 -top-8',
    sizeClass: 'h-32 w-32 sm:h-40 sm:w-40',
    rotate: -18,
    driftY: 10,
    duration: 7.4,
    delay: 0,
    tintClass: 'text-[#D97757]/24 dark:text-[#D97757]/26',
  },
  {
    clientId: 'vscode',
    className: 'left-[35%] -top-8',
    sizeClass: 'h-24 w-24 sm:h-28 sm:w-28',
    rotate: 22,
    driftY: -9,
    duration: 8.2,
    delay: 0.6,
    tintClass: 'text-[#007ACC]/22 dark:text-[#38BDF8]/22',
  },
  {
    clientId: 'google-antigravity',
    className: 'right-[19%] -top-6',
    sizeClass: 'h-24 w-24 sm:h-32 sm:w-32',
    rotate: -14,
    driftY: 11,
    duration: 6.8,
    delay: 1.1,
    tintClass: 'text-[#4285F4]/24 dark:text-[#60A5FA]/25',
  },
  {
    clientId: 'codex',
    className: '-right-8 top-[16%]',
    sizeClass: 'h-32 w-32 sm:h-44 sm:w-44',
    rotate: 16,
    driftY: -12,
    duration: 9.0,
    delay: 0.3,
    tintClass: 'text-[#10A37F]/24 dark:text-[#34D399]/24',
  },
  {
    clientId: 'ollama',
    className: 'left-[6%] -bottom-7',
    sizeClass: 'h-24 w-24 sm:h-32 sm:w-32',
    rotate: -11,
    driftY: -10,
    duration: 7.8,
    delay: 0.8,
    tintClass: 'text-[#1D1D1F]/[0.15] dark:text-white/[0.17]',
  },
  {
    clientId: 'cursor',
    className: 'left-[52%] top-[28%]',
    sizeClass: 'h-24 w-24 sm:h-32 sm:w-32',
    rotate: 19,
    driftY: 8,
    duration: 8.6,
    delay: 1.4,
    tintClass: 'text-[#1D1D1F]/[0.14] dark:text-white/[0.16]',
  },
  {
    clientId: 'windsurf',
    className: 'right-[25%] -bottom-6',
    sizeClass: 'h-24 w-24 sm:h-32 sm:w-32',
    rotate: -15,
    driftY: 9,
    duration: 7.1,
    delay: 0.2,
    tintClass: 'text-[#09B6A2]/24 dark:text-[#2DD4BF]/24',
  },
  {
    clientId: 'cline',
    className: 'left-[64%] -bottom-7',
    sizeClass: 'h-20 w-20 sm:h-28 sm:w-28',
    rotate: 14,
    driftY: -8,
    duration: 8.4,
    delay: 1.0,
    tintClass: 'text-[#7C3AED]/20 dark:text-[#A78BFA]/22',
  },
  {
    clientId: 'zed',
    className: '-left-3 top-[46%]',
    sizeClass: 'h-16 w-16 sm:h-24 sm:w-24',
    rotate: -24,
    driftY: 7,
    duration: 6.5,
    delay: 0.5,
    tintClass: 'text-[#084CCF]/22 dark:text-[#60A5FA]/22',
  },
];

export const McpCardBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {BACKDROP_PLACEMENTS.map((slot) => {
        const client = MCP_COMPATIBLE_CLIENTS.find((c) => c.id === slot.clientId);
        if (!client) return null;
        return (
          <motion.div
            key={slot.clientId}
            initial={{ rotate: slot.rotate, y: 0 }}
            animate={{
              y: [0, slot.driftY, 0],
              rotate: [slot.rotate, slot.rotate + 3, slot.rotate],
            }}
            transition={{
              duration: slot.duration,
              delay: slot.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className={`absolute ${slot.sizeClass} ${slot.className} ${slot.tintClass} opacity-90 transition-opacity duration-300 group-hover:opacity-100 [&>svg]:h-full [&>svg]:w-full`}
          >
            {client.icon}
          </motion.div>
        );
      })}

      {/* Soft readability veil behind foreground copy & buttons */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_44%,rgba(255,255,255,0.68)_0%,rgba(255,255,255,0.28)_55%,rgba(255,255,255,0.04)_100%)] dark:bg-[radial-gradient(ellipse_at_30%_44%,rgba(22,24,29,0.68)_0%,rgba(22,24,29,0.3)_55%,rgba(22,24,29,0.06)_100%)]" />
    </div>
  );
};

