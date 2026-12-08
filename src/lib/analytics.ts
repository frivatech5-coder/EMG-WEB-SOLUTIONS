declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID_PATTERN = /^(G|GT|GTM)-[A-Z0-9]{4,20}$/i;

let configuredId: string | null = null;

export function normalizeMeasurementId(rawId?: string | null): string {
  return (rawId || '').trim().toUpperCase();
}

export function isValidMeasurementId(rawId?: string | null): boolean {
  return GA_ID_PATTERN.test(normalizeMeasurementId(rawId));
}

export function initAnalytics(rawId?: string | null): string | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const id = normalizeMeasurementId(rawId);
  if (!isValidMeasurementId(id)) {
    configuredId = null;
    return null;
  }

  if (configuredId === id) {
    return id;
  }

  try {
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
      window.gtag = function gtag() {
        // Google gtag.js requires the Arguments object pushed to dataLayer.
        window.dataLayer?.push(arguments);
      };
      window.gtag('js', new Date());
    }

    const isGtm = id.startsWith('GTM-');
    const existingScript =
      document.querySelector(`script[data-ga-id="${id}"]`) ||
      document.querySelector(`script[src*="id=${encodeURIComponent(id)}"]`);

    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src = isGtm
        ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`
        : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      script.setAttribute('data-ga-id', id);
      document.head.appendChild(script);
    }

    if (!isGtm) {
      window.gtag('config', id, { send_page_view: false });
    }
    configuredId = id;
    return id;
  } catch {
    return null;
  }
}

export function trackPageView(path: string, title?: string): void {
  if (!configuredId || typeof window === 'undefined' || !window.gtag) return;
  try {
    window.gtag('event', 'page_view', {
      page_path: path,
      page_location: window.location.href,
      page_title: title || document.title,
    });
  } catch {
    // Ignore analytics errors (e.g. blocked by privacy extensions).
  }
}

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>,
): void {
  if (!configuredId || typeof window === 'undefined' || !window.gtag) return;
  try {
    window.gtag('event', eventName, params);
  } catch {
    // Ignore analytics errors (e.g. blocked by privacy extensions).
  }
}
