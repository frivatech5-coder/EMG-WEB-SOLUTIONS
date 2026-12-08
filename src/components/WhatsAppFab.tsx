import React from 'react';
import { useSite } from '../context/SiteContext';
import { waLink } from '../lib/format';
import { trackEvent } from '../lib/analytics';

export const WhatsAppFab: React.FC = () => {
  const { settings } = useSite();
  return (
    <a
      href={waLink(settings.whatsapp || settings.phone)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      onClick={() => trackEvent('whatsapp_click', { location: 'floating_button' })}
      className="fixed bottom-5 right-4 z-40 h-14 w-14 overflow-hidden rounded-2xl shadow-xl shadow-black/50 transition-transform hover:scale-110 sm:bottom-6 sm:right-6"
    >
      <img
        src="/assets/aistudio/image_0135b7b0.png"
        alt="WhatsApp"
        className="h-full w-full object-cover"
      />
    </a>
  );
};
