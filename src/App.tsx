import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { SiteProvider, useSite } from './context/SiteContext';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { AboutSection } from './components/AboutSection';
import { ServicesSection } from './components/ServicesSection';
import { PortfolioSection } from './components/PortfolioSection';
import { WhyChoose } from './components/WhyChoose';
import { ProcessSection } from './components/ProcessSection';
import { Testimonials } from './components/Testimonials';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { AnnouncementBar } from './components/AnnouncementBar';
import { WhatsAppFab } from './components/WhatsAppFab';
import { Toaster } from './components/Toaster';
import { PrivacyPage, TermsPage, ProjectsPage, NotFoundPage } from './pages/Pages';
import { WatchAdsPage } from './pages/WatchAdsPage';
import { usePath } from './lib/router';
import { socialLinks } from './data/links';
import { DEFAULT_ADSENSE_CLIENT, DEFAULT_GA_ID } from './firebase';
import { initAnalytics, normalizeMeasurementId, trackEvent, trackPageView } from './lib/analytics';
import { initGoogleAdSense } from './lib/googleAds';

const AdminPanel = lazy(() => import('./components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel })));

function useSeo(path: string) {
  const { settings } = useSite();
  useEffect(() => {
    if (path !== '/') return;
    document.title = settings.seoTitle;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', settings.seoDescription);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', settings.seoTitle);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', settings.seoDescription);
    const ld = document.getElementById('ld-json');
    if (ld) {
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ProfessionalService',
        name: settings.companyName,
        description: settings.seoDescription,
        email: settings.email,
        telephone: settings.phone,
        areaServed: 'Worldwide',
        slogan: settings.motto,
        image: `${window.location.origin}/assets/emg-logo.webp`,
        url: window.location.origin,
        sameAs: socialLinks(settings).map((l) => l.href),
      });
    }
  }, [path, settings]);
}

function MainApp() {
  const { isAdminOpen, settings } = useSite();
  const path = usePath();
  useSeo(path);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactService, setContactService] = useState<string | undefined>();
  const lastTrackedRef = useRef<{ path: string; gaId: string } | null>(null);

  const gaId = normalizeMeasurementId(settings.googleAnalyticsId) || normalizeMeasurementId(DEFAULT_GA_ID);
  const adsenseClient = (settings.googleAdsenseClient || DEFAULT_ADSENSE_CLIENT || '').trim();

  useEffect(() => {
    const activeId = initAnalytics(gaId);
    if (!activeId) return;
    if (lastTrackedRef.current?.path === path && lastTrackedRef.current?.gaId === activeId) return;
    lastTrackedRef.current = { path, gaId: activeId };
    trackPageView(path, document.title);
  }, [path, gaId]);

  useEffect(() => {
    if (adsenseClient) initGoogleAdSense(adsenseClient);
  }, [adsenseClient]);

  const openContact = (service?: string) => {
    if (service) {
      trackEvent('service_select', { service_name: service });
    } else {
      trackEvent('cta_click', { location: path === '/projects' ? 'projects_page' : 'site' });
    }
    setContactService(service);
    setContactOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-black font-sans text-white antialiased">
      <a href="#main" className="sr-only z-[200] rounded bg-brand px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <div className="page-curtain" aria-hidden="true">
        <img src="/assets/emg-logo-dark.webp" alt="" width={160} height={153} className="logo-glow h-auto w-36" />
      </div>
      <AnnouncementBar />
      <Navbar />
      {path === '/' ? (
        <main id="main" className="flex-1">
          <Hero />
          <AboutSection />
          <ServicesSection onSelectService={openContact} />
          <PortfolioSection />
          <WhyChoose />
          <ProcessSection />
          <Testimonials />
          <ContactSection />
        </main>
      ) : path === '/projects' ? (
        <div id="main" className="flex-1">
          <ProjectsPage onStartProject={() => openContact()} />
        </div>
      ) : path === '/ads' ? (
        <div id="main" className="flex-1">
          <WatchAdsPage />
        </div>
      ) : path === '/privacy' ? (
        <div id="main" className="flex-1">
          <PrivacyPage />
        </div>
      ) : path === '/terms' ? (
        <div id="main" className="flex-1">
          <TermsPage />
        </div>
      ) : (
        <div id="main" className="flex-1">
          <NotFoundPage />
        </div>
      )}
      <Footer />
      <WhatsAppFab />
      <Suspense fallback={null}>
        {isAdminOpen && <AdminPanel />}
      </Suspense>
      {contactOpen && (
        <ContactSection
          isOpenModal
          initialService={contactService}
          onCloseModal={() => {
            setContactOpen(false);
            setContactService(undefined);
          }}
        />
      )}
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SiteProvider>
        <MainApp />
      </SiteProvider>
    </MotionConfig>
  );
}
