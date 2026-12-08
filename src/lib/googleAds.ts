declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
    google?: {
      ima?: {
        AdDisplayContainer: new (container: HTMLElement, video?: HTMLVideoElement) => {
          initialize: () => void;
          destroy: () => void;
        };
        AdsLoader: new (container: unknown) => {
          addEventListener: (event: string, handler: (e: unknown) => void, capture?: boolean) => void;
          requestAds: (request: unknown) => void;
          destroy: () => void;
        };
        AdsRequest: new () => {
          adTagUrl: string;
          linearAdSlotWidth: number;
          linearAdSlotHeight: number;
          nonLinearAdSlotWidth: number;
          nonLinearAdSlotHeight: number;
        };
        AdsManagerLoadedEvent: {
          Type: { ADS_MANAGER_LOADED: string };
        };
        AdErrorEvent: {
          Type: { AD_ERROR: string };
        };
        AdEvent: {
          Type: {
            CONTENT_PAUSE_REQUESTED: string;
            CONTENT_RESUME_REQUESTED: string;
            ALL_ADS_COMPLETED: string;
            STARTED: string;
            COMPLETE: string;
          };
        };
        ViewMode: {
          NORMAL: unknown;
        };
      };
    };
  }
}

const ADSENSE_CLIENT_PATTERN = /^(ca-)?pub-\d{10,20}$/i;
const ADSENSE_SLOT_PATTERN = /^\d{6,20}$/;

let loadedAdsenseClient: string | null = null;
let imaScriptPromise: Promise<void> | null = null;

export function normalizeAdsenseClient(raw?: string | null): string {
  const val = (raw || '').trim().toLowerCase();
  if (!val) return '';
  return val.startsWith('pub-') ? `ca-${val}` : val;
}

export function isValidAdsenseClient(raw?: string | null): boolean {
  return ADSENSE_CLIENT_PATTERN.test((raw || '').trim());
}

export function normalizeAdsenseSlot(raw?: string | null): string {
  return (raw || '').trim();
}

export function isValidAdsenseSlot(raw?: string | null): boolean {
  return ADSENSE_SLOT_PATTERN.test((raw || '').trim());
}

export function initGoogleAdSense(rawClient?: string | null): string | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const client = normalizeAdsenseClient(rawClient);
  if (!isValidAdsenseClient(client)) return null;

  if (loadedAdsenseClient === client) return client;

  try {
    const existing =
      document.querySelector(`script[data-adsense-client="${client}"]`) ||
      document.querySelector(`script[src*="client=${encodeURIComponent(client)}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      script.setAttribute('data-adsense-client', client);
      document.head.appendChild(script);
    }
    loadedAdsenseClient = client;
    return client;
  } catch {
    return null;
  }
}

export function loadGoogleImaSdk(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'));
  }
  if (window.google?.ima) return Promise.resolve();
  if (imaScriptPromise) return imaScriptPromise;

  imaScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[data-google-ima="true"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google IMA SDK.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://imasdk.googleapis.com/js/sdkloader/ima3.js';
    script.setAttribute('data-google-ima', 'true');
    script.onload = () => {
      if (window.google?.ima) resolve();
      else reject(new Error('Google IMA SDK unavailable.'));
    };
    script.onerror = () => {
      imaScriptPromise = null;
      reject(new Error('Could not load Google Ads video player. Check ad-blocker settings and try again.'));
    };
    document.head.appendChild(script);
  });

  return imaScriptPromise;
}
