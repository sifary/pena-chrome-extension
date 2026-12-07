/**
 * Pena Sensitive-Page Guard
 * Blocks automatic page-text archiving on banking, webmail, medical portals,
 * auth/checkout/password pages, and user-excluded domains.
 * Zero-build MV3 classic IIFE (attaches to window/self.PenaV2.SensitivePageGuard)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const BANKING_HOSTS = [
    'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citibank.com', 'citi.com',
    'hsbc.com', 'barclays.co.uk', 'barclays.com', 'paypal.com', 'stripe.com',
    'wise.com', 'revolut.com', 'venmo.com', 'fidelity.com', 'schwab.com',
    'vanguard.com', 'americanexpress.com', 'amex.com', 'discover.com', 'capitalone.com',
    'ing.com', 'monzo.com', 'starlingbank.com', 'dbs.com', 'ocbc.com', 'uob.com', 'maybank2u.com'
  ];

  const WEBMAIL_HOSTS = [
    'mail.google.com', 'outlook.live.com', 'outlook.office.com', 'outlook.office365.com',
    'mail.yahoo.com', 'mail.proton.me', 'proton.me', 'protonmail.com', 'fastmail.com',
    'mail.zoho.com', 'mail.aol.com', 'webmail.'
  ];

  const MEDICAL_PATTERNS = [
    'mychart', 'patientportal', 'healthportal', 'epichealth', 'cerner',
    'questdiagnostics', 'labcorp', 'followmyhealth', 'patient.info/portal'
  ];

  const AUTH_CHECKOUT_PATH_RE = /(?:^|\/)(?:login|log-in|signin|sign-in|signup|sign-up|auth|oauth|sso|checkout|billing|payment|payments|pay|banking|account\/security|settings\/security|reset-password|2fa|mfa)(?:\/|$|\?|\.)/i;
  const BANK_HOST_RE = /(?:^|\.)(?:bank|banking|onlinebank|ibanking|netbank|ebanking|creditunion|treasury)[.-]/i;

  function matchesDomain(hostname, domain) {
    const h = String(hostname || '').toLowerCase().replace(/^www\./, '');
    const d = String(domain || '').toLowerCase().replace(/^www\./, '').trim();
    if (!h || !d) return false;
    return h === d || h.endsWith(`.${d}`);
  }

  function evaluatePage(rawUrl, doc, userExcludedDomains = []) {
    let parsed;
    try {
      parsed = new URL(rawUrl || (typeof location !== 'undefined' ? location.href : ''));
    } catch (_) {
      return { sensitive: true, category: 'invalid', reason: 'Non-HTTP page cannot be archived' };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { sensitive: true, category: 'protocol', reason: 'Only http/https web pages can be archived' };
    }

    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    const fullLower = `${host}${pathname}`;

    for (const excl of (Array.isArray(userExcludedDomains) ? userExcludedDomains : [])) {
      if (matchesDomain(host, excl)) {
        return { sensitive: true, category: 'user-excluded', reason: `Domain "${excl}" is excluded in your archive settings` };
      }
    }

    if (BANKING_HOSTS.some((d) => matchesDomain(host, d)) || BANK_HOST_RE.test(host) || /banking/i.test(pathname)) {
      return { sensitive: true, category: 'banking', reason: 'Banking or financial site detected' };
    }

    if (WEBMAIL_HOSTS.some((d) => d.endsWith('.') ? host.startsWith(d) : matchesDomain(host, d)) ||
        (matchesDomain(host, 'icloud.com') && pathname.startsWith('/mail'))) {
      return { sensitive: true, category: 'webmail', reason: 'Private webmail inbox detected' };
    }

    if (MEDICAL_PATTERNS.some((pat) => fullLower.includes(pat))) {
      return { sensitive: true, category: 'medical', reason: 'Medical or patient portal detected' };
    }

    if (AUTH_CHECKOUT_PATH_RE.test(pathname)) {
      const isCheckout = /checkout|billing|payment|pay/i.test(pathname);
      return {
        sensitive: true,
        category: isCheckout ? 'checkout' : 'auth',
        reason: isCheckout ? 'Checkout or billing page detected' : 'Authentication or account security page detected'
      };
    }

    if (doc && typeof doc.querySelector === 'function') {
      try {
        const pwd = doc.querySelector('input[type="password"], input[autocomplete*="cc-number"], input[autocomplete*="cc-csc"]');
        if (pwd) {
          const style = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(pwd) : null;
          if (!style || (style.display !== 'none' && style.visibility !== 'hidden')) {
            return { sensitive: true, category: 'password', reason: 'Password or payment input detected on page' };
          }
        }
      } catch (_) {}
    }

    return { sensitive: false, category: null, reason: '' };
  }

  PenaV2.SensitivePageGuard = {
    evaluatePage,
    BANKING_HOSTS,
    WEBMAIL_HOSTS,
    MEDICAL_PATTERNS
  };
})(typeof window !== 'undefined' ? window : self);
