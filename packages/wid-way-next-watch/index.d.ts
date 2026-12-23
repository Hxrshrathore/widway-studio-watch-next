export interface WidwayWatchOptions {
  /** Base URL of your next-watch server (defaults to WIDWAY_SERVER_URL, saved login, or https://widway-studio-watch-next.vercel.app). */
  serverUrl?: string;
  /** Optional custom project label shown in your next-watch Developer Hub. */
  projectLabel?: string;
  /** Suppress CLI stdout output during Next.js dev/build. */
  silent?: boolean;
}

/**
 * Wraps your Next.js config to run a non-blocking static manifest and hidden-dependency
 * sync without executing install scripts or scanned package code.
 */
export function withWidway<T extends Record<string, any>>(
  nextConfig?: T,
  options?: WidwayWatchOptions
): T;

export default withWidway;
