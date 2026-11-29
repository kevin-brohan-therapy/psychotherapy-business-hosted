(() => {
  const panel = document.getElementById('ads-consent');
  const settings = document.getElementById('ads-settings');
  const preferenceKey = 'threshold-advertising-consent';
  const pendingKey = 'threshold-enquiry-conversion';
  const destination = panel.dataset.conversion;
  const tagId = /^AW-\d+\/[\w-]+$/.test(destination) ? destination.split('/')[0] : '';
  const tagPath = panel.dataset.tagPath;
  const tagUrl = tagPath
    ? (/^\/(?!\/)[\w/-]+$/.test(tagPath) && new URL(tagPath, location.origin))
    : new URL('https://www.googletagmanager.com/gtag/js');
  let tagLoaded = false;
  let openedFromSettings = false;

  function preference() {
    try {
      return localStorage.getItem(preferenceKey);
    } catch {
      return null;
    }
  }

  function consent() {
    const value = preference();
    return value?.startsWith('accept:') ? value : null;
  }

  function loadTag() {
    if (!consent() || !tagId || !tagUrl) return false;
    if (tagLoaded) return true;

    tagLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'default', {
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'denied',
      analytics_storage: 'denied'
    });
    window.gtag('js', new Date());
    window.gtag('config', tagId, { send_page_view: false, allow_enhanced_conversions: false });

    const script = document.createElement('script');
    tagUrl.searchParams.set('id', tagId);
    script.src = tagUrl.href;
    script.async = true;
    document.head.appendChild(script);
    return true;
  }

  window.enquiryAds = {
    consent,
    recordSuccess(consentAtSubmit) {
      if (!consentAtSubmit || consentAtSubmit !== consent() || !tagId || !tagUrl) return;
      try {
        sessionStorage.setItem(pendingKey, JSON.stringify({
          consent: consentAtSubmit,
          id: crypto.randomUUID()
        }));
      } catch {
        // Storage restrictions must not interrupt the successful enquiry redirect.
      }
    }
  };

  function setPanelOpen(open) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
  }

  settings.hidden = false;
  setPanelOpen(!preference());
  settings.addEventListener('click', () => {
    openedFromSettings = panel.hidden;
    setPanelOpen(openedFromSettings);
    if (openedFromSettings) panel.querySelector('button').focus();
  });
  panel.addEventListener('click', (event) => {
    const choice = event.target.dataset.adsChoice;
    if (!choice) return;
    try {
      localStorage.setItem(preferenceKey, choice === 'accept'
        ? consent() || 'accept:' + crypto.randomUUID()
        : 'reject');
    } catch {
      // Without a saved opt-in, tracking stays off.
    }
    setPanelOpen(false);
    if (openedFromSettings) settings.focus();
    openedFromSettings = false;
    syncConsent();
  });

  function syncConsent() {
    if (consent()) {
      loadTag();
    } else if (tagLoaded) {
      // End the lifetime of the already-running vendor script.
      location.reload();
    }
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== preferenceKey && event.key !== null) return;
    setPanelOpen(!preference());
    syncConsent();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) syncConsent();
  });

  if (panel.hasAttribute('data-thank-you')) {
    try {
      const pending = JSON.parse(sessionStorage.getItem(pendingKey));
      sessionStorage.removeItem(pendingKey);
      if (pending?.id && pending.consent === consent() && loadTag()) {
        window.gtag('event', 'conversion', { send_to: destination, transaction_id: pending.id });
      }
    } catch {
      // The thank-you page still renders when storage is unavailable.
    }
  }
  syncConsent();
})();