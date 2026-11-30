import firebaseConfig from '../../firebase-applet-config.json';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_DOMAINS_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

export interface ParsedFirebaseAuthError {
  code: string;
  title: string;
  message: string;
  isUnauthorizedDomain: boolean;
  currentHostname: string;
}

export function getCurrentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export function parseFirebaseAuthError(
  err: unknown,
  fallbackMessage = 'Authentication could not be completed. Please try again.'
): ParsedFirebaseAuthError {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  const combined = `${rawCode} ${rawMessage}`.toLowerCase();
  const hostname = getCurrentHostname();

  if (
    rawCode === 'auth/unauthorized-domain' ||
    combined.includes('auth/unauthorized-domain') ||
    combined.includes('unauthorized-domain')
  ) {
    return {
      code: 'auth/unauthorized-domain',
      title: 'Domain Authorization Required for Google Sign-In',
      message: hostname
        ? `This website domain (${hostname}) must be added to Firebase Console → Authentication → Settings → Authorized domains before Google Sign-In can work.`
        : 'This website domain must be added to Firebase Console → Authentication → Settings → Authorized domains before Google Sign-In can work.',
      isUnauthorizedDomain: true,
      currentHostname: hostname,
    };
  }

  if (rawCode === 'auth/popup-blocked' || combined.includes('auth/popup-blocked')) {
    return {
      code: 'auth/popup-blocked',
      title: 'Sign-In Popup Blocked',
      message:
        'Your browser blocked the Google Sign-In popup window. Please allow popups for this site and click again.',
      isUnauthorizedDomain: false,
      currentHostname: hostname,
    };
  }

  if (
    rawCode === 'auth/popup-closed-by-user' ||
    rawCode === 'auth/cancelled-popup-request' ||
    combined.includes('auth/popup-closed-by-user') ||
    combined.includes('auth/cancelled-popup-request')
  ) {
    return {
      code: 'auth/popup-closed-by-user',
      title: 'Sign-In Cancelled',
      message: 'The Google Sign-In popup was closed before completion. Click the button again to continue.',
      isUnauthorizedDomain: false,
      currentHostname: hostname,
    };
  }

  if (
    rawCode === 'auth/network-request-failed' ||
    combined.includes('auth/network-request-failed')
  ) {
    return {
      code: 'auth/network-request-failed',
      title: 'Network Connection Error',
      message: 'Unable to reach Google authentication servers. Check your internet connection and try again.',
      isUnauthorizedDomain: false,
      currentHostname: hostname,
    };
  }

  if (
    rawCode === 'auth/operation-not-allowed' ||
    combined.includes('auth/operation-not-allowed')
  ) {
    return {
      code: 'auth/operation-not-allowed',
      title: 'Google Provider Disabled',
      message: 'Google Sign-In is disabled in Firebase Console → Authentication → Sign-in method.',
      isUnauthorizedDomain: false,
      currentHostname: hostname,
    };
  }

  const cleaned = rawMessage
    .replace(/^Firebase:\s*Error\s*\(([^)]+)\)\.?/i, '$1:')
    .trim();

  return {
    code: rawCode || 'auth/unknown',
    title: 'Authentication Notice',
    message: cleaned || fallbackMessage,
    isUnauthorizedDomain: false,
    currentHostname: hostname,
  };
}
