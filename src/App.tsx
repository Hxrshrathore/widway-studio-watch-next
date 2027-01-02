'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Lenis from 'lenis';
import { signOut as nextAuthSignOut, useSession } from 'next-auth/react';
import { Bell, LogOut, Menu, Sparkles, X } from 'lucide-react';
import { useTheme } from './lib/theme';
import { AnimatedThemeToggler } from './components/ui/animated-theme-toggler';
import { SAMPLE_SNAPSHOTS, simulateFixedRescan } from './shared/demoProjects';
import type {
  DependencyNode,
  GitHubUserProfile,
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from './shared/types';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { DocsPage } from './components/DocsPage';
import { PublicShell } from './components/PublicShell';
import { RegistryPage } from './components/public/RegistryPage';
import { PricingPage } from './components/public/PricingPage';
import { McpPage } from './components/public/McpPage';
import { ChangelogPage } from './components/public/ChangelogPage';
import { SecurityPage } from './components/public/SecurityPage';
import { PrivacyPage } from './components/public/PrivacyPage';
import { TermsPage } from './components/public/TermsPage';
import { RefundPage } from './components/public/RefundPage';
import { ShippingPage } from './components/public/ShippingPage';
import { ContactPage } from './components/public/ContactPage';
import { LicensePage } from './components/public/LicensePage';
import { FaqPage } from './components/public/FaqPage';
import {
  getPublicRouteUrl,
  parsePublicRouteFromLocation,
  type PublicPageId,
  type PublicRoute,
} from './shared/publicPages';
import {
  hasCompletedOnboarding,
  shouldAutoStartOnboarding,
} from './shared/onboarding';
import { HubView } from './components/HubView';
import { OverviewView } from './components/OverviewView';
import { DependencyScene3D } from './components/DependencyScene3D';
import { FindingsView } from './components/FindingsView';
import { CompareView } from './components/CompareView';
import { MetricsView } from './components/MetricsView';
import { ImportModal } from './components/ImportModal';
import { NodeInspectorDrawer } from './components/NodeInspectorDrawer';
import { AskWidwayModal } from './components/AskWidwayModal';
import { Counter } from './components/Counter';
import { WatchyMascot } from './components/WatchyMascot';
import { BrandLogo } from './components/BrandLogo';
import { BootSplashScreen, type BootSplashMode } from './components/BootSplashScreen';
import { DotCount } from './components/ui/dot-count';
import { EASE_APPLE, pageTransitionVariants, SPRING_SNAPPY, viewSwitchVariants } from './lib/motion';
import { formatDateTime } from './utils/format';

type RouteScreen = 'landing' | 'login' | 'docs' | 'public' | 'app';
type ViewId = 'hub' | 'overview' | 'graph' | 'findings' | 'compare' | 'metrics' | 'docs';

const STORAGE_KEY = 'widway_snapshots_v1';

function loadInitialSnapshots(): ScanSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ScanSnapshot[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map((p) => p.id));
        const merged = [...parsed];
        for (const s of SAMPLE_SNAPSHOTS) {
          if (!existingIds.has(s.id)) merged.push(s);
        }
        return merged.slice(0, 12);
      }
    }
  } catch {
    // Fall back to deterministic sample fixtures
  }
  return SAMPLE_SNAPSHOTS;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string }> = [
  { id: 'hub', label: 'Hub' },
  { id: 'overview', label: 'Overview' },
  { id: 'graph', label: '3D Graph' },
  { id: 'findings', label: 'Findings' },
  { id: 'compare', label: 'Compare' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'docs', label: 'Docs' },
];

export default function App() {
  const { theme, setTheme } = useTheme();
  const initialParams = new URLSearchParams(window.location.search);
  const initialViewParam = initialParams.get('view');
  const initialCliCode = initialParams.get('cli_code');
  const initialPublicRoute = parsePublicRouteFromLocation(
    window.location.pathname,
    window.location.search
  );

  const { data: session, status: sessionStatus } = useSession();
  const authUser = session?.user?.email ? session.user : null;
  const authReady = sessionStatus !== 'loading';
  const [githubUser, setGithubUser] = useState<GitHubUserProfile | null>(null);
  const [githubConfigured, setGithubConfigured] = useState(false);
  const [isPreview, setIsPreview] = useState<boolean>(() => {
    return (
      initialViewParam === 'hub' ||
      initialViewParam === 'overview' ||
      initialViewParam === 'graph' ||
      initialViewParam === 'findings' ||
      initialViewParam === 'compare' ||
      initialViewParam === 'metrics'
    );
  });

  const [screen, setScreen] = useState<RouteScreen>(() => {
    if (initialCliCode || initialViewParam === 'login') return 'login';
    if (initialPublicRoute === 'docs') return 'docs';
    if (initialPublicRoute && initialPublicRoute !== 'landing') return 'public';
    if (
      initialViewParam === 'hub' ||
      initialViewParam === 'overview' ||
      initialViewParam === 'graph' ||
      initialViewParam === 'findings' ||
      initialViewParam === 'compare' ||
      initialViewParam === 'metrics'
    ) {
      return 'app';
    }
    return 'landing';
  });

  const [publicPage, setPublicPage] = useState<PublicPageId>(() => {
    if (initialPublicRoute && initialPublicRoute !== 'landing' && initialPublicRoute !== 'docs') {
      return initialPublicRoute;
    }
    return 'registry';
  });

  const [pendingCliCode, setPendingCliCode] = useState<string | null>(initialCliCode);

  const [snapshots, setSnapshots] = useState<ScanSnapshot[]>(loadInitialSnapshots);
  const [activeId, setActiveId] = useState<string>(() => loadInitialSnapshots()[0].id);
  const [view, setView] = useState<ViewId>(() => {
    if (
      initialViewParam === 'hub' ||
      initialViewParam === 'graph' ||
      initialViewParam === 'findings' ||
      initialViewParam === 'compare' ||
      initialViewParam === 'metrics' ||
      initialViewParam === 'docs'
    ) {
      return initialViewParam;
    }
    return initialCliCode ? 'hub' : 'overview';
  });
  const [selectedNode, setSelectedNode] = useState<DependencyNode | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  // Connected Hub state (projects, API keys, notifications, alert settings)
  const [hubProjects, setHubProjects] = useState<HubConnectedProject[]>([]);
  const [apiKeys, setApiKeys] = useState<HubApiKeyPublic[]>([]);
  const [notifications, setNotifications] = useState<HubNotification[]>([]);
  const [alertSettings, setAlertSettings] = useState<HubAlertSettings>({
    alertEmail: '',
    emailAlertsEnabled: true,
    popupAlertsEnabled: true,
    minAlertSeverity: 'HIGH',
  });
  const [emailProviderConfigured, setEmailProviderConfigured] = useState(false);
  const [toastAlert, setToastAlert] = useState<HubNotification | null>(null);
  const [studioScrolled, setStudioScrolled] = useState(false);
  const [showLandingIntro, setShowLandingIntro] = useState<boolean>(
    () => screen === 'landing'
  );
  const [bootSplash, setBootSplash] = useState<{
    mode: BootSplashMode;
    nextScreen: RouteScreen;
    nextView?: ViewId;
    userLabel?: string;
  } | null>(() => {
    if (initialCliCode || initialViewParam === 'login') {
      return { mode: 'login', nextScreen: 'login' };
    }
    if (
      initialViewParam === 'hub' ||
      initialViewParam === 'overview' ||
      initialViewParam === 'graph' ||
      initialViewParam === 'findings' ||
      initialViewParam === 'compare' ||
      initialViewParam === 'metrics'
    ) {
      return { mode: 'dashboard', nextScreen: 'app', nextView: initialViewParam };
    }
    return null;
  });

  useEffect(() => {
    const onScroll = () => setStudioScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [screen, view]);

  const lenisRef = useRef<Lenis | null>(null);
  const activeSnapshot = snapshots.find((s) => s.id === activeId) || snapshots[0];
  const userEmail =
    authUser?.email ||
    githubUser?.email ||
    (githubUser ? `@${githubUser.login}` : '') ||
    (isPreview ? 'preview@local.next-depwatcher.dev' : '');
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Smooth scrolling via Lenis — disabled on the 3D WebGL graph (for OrbitControls wheel zoom)
  // and whenever the user prefers reduced motion. Only recreate when entering/leaving the graph view.
  const lenisEnabled = !(screen === 'app' && view === 'graph');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!lenisEnabled || prefersReduced) {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.12,
      wheelMultiplier: 1,
      smoothWheel: true,
      syncTouch: false,
      anchors: { offset: -72 },
      prevent: (node) => {
        if (!node || typeof node.closest !== 'function') return false;
        if (node.closest('[data-lenis-prevent], [data-lenis-prevent-vertical], [role="dialog"]')) {
          return true;
        }
        const pre = node.closest('pre');
        if (pre && pre.scrollHeight > pre.clientHeight + 2) {
          return true;
        }
        return false;
      },
    });
    lenisRef.current = lenis;

    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [lenisEnabled]);

  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true, force: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [screen, view, publicPage]);

  const navigatePublic = useCallback((route: PublicRoute) => {
    if (route === 'landing') {
      setScreen('landing');
    } else if (route === 'docs') {
      setScreen('docs');
    } else {
      setPublicPage(route);
      setScreen('public');
    }
    const nextUrl = getPublicRouteUrl(route);
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const nextView = params.get('view');
      const nextPublic = parsePublicRouteFromLocation(
        window.location.pathname,
        window.location.search
      );
      if (nextPublic === 'docs') {
        setScreen('docs');
      } else if (nextPublic && nextPublic !== 'landing') {
        setPublicPage(nextPublic);
        setScreen('public');
      } else if (nextView === 'login') {
        setScreen('login');
      } else if (
        nextView === 'hub' ||
        nextView === 'overview' ||
        nextView === 'graph' ||
        nextView === 'findings' ||
        nextView === 'compare' ||
        nextView === 'metrics'
      ) {
        setIsPreview(true);
        setView(nextView);
        setScreen('app');
      } else {
        setScreen('landing');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for Ask Hxrshrathore AI inside Studio
  useEffect(() => {
    if (screen !== 'app') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAskOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen]);

  useEffect(() => {
    if (!authUser) return;
    setIsPreview(false);
    setAlertSettings((prev) => ({
      ...prev,
      alertEmail: prev.alertEmail || authUser.email || '',
    }));
    if (pendingCliCode) {
      const label = authUser.name?.split(' ')[0] || authUser.email?.split('@')[0];
      setBootSplash({ mode: 'dashboard', nextScreen: 'app', nextView: 'hub', userLabel: label });
    }
  }, [authUser, pendingCliCode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots.slice(0, 12)));
    } catch {
      // Storage quota full — ignore gracefully
    }
  }, [snapshots]);

  const refreshGitHubStatus = useCallback(async (): Promise<GitHubUserProfile | null> => {
    try {
      const res = await fetch('/api/auth/github/status', { credentials: 'include' });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        connected?: boolean;
        configured?: boolean;
        user?: GitHubUserProfile | null;
      };
      setGithubConfigured(Boolean(data.configured));
      const user = data.connected && data.user ? data.user : null;
      setGithubUser(user);
      return user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    refreshGitHubStatus();
  }, [refreshGitHubStatus]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (authUser || githubUser) {
      return {};
    }
    return { 'X-Widway-Preview-User': 'preview-local' };
  }, [authUser, githubUser]);

  const refreshHub = useCallback(async () => {
    if (!authUser && !githubUser && !isPreview) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/hub/state', { headers, credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setHubProjects(data.projects || []);
      setApiKeys(data.apiKeys || []);
      setNotifications(data.notifications || []);
      if (data.settings) setAlertSettings(data.settings);
      setEmailProviderConfigured(Boolean(data.emailProviderConfigured));
      if (Array.isArray(data.snapshots) && data.snapshots.length > 0) {
        setSnapshots((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          for (const s of data.snapshots as ScanSnapshot[]) {
            map.set(s.id, s);
          }
          return Array.from(map.values()).slice(0, 16);
        });
      }
    } catch {
      // Ignore offline fetch
    }
  }, [authUser, githubUser, isPreview, getAuthHeaders]);

  useEffect(() => {
    if (screen === 'app' && (authUser || githubUser || isPreview)) {
      refreshHub();
    }
  }, [screen, authUser, githubUser, isPreview, refreshHub]);

  // Cross-instance serverless fallback: refresh Hub state when tab regains focus
  // or periodically while visible so CLI scans pushed to another instance show up.
  useEffect(() => {
    if (screen !== 'app' || (!authUser && !githubUser && !isPreview)) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshHub();
      }
    };

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshHub();
      }
    }, 45_000);

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [screen, authUser, githubUser, isPreview, refreshHub]);

  // Real-time Server-Sent Events (SSE) for live CLI / Next.js watcher pop-up alerts
  useEffect(() => {
    if (screen !== 'app' || (!authUser && !githubUser && !isPreview)) return;
    let source: EventSource | null = null;
    let cancelled = false;

    const connect = async () => {
      let url = '/api/events/stream?preview=preview-local';
      if (authUser) {
        try {
          const ticketRes = await fetch('/api/events/ticket', {
            method: 'POST',
            credentials: 'include',
          });
          if (!ticketRes.ok) return;
          const { ticket } = (await ticketRes.json()) as { ticket?: string };
          if (!ticket) return;
          url = `/api/events/stream?ticket=${encodeURIComponent(ticket)}`;
        } catch {
          return;
        }
      } else if (githubUser) {
        url = '/api/events/stream';
      }
      if (cancelled) return;
      source = new EventSource(url, { withCredentials: true });

      const showPopup = (ntf: HubNotification) => {
        setNotifications((prev) => [ntf, ...prev.filter((n) => n.id !== ntf.id)].slice(0, 50));
        setToastAlert(ntf);
        setTimeout(() => {
          setToastAlert((cur) => (cur?.id === ntf.id ? null : cur));
        }, 6500);
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(ntf.title, { body: ntf.message });
          } catch {
            // ignore notification errors
          }
        }
      };

      source.addEventListener('scan_ingested', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as {
            project: HubConnectedProject;
            notification: HubNotification;
            snapshot: ScanSnapshot;
          };
          setHubProjects((prev) => [data.project, ...prev.filter((p) => p.id !== data.project.id)].slice(0, 40));
          setSnapshots((prev) => [data.snapshot, ...prev.filter((s) => s.id !== data.snapshot.id)].slice(0, 16));
          showPopup(data.notification);
        } catch {
          // ignore malformed SSE
        }
      });

      source.addEventListener('notification', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { notification: HubNotification };
          showPopup(data.notification);
        } catch {
          // ignore malformed SSE
        }
      });
    };

    connect();
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [screen, authUser, githubUser, isPreview]);

  const handleScanComplete = (snap: ScanSnapshot) => {
    setSnapshots((prev) => {
      const filtered = prev.filter((p) => p.id !== snap.id);
      return [snap, ...filtered].slice(0, 16);
    });
    setActiveId(snap.id);
    setSelectedNode(null);
    setView('overview');
  };

  const handleIngestSnapshot = (
    snap: ScanSnapshot,
    notification: HubNotification,
    project: HubConnectedProject
  ) => {
    setSnapshots((prev) => [snap, ...prev.filter((s) => s.id !== snap.id)].slice(0, 16));
    setHubProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)].slice(0, 40));
    setNotifications((prev) => [notification, ...prev.filter((n) => n.id !== notification.id)].slice(0, 50));
    setActiveId(snap.id);
    setToastAlert(notification);
    setTimeout(() => setToastAlert((cur) => (cur?.id === notification.id ? null : cur)), 6500);
  };

  const handleSimulateRescan = (onlyNonMajor = true) => {
    const fixed = simulateFixedRescan(activeSnapshot, onlyNonMajor);
    setSnapshots((prev) => [fixed, ...prev].slice(0, 16));
    setActiveId(fixed.id);
    setSelectedNode(null);
    setView('compare');
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/hub/notifications/read', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ notificationId: 'all' }),
      });
    } catch {
      // non-fatal
    }
  };

  const handleSignOut = async () => {
    try {
      if (authUser) await nextAuthSignOut({ redirect: false });
    } catch {
      // ignore
    }
    try {
      if (githubUser) {
        await fetch('/api/auth/github/logout', { method: 'POST', credentials: 'include' });
      }
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSnapshots(SAMPLE_SNAPSHOTS);
    setActiveId(SAMPLE_SNAPSHOTS[0].id);
    setGithubUser(null);
    setHubProjects([]);
    setApiKeys([]);
    setNotifications([]);
    setToastAlert(null);
    setIsPreview(false);
    setBellOpen(false);
    setScreen('landing');
  };

  const goToLogin = useCallback(() => {
    setBootSplash({ mode: 'login', nextScreen: 'login' });
  }, []);

  const goToDashboard = useCallback(
    (nextView: ViewId, options?: { preview?: boolean; userLabel?: string }) => {
      if (options?.preview !== undefined) setIsPreview(options.preview);
      setBootSplash({
        mode: 'dashboard',
        nextScreen: 'app',
        nextView,
        userLabel: options?.userLabel,
      });
    },
    []
  );

  const finishBootSplash = useCallback(() => {
    setBootSplash((current) => {
      if (!current) return null;
      setScreen(current.nextScreen);
      if (current.nextView) setView(current.nextView);
      return null;
    });
  }, []);

  if (bootSplash) {
    return (
      <AnimatePresence mode="wait">
        <BootSplashScreen
          key={`${bootSplash.mode}-${bootSplash.nextView || bootSplash.nextScreen}`}
          mode={bootSplash.mode}
          userLabel={bootSplash.userLabel}
          onComplete={finishBootSplash}
        />
      </AnimatePresence>
    );
  }

  if (!authReady && screen === 'app' && !isPreview) {
    return <BootSplashScreen mode="dashboard" loop />;
  }

  const openDemo = () => {
    goToDashboard('overview', { preview: true });
  };

  if (screen === 'landing' || screen === 'docs' || screen === 'public') {
    const activePublicRoute: PublicRoute =
      screen === 'landing' ? 'landing' : screen === 'docs' ? 'docs' : publicPage;

    return (
      <PublicShell
        activeRoute={activePublicRoute}
        onNavigate={navigatePublic}
        onSignIn={goToLogin}
        onGetStarted={goToLogin}
        onExploreDemo={openDemo}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activePublicRoute}
            variants={pageTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {screen === 'landing' && (
              <LandingPage
                onGetStarted={goToLogin}
                onExploreDemo={openDemo}
                onNavigate={navigatePublic}
              />
            )}
            {screen === 'docs' && (
              <DocsPage
                onOpenHub={() => goToDashboard('hub', { preview: !authUser && !githubUser })}
              />
            )}
            {screen === 'public' && publicPage === 'registry' && (
              <RegistryPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'pricing' && (
              <PricingPage
                onNavigate={navigatePublic}
                onGetStarted={goToLogin}
              />
            )}
            {screen === 'public' && publicPage === 'mcp' && (
              <McpPage
                onNavigate={navigatePublic}
                onGetStarted={goToLogin}
              />
            )}
            {screen === 'public' && publicPage === 'changelog' && (
              <ChangelogPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'security' && <SecurityPage />}
            {screen === 'public' && publicPage === 'privacy' && <PrivacyPage />}
            {screen === 'public' && publicPage === 'terms' && (
              <TermsPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'refund' && (
              <RefundPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'shipping' && (
              <ShippingPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'contact' && (
              <ContactPage onNavigate={navigatePublic} />
            )}
            {screen === 'public' && publicPage === 'license' && <LicensePage />}
            {screen === 'public' && publicPage === 'faq' && (
              <FaqPage onNavigate={navigatePublic} />
            )}
          </motion.div>
        </AnimatePresence>
        <WatchyMascot
          context={activePublicRoute}
          onNavigate={navigatePublic}
          onSignIn={goToLogin}
        />
        {screen === 'landing' && showLandingIntro && (
          <DotCount
            mark="next-depwatcher"
            duration={1.9}
            color={theme === 'dark' ? '#4F7CFF' : '#0071E3'}
            accentColor={theme === 'dark' ? '#7AA2FF' : '#38BDF8'}
            ground={theme === 'dark' ? '#0F1013' : '#F5F5F7'}
            onDone={() => setShowLandingIntro(false)}
          />
        )}
      </PublicShell>
    );
  }

  if (screen === 'login') {
    const deriveUserLabel = () => {
      const name = authUser?.name || githubUser?.name || githubUser?.login;
      if (name) return name.split(' ')[0];
      const mail = authUser?.email || githubUser?.email;
      return mail ? mail.split('@')[0] : undefined;
    };

    const routeAfterSignIn = async (initialKey: string, label?: string) => {
      if (pendingCliCode) {
        goToDashboard('hub', { preview: false, userLabel: label });
        return;
      }
      let userKey = initialKey;
      if (!userKey) {
        try {
          const sessRes = await fetch('/api/auth/session', { credentials: 'include' });
          const sessData = sessRes.ok ? await sessRes.json() : null;
          if (typeof sessData?.user?.email === 'string') {
            userKey = sessData.user.email;
          }
        } catch {
          // fall through
        }
      }
      if (userKey && !hasCompletedOnboarding(userKey)) {
        try {
          const res = await fetch('/api/hub/state', { credentials: 'include' });
          const data = res.ok ? await res.json() : null;
          const count = Array.isArray(data?.projects) ? data.projects.length : 0;
          if (
            shouldAutoStartOnboarding({
              completed: false,
              connectedProjectCount: count,
              hasPendingCliCode: Boolean(pendingCliCode),
            })
          ) {
            window.location.assign('/onboarding');
            return;
          }
        } catch {
          window.location.assign('/onboarding');
          return;
        }
      }
      goToDashboard('hub', { preview: false, userLabel: label });
    };

    return (
      <>
        <LoginPage
          cliCode={pendingCliCode}
          onBackToLanding={() => navigatePublic('landing')}
          onSignedIn={async () => {
            await routeAfterSignIn(authUser?.email || '', deriveUserLabel());
          }}
          onGitHubSignedIn={async () => {
            const gh = await refreshGitHubStatus();
            const ghKey = gh?.email || (gh ? `gh:${gh.login}` : '');
            const ghLabel = gh?.name?.split(' ')[0] || gh?.login || deriveUserLabel();
            await routeAfterSignIn(ghKey, ghLabel);
          }}
          onEnterPreview={() =>
            goToDashboard(pendingCliCode ? 'hub' : 'overview', { preview: true })
          }
        />
        <WatchyMascot
          context="login"
          onNavigate={navigatePublic}
          onSignIn={goToLogin}
        />
      </>
    );
  }

  const studioHeaderTransparent = !studioScrolled && !mobileMenuOpen;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Apple-inspired Top Bar: compositor-only frosted surface transition */}
      <header
        data-scrolled={studioScrolled ? 'true' : 'false'}
        data-surface={studioHeaderTransparent ? 'transparent' : 'frosted'}
        className="glass-header-surface sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b px-3 sm:gap-6 sm:px-6"
      >
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setView('overview')}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-display text-[17px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white"
        >
          <BrandLogo size={22} title="next-depwatcher logo" />
          next-depwatcher
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="studio-nav-indicator"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] rounded-full bg-[#1D1D1F]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Ask AI + Alerts bell + Sign out + primary action */}
        <div className="relative flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAskOpen(true)}
            aria-label="Ask next-depwatcher AI"
            className="ai-pill-outline hidden items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-white px-3 py-1.5 text-[12px] font-medium text-[#1D1D1F] hover:border-[#0071E3]/55 sm:inline-flex whitespace-nowrap"
          >
            <Sparkles className="ai-sparkle-twinkle h-3.5 w-3.5 text-[#0071E3]" />
            <span>Ask AI</span>
            <kbd className="ml-0.5 rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] text-[#86868B]">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setBellOpen((v) => !v)}
            aria-label="Open notifications"
            className="relative rounded-full p-2 text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <motion.span
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={SPRING_SNAPPY}
                className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D70015] px-1 text-[10px] font-semibold text-white"
              >
                {unreadCount > 9 ? '9+' : <Counter value={unreadCount} duration={0.45} intro={false} />}
              </motion.span>
            )}
          </button>

          <AnimatedThemeToggler
            theme={theme}
            onThemeChange={setTheme}
            duration={450}
            variant="circle"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]"
          />

          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out / back to Landing"
            className="hidden rounded-full p-2 text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] sm:inline-flex"
          >
            <LogOut className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="rounded-full bg-[#0071E3] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#0077ED] sm:px-4 whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Import</span>
            <span className="hidden sm:inline">Import Project</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="rounded-lg p-2 text-[#1D1D1F] hover:bg-black/[0.05] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Notification Center Popover */}
          <AnimatePresence>
            {bellOpen && (
              <motion.div
                key="notif-popover"
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.18, ease: EASE_APPLE }}
                className="apple-card fixed inset-x-3 top-16 z-50 overflow-hidden rounded-[20px] p-0 shadow-[0_18px_50px_rgba(0,0,0,0.16)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80"
              >
                <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-3">
                  <span className="text-xs font-semibold text-[#1D1D1F]">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-medium text-[#0071E3] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div data-lenis-prevent className="max-h-72 divide-y divide-black/[0.05] overflow-y-auto bg-white">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-[#86868B]">
                      All quiet. Sync a Next.js repo to receive live alerts here.
                    </p>
                  ) : (
                    notifications.slice(0, 10).map((n) => (
                      <div key={n.id} className={`px-4 py-3 text-xs ${n.read ? '' : 'bg-[#F5F9FF]'}`}>
                        <p className="font-semibold text-[#1D1D1F]">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#6E6E73]">{n.message}</p>
                        <p className="mt-1 font-mono text-[10px] text-[#86868B]">
                          {formatDateTime(n.createdAt)} · Email: {n.emailStatus}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      <AnimatePresence initial={false}>
        {mobileMenuOpen && (
          <motion.nav
            key="studio-mobile-nav"
            aria-label="Mobile navigation"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
            className="overflow-hidden border-b border-black/[0.06] bg-white md:hidden"
          >
            <div className="flex flex-wrap items-center gap-1.5 px-3 py-3 sm:px-4">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-full px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
                    view === item.id ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73] hover:bg-black/[0.05]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <div className="mt-1.5 flex w-full items-center justify-between border-t border-black/[0.06] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAskOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-white px-3.5 py-1.5 text-xs font-medium text-[#0071E3]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask AI
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            variants={viewSwitchVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {view === 'hub' && (
              <HubView
                userEmail={userEmail}
                isPreview={isPreview}
                projects={hubProjects}
                apiKeys={apiKeys}
                notifications={notifications}
                settings={alertSettings}
                emailProviderConfigured={emailProviderConfigured}
                pendingCliCode={pendingCliCode}
                githubUser={githubUser}
                githubConfigured={githubConfigured}
                onGitHubConnected={async () => {
                  await refreshGitHubStatus();
                  await refreshHub();
                }}
                onGitHubDisconnected={async () => {
                  setGithubUser(null);
                }}
                getAuthHeaders={getAuthHeaders}
                onOpenProject={(snapId) => {
                  if (snapshots.some((s) => s.id === snapId)) {
                    setActiveId(snapId);
                    setView('overview');
                  }
                }}
                onRefreshHub={refreshHub}
                onIngestSnapshot={handleIngestSnapshot}
                onClearCliCode={() => setPendingCliCode(null)}
              />
            )}

            {view === 'overview' && (
              <OverviewView
                snapshot={activeSnapshot}
                allSnapshots={snapshots}
                onSelectSnapshot={(s) => {
                  setActiveId(s.id);
                  setSelectedNode(null);
                }}
                onSelectNode={setSelectedNode}
                onNavigate={(next) => setView(next)}
                onSimulateRescan={() => handleSimulateRescan(true)}
                onOpenImport={() => setImportOpen(true)}
                getAuthHeaders={getAuthHeaders}
              />
            )}

            {view === 'graph' && (
              <DependencyScene3D
                snapshot={activeSnapshot}
                selectedNodeId={selectedNode?.id ?? null}
                onSelectNode={setSelectedNode}
              />
            )}

            {view === 'findings' && (
              <FindingsView snapshot={activeSnapshot} onSelectNode={setSelectedNode} />
            )}

            {view === 'compare' && (
              <CompareView
                snapshots={snapshots}
                activeSnapshot={activeSnapshot}
                onSimulateRescan={handleSimulateRescan}
              />
            )}

            {view === 'metrics' && <MetricsView />}

            {view === 'docs' && <DocsPage onOpenHub={() => setView('hub')} />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Live macOS-style Floating Pop-up Alert Banner */}
      <AnimatePresence>
        {toastAlert && alertSettings.popupAlertsEnabled && (
          <motion.div
            key={toastAlert.id}
            role="status"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            className="apple-card fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 rounded-[18px] border border-black/[0.1] bg-white p-4 shadow-[0_20px_50px_rgba(0,0,0,0.18)] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-80"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                <Bell className="h-3.5 w-3.5 text-[#0071E3]" />
                <span>{toastAlert.projectName}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastAlert(null)}
                aria-label="Dismiss notification"
                className="rounded-full p-0.5 text-[#86868B] hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs font-medium text-[#1D1D1F]">{toastAlert.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E73]">{toastAlert.message}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <NodeInspectorDrawer
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
        getAuthHeaders={getAuthHeaders}
      />

      <AskWidwayModal
        open={askOpen}
        onClose={() => setAskOpen(false)}
        snapshots={snapshots}
        activeSnapshot={activeSnapshot}
        getAuthHeaders={getAuthHeaders}
        onSelectNode={(node, snapshotId) => {
          setActiveId(snapshotId);
          setSelectedNode(node);
        }}
        onNavigateView={(next) => setView(next)}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onScanComplete={handleScanComplete}
      />

      <WatchyMascot
        context="studio"
        bottomOffsetPx={toastAlert && alertSettings.popupAlertsEnabled ? 116 : 0}
        onNavigate={navigatePublic}
        onSignIn={() => setScreen('login')}
      />
    </div>
  );
}
