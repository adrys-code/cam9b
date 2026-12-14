import { useNow } from '@/lib/useNow';

import { madridYear } from './dates';

/** The current Madrid year on the client, or undefined while pre-rendering (see formatEventDate). */
export function useNowYear(): number | undefined {
  const now = useNow();
  return now === null ? undefined : madridYear(now);
}
