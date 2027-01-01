import { track } from '@vercel/analytics';

const MAX_STRING_LENGTH = 200;

export function trackEvent(
  name: string,
  props?: Record<string, string | number | boolean>
): void {
  try {
    const safeName = String(name).slice(0, MAX_STRING_LENGTH);
    if (!props) {
      track(safeName);
      return;
    }

    const sanitized: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(props)) {
      if (typeof value === 'string') {
        sanitized[key] = value.slice(0, MAX_STRING_LENGTH);
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        sanitized[key] = value;
      } else if (typeof value === 'boolean') {
        sanitized[key] = value;
      }
    }

    track(safeName, sanitized);
  } catch {
    // Analytics must never break user interactions.
  }
}
