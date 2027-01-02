export interface NextDepWatcherOptions {
  /** Base URL of your next-depwatcher server (defaults to WIDWAY_SERVER_URL, saved login, or https://widway-studio-watch-next.vercel.app). */
  serverUrl?: string;
  /** Optional custom project label shown in your next-depwatcher Developer Hub. */
  projectLabel?: string;
  /** Suppress CLI stdout output during Next.js dev/build. */
  silent?: boolean;
}

/** @deprecated Use `NextDepWatcherOptions` instead. */
export type WidwayWatchOptions = NextDepWatcherOptions;

/**
 * Wraps your Next.js config to run a non-blocking static manifest and hidden-dependency
 * sync without executing install scripts or scanned package code.
 */
export function withNextDepWatcher<T extends Record<string, any>>(
  nextConfig?: T,
  options?: NextDepWatcherOptions
): T;

/** @deprecated Use `withNextDepWatcher` instead. Kept for backwards compatibility. */
export function withWidway<T extends Record<string, any>>(
  nextConfig?: T,
  options?: NextDepWatcherOptions
): T;

export default withNextDepWatcher;
