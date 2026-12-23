import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';

interface GitHubConnectButtonProps {
  label?: string;
  variant?: 'dark' | 'light';
  className?: string;
  onConnected: () => void;
  onError?: (message: string) => void;
}

export const GitHubIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
);

export const GitHubConnectButton: React.FC<GitHubConnectButtonProps> = ({
  label = 'Continue with GitHub',
  variant = 'dark',
  className = '',
  onConnected,
  onError,
}) => {
  const [connecting, setConnecting] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        onConnected();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        onError?.(event.data.error || 'GitHub sign-in failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onConnected, onError]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const response = await fetch('/api/auth/github/url', { credentials: 'include' });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'GitHub OAuth is not available yet.');
      }

      const popup = window.open(data.url, 'github_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        onError?.('Please allow popups for this site to sign in with GitHub.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const statusRes = await fetch('/api/auth/github/status', { credentials: 'include' });
          if (statusRes.ok) {
            const statusData = (await statusRes.json()) as { connected?: boolean };
            if (statusData.connected) onConnected();
          }
        } catch {
          // Ignore transient status check errors when user closes popup
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      onError?.(err instanceof Error ? err.message : 'Unable to start GitHub sign-in.');
    }
  };

  const styles =
    variant === 'dark'
      ? 'bg-[#1D1D1F] text-white hover:bg-black dark:bg-[#F5F5F7] dark:text-[#1D1D1F] dark:hover:bg-white'
      : 'border border-black/[0.12] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]';

  return (
    <button
      type="button"
      disabled={connecting}
      onClick={handleConnect}
      className={`inline-flex items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-[14px] font-medium transition-colors disabled:opacity-60 ${styles} ${className}`}
    >
      {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitHubIcon className="h-4 w-4" />}
      {connecting ? 'Connecting GitHub…' : label}
    </button>
  );
};
