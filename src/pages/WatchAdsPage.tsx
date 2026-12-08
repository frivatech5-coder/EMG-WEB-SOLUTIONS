import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ExternalLink, Play, RefreshCw, Tv } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { DEFAULT_ADSENSE_CLIENT, DEFAULT_ADSENSE_SLOT, DEFAULT_IMA_AD_TAG_URL } from '../firebase';
import {
  initGoogleAdSense,
  isValidAdsenseClient,
  isValidAdsenseSlot,
  loadGoogleImaSdk,
  normalizeAdsenseClient,
  normalizeAdsenseSlot,
} from '../lib/googleAds';
import { trackEvent } from '../lib/analytics';
import { navigate } from '../lib/router';

interface ImaAdsManager {
  init: (w: number, h: number, mode: unknown) => void;
  start: () => void;
  destroy: () => void;
  addEventListener: (event: string, handler: (e?: unknown) => void) => void;
}

const AdSenseUnit: React.FC<{ client: string; slot: string }> = ({ client, slot }) => {
  const insRef = useRef<HTMLModElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    initGoogleAdSense(client);
    const el = insRef.current;
    if (!el || el.dataset.adPushed === 'true' || el.getAttribute('data-adsbygoogle-status')) return;
    el.dataset.adPushed = 'true';
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      setFailed(true);
    }
  }, [client, slot]);

  return (
    <div className="rounded-2xl border border-white/10 bg-navy p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between text-xs font-mono uppercase tracking-wider text-muted">
        <span>Sponsored Display Ad</span>
        <span>Google AdSense</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-white/10 bg-black/60 p-3">
        <ins
          ref={insRef}
          className="adsbygoogle block min-h-[250px] w-full"
          data-ad-client={client}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
      {failed && (
        <p className="mt-3 text-xs text-muted">
          Ad unit could not load right now. If an ad blocker is active, pause it and reload to view ads.
        </p>
      )}
    </div>
  );
};

export const WatchAdsPage: React.FC = () => {
  const { settings, isAdmin, setIsAdminOpen, setActiveAdminTab } = useSite();

  const adsenseClient = normalizeAdsenseClient(settings.googleAdsenseClient || DEFAULT_ADSENSE_CLIENT);
  const adsenseSlot = normalizeAdsenseSlot(settings.googleAdsenseSlot || DEFAULT_ADSENSE_SLOT);
  const imaTagUrl = (settings.googleImaAdTagUrl || DEFAULT_IMA_AD_TAG_URL || '').trim();

  const hasAdsense = isValidAdsenseClient(adsenseClient);
  const hasAdsenseSlot = hasAdsense && isValidAdsenseSlot(adsenseSlot);
  const hasVideoTag = /^https:\/\//i.test(imaTagUrl);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const adContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const managerRef = useRef<ImaAdsManager | null>(null);

  const [playerState, setPlayerState] = useState<'idle' | 'loading' | 'playing' | 'completed' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [adsWatched, setAdsWatched] = useState(0);

  useEffect(() => {
    document.title = `Watch Ads | ${settings.companyName}`;
  }, [settings.companyName]);

  useEffect(() => {
    if (hasAdsense) initGoogleAdSense(adsenseClient);
  }, [hasAdsense, adsenseClient]);

  useEffect(() => {
    return () => {
      try {
        managerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors.
      }
      managerRef.current = null;
    };
  }, []);

  const startVideoAd = async () => {
    if (!hasVideoTag || !adContainerRef.current || !videoRef.current || !stageRef.current) return;
    setErrorMsg('');
    setPlayerState('loading');

    try {
      managerRef.current?.destroy();
    } catch {
      // Ignore prior instance cleanup.
    }
    managerRef.current = null;

    try {
      await loadGoogleImaSdk();
      const ima = window.google?.ima;
      if (!ima || !adContainerRef.current || !videoRef.current || !stageRef.current) {
        throw new Error('Google IMA player is unavailable.');
      }

      const rect = stageRef.current.getBoundingClientRect();
      const width = Math.max(300, Math.round(rect.width));
      const height = Math.max(180, Math.round(rect.height));

      const adDisplayContainer = new ima.AdDisplayContainer(adContainerRef.current, videoRef.current);
      adDisplayContainer.initialize();

      const adsLoader = new ima.AdsLoader(adDisplayContainer);

      adsLoader.addEventListener(
        ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,
        (loadedEvent: unknown) => {
          const ev = loadedEvent as { getAdsManager: (v: HTMLVideoElement) => ImaAdsManager };
          const adsManager = ev.getAdsManager(videoRef.current!);
          managerRef.current = adsManager;

          adsManager.addEventListener(ima.AdEvent.Type.STARTED, () => {
            setPlayerState('playing');
            trackEvent('ad_watch_start', { ad_provider: 'google_ima' });
          });

          adsManager.addEventListener(ima.AdEvent.Type.COMPLETE, () => {
            setAdsWatched((n) => n + 1);
            setPlayerState('completed');
            trackEvent('ad_watch_complete', { ad_provider: 'google_ima' });
          });

          adsManager.addEventListener(ima.AdEvent.Type.ALL_ADS_COMPLETED, () => {
            setPlayerState((prev) => (prev === 'playing' ? 'completed' : prev));
          });

          adsManager.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, (errEv: unknown) => {
            const msg = (errEv as { getError?: () => { getMessage?: () => string } })?.getError?.()?.getMessage?.();
            setErrorMsg(msg || 'No video ad was returned by the Google ad tag right now.');
            setPlayerState('error');
          });

          try {
            adsManager.init(width, height, ima.ViewMode.NORMAL);
            adsManager.start();
          } catch (e) {
            setErrorMsg((e as Error)?.message || 'Could not start video ad.');
            setPlayerState('error');
          }
        },
        false,
      );

      adsLoader.addEventListener(
        ima.AdErrorEvent.Type.AD_ERROR,
        (errEv: unknown) => {
          const msg = (errEv as { getError?: () => { getMessage?: () => string } })?.getError?.()?.getMessage?.();
          setErrorMsg(msg || 'Could not load video ad from Google.');
          setPlayerState('error');
        },
        false,
      );

      const adsRequest = new ima.AdsRequest();
      adsRequest.adTagUrl = imaTagUrl;
      adsRequest.linearAdSlotWidth = width;
      adsRequest.linearAdSlotHeight = height;
      adsRequest.nonLinearAdSlotWidth = width;
      adsRequest.nonLinearAdSlotHeight = Math.round(height / 3);
      adsLoader.requestAds(adsRequest);
    } catch (e) {
      setErrorMsg((e as Error)?.message || 'Could not initialize Google video ad player.');
      setPlayerState('error');
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-5 py-16 sm:px-8 sm:py-24">
      <a
        href="/"
        onClick={(e) => {
          e.preventDefault();
          navigate('/');
        }}
        className="mb-10 inline-flex items-center gap-2 text-sm text-muted hover:text-white"
      >
        <ArrowLeft size={16} /> Back to website
      </a>

      <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-brand">Sponsored by Google Ads</p>
          <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Watch Ads</h1>
          <p className="mt-4 text-lg text-muted">
            Support {settings.companyName} by viewing sponsored Google video and display advertisements.
          </p>
        </div>
        {adsWatched > 0 && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald/40 bg-emerald/10 px-4 py-2 text-sm font-medium text-emerald">
            <CheckCircle2 size={16} />
            <span>{adsWatched} ad{adsWatched === 1 ? '' : 's'} watched this session</span>
          </div>
        )}
      </div>

      <div className="mt-10 space-y-8">
        {hasVideoTag && (
          <section className="rounded-2xl border border-white/10 bg-navy p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Tv size={18} className="text-brand" />
                <h2 className="font-display text-xl font-semibold">Sponsored Video Ad</h2>
              </div>
              <button
                type="button"
                onClick={startVideoAd}
                disabled={playerState === 'loading' || playerState === 'playing'}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {playerState === 'completed' ? <RefreshCw size={16} /> : <Play size={16} fill="currentColor" />}
                {playerState === 'loading'
                  ? 'Loading Google Ad…'
                  : playerState === 'playing'
                    ? 'Playing Ad…'
                    : playerState === 'completed'
                      ? 'Watch Another Ad'
                      : 'Watch Video Ad'}
              </button>
            </div>

            <div ref={stageRef} className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
              <video ref={videoRef} playsInline className="h-full w-full object-contain" />
              <div ref={adContainerRef} className="absolute inset-0" />
              {playerState === 'idle' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
                  <button
                    type="button"
                    onClick={startVideoAd}
                    className="grid h-16 w-16 place-items-center rounded-full bg-brand text-white shadow-lg shadow-brand/40 transition-transform hover:scale-105"
                    aria-label="Play video ad"
                  >
                    <Play size={26} fill="currentColor" />
                  </button>
                  <p className="mt-4 text-sm text-muted">Click Play to start a Google video advertisement.</p>
                </div>
              )}
              {playerState === 'completed' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 p-6 text-center">
                  <CheckCircle2 size={44} className="text-emerald" />
                  <p className="mt-3 font-display text-xl font-semibold">Thank you for watching</p>
                  <button
                    type="button"
                    onClick={startVideoAd}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white"
                  >
                    <RefreshCw size={16} /> Watch Another Ad
                  </button>
                </div>
              )}
            </div>

            {playerState === 'error' && errorMsg && (
              <p role="alert" className="mt-4 rounded-xl border border-amber/40 bg-amber/10 p-3.5 text-sm text-amber">
                {errorMsg}
              </p>
            )}
          </section>
        )}

        {hasAdsenseSlot && <AdSenseUnit client={adsenseClient} slot={adsenseSlot} />}

        {hasAdsense && !hasAdsenseSlot && !hasVideoTag && (
          <div className="rounded-2xl border border-white/10 bg-navy p-6">
            <p className="font-display text-lg font-semibold">Google AdSense Auto Ads Active</p>
            <p className="mt-2 text-sm text-muted">
              Publisher ID <span className="font-mono text-white">{adsenseClient}</span> is active. Add an AdSense Display Slot ID or Google Video Ad Tag URL in Admin Settings to display dedicated ad units on this page.
            </p>
          </div>
        )}

        {!hasAdsense && !hasVideoTag && (
          <div className="rounded-2xl border border-white/10 bg-navy p-8 text-center">
            <Tv className="mx-auto text-brand" size={40} />
            <h2 className="mt-4 font-display text-2xl font-semibold">Google Ads Ready to Connect</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted">
              No Google AdSense Publisher ID or Google Video Ad Tag URL is configured yet. Once connected, live Google display and video ads appear right here.
            </p>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setActiveAdminTab('settings');
                  setIsAdminOpen(true);
                }}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white"
              >
                Configure Google Ads in Admin
              </button>
            ) : (
              <a
                href="https://adsense.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-muted transition-colors hover:border-white hover:text-white"
              >
                About Google Ads <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}

        <p className="text-xs text-muted">
          Ads displayed on this page are served by Google. Manage your ad personalization preferences anytime in{' '}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand underline"
          >
            Google Ad Settings
          </a>
          .
        </p>
      </div>
    </main>
  );
};
