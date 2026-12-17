import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { afterHydration } from '@/lib/startup';
import { EditContext, noop, READ_ONLY, type Draft, type EditState } from './editContext';
import type { SectionValue } from './model';
import { isSectionPage } from './registry';
import { startSections } from './store';

export { TestEditProvider, useSectionEditing, type Draft } from './editContext';

/**
 * Loads the saved sections once hydrated (cache first, then the table) and holds the admin's
 * edit mode. Lives in the root layout, inside AuthProvider.
 */
export function SectionsProvider({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  const canEdit = role === 'admin';
  const [editing, setEditingState] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [mounted, setMounted] = useState<Record<string, number>>({});

  useEffect(() => {
    // Not during hydration: text changing mid-hydration makes React drop the pre-rendered page.
    afterHydration(Platform.OS, () => {
      startSections().catch(noop);
    });
  }, []);

  const setEditing = useCallback((on: boolean) => {
    setEditingState(on);
    if (!on) setDraft(null);
  }, []);
  const change = useCallback(
    (next: SectionValue | ((v: SectionValue) => SectionValue)) =>
      setDraft((d) => (d ? { ...d, value: typeof next === 'function' ? next(d.value) : next } : d)),
    [],
  );
  const close = useCallback(() => setDraft(null), []);
  const register = useCallback((path: string) => {
    setMounted((m) => ({ ...m, [path]: (m[path] ?? 0) + 1 }));
    return () => setMounted((m) => ({ ...m, [path]: (m[path] ?? 1) - 1 }));
  }, []);
  // Known from the route itself, so the bar is there from the first paint instead of popping in
  // (and pushing the page down) once the page's sections have mounted; `mounted` still covers any
  // page that renders editable sections without a registry page of its own.
  const hasSections = useCallback((path: string) => isSectionPage(path) || (mounted[path] ?? 0) > 0, [mounted]);

  const value = useMemo<EditState>(
    () =>
      canEdit
        ? { canEdit, editing, setEditing, draft, open: setDraft, change, close, hasSections, register }
        : { ...READ_ONLY, register },
    [canEdit, editing, setEditing, draft, change, close, hasSections, register],
  );
  return <EditContext.Provider value={value}>{children}</EditContext.Provider>;
}
