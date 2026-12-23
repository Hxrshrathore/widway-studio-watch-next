export interface WidwayWatchOptions {
  /** Base URL of your Wid-way dashboard server (defaults to WIDWAY_SERVER_URL or saved login). */
  serverUrl?: string;
  /** Optional custom project label shown in your Wid-way dashboard. */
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
