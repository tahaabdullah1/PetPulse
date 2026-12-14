import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

const BASE_URL = (import.meta.env.VITE_CHATWOOT_BASE_URL || '').replace(/\/+$/, '');
const WEBSITE_TOKEN = import.meta.env.VITE_CHATWOOT_WEBSITE_TOKEN || '';

/**
 * Optional Chatwoot website live-chat widget.
 *
 * Loads only when both VITE_CHATWOOT_BASE_URL and
 * VITE_CHATWOOT_WEBSITE_TOKEN are set at build time (Vercel env vars).
 * With either missing this renders nothing and loads no script, so local
 * development and deployments without Chatwoot are unaffected.
 *
 * When a PetPulse user is logged in, their name/email are passed to
 * Chatwoot so clinic staff see who they are talking to.
 */
export function ChatwootWidget() {
  const { user } = useAuth();
  const identifiedUserId = useRef(null);

  // Load the Chatwoot SDK once.
  useEffect(() => {
    if (!BASE_URL || !WEBSITE_TOKEN) return;
    if (window.__petpulseChatwootLoading) return;
    window.__petpulseChatwootLoading = true;

    window.chatwootSettings = {
      hideMessageBubble: false,
      position: 'right',
      locale: 'en',
      type: 'standard',
    };

    const script = document.createElement('script');
    script.src = `${BASE_URL}/packs/js/sdk.js`;
    script.async = true;
    script.onload = () => {
      try {
        window.chatwootSDK?.run({ websiteToken: WEBSITE_TOKEN, baseUrl: BASE_URL });
      } catch (err) {
        console.warn('Chatwoot widget failed to start:', err);
      }
    };
    script.onerror = () => {
      console.warn('Chatwoot widget script could not be loaded.');
      window.__petpulseChatwootLoading = false;
    };
    document.body.appendChild(script);
  }, []);

  // Keep Chatwoot identity in sync with the PetPulse session.
  useEffect(() => {
    if (!BASE_URL || !WEBSITE_TOKEN) return;

    const applyIdentity = () => {
      if (!window.$chatwoot) return;
      try {
        if (user) {
          if (identifiedUserId.current !== user.id) {
            window.$chatwoot.setUser(String(user.id), {
              name: user.name || undefined,
              email: user.email || undefined,
              phone_number: user.phone || undefined,
            });
            identifiedUserId.current = user.id;
          }
        } else if (identifiedUserId.current) {
          window.$chatwoot.reset();
          identifiedUserId.current = null;
        }
      } catch (err) {
        console.warn('Chatwoot identity update failed:', err);
      }
    };

    applyIdentity();
    window.addEventListener('chatwoot:ready', applyIdentity);
    return () => window.removeEventListener('chatwoot:ready', applyIdentity);
  }, [user]);

  return null;
}
