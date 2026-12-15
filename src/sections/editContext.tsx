// Edit-mode state of the editable sections, without the auth/Supabase imports, so `Page` and the
// sections can read it anywhere (tests included). The provider is in ./EditProvider.
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { SectionValue } from './model';
import type { SectionAddress } from './registry';

export type Draft = { address: SectionAddress; value: SectionValue };

export type EditState = {
  /** Signed in as an admin: only then is any of the editing UI shown. */
  canEdit: boolean;
  editing: boolean;
  setEditing: (on: boolean) => void;
  /** The section whose drawer is open, and its unsaved value (the page previews it live). */
  draft: Draft | null;
  open: (draft: Draft) => void;
  /** A new value, or an update from the latest one (safe after an await). */
  change: (next: SectionValue | ((v: SectionValue) => SectionValue)) => void;
  close: () => void;
  /** Editable sections mounted on the current page (the bar only shows when there are some). */
  mounted: number;
  register: () => () => void;
};

export const noop = () => undefined;
/** Outside the provider (tests, native screens) nothing is editable. */
export const READ_ONLY: EditState = {
  canEdit: false,
  editing: false,
  setEditing: noop,
  draft: null,
  open: noop,
  change: noop,
  close: noop,
  mounted: 0,
  register: () => noop,
};

export const EditContext = createContext<EditState>(READ_ONLY);
export const useSectionEditing = () => useContext(EditContext);

/** Tests: an admin in edit mode, with a controllable draft. */
export function TestEditProvider({ children, editing = true, draft = null, open = noop }: { children: ReactNode; editing?: boolean; draft?: Draft | null; open?: (d: Draft) => void }) {
  const value = useMemo<EditState>(
    () => ({ ...READ_ONLY, canEdit: true, editing, draft, open, mounted: 1 }),
    [editing, draft, open],
  );
  return <EditContext.Provider value={value}>{children}</EditContext.Provider>;
}
