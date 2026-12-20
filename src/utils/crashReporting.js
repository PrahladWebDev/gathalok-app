import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

// Crash reporting with Sentry. It switches on only when a DSN is set:
//   EXPO_PUBLIC_SENTRY_DSN=https://…@….ingest.sentry.io/…   (in .env or the EAS build env)
// With no DSN nothing is sent anywhere and every function here does nothing.
const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
export const crashReportingOn = !!DSN;

export function initCrashReporting() {
  if (!DSN) return;
  Sentry.init({
    dsn: DSN,
    release: `gathalok@${Constants.expoConfig?.version || 'dev'}`,
    enableAutoSessionTracking: true,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  });
}

export function reportError(error, extra) {
  if (!DSN) return;
  try { Sentry.captureException(error, extra ? { extra } : undefined); } catch { /* never crash while reporting */ }
}

export function setCrashUser(user) {
  if (!DSN) return;
  try { Sentry.setUser(user ? { id: user._id } : null); } catch { /* ignore */ }
}

export const wrapRoot = (Component) => (DSN ? Sentry.wrap(Component) : Component);
