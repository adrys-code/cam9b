import { supabase } from '@/lib/supabase';

import type { HeaderError, ImportResult } from '../../supabase/functions/_shared/userImport';
import { MembershipError } from './api';

export type { ImportResult } from '../../supabase/functions/_shared/userImport';
export type ImportResponse = { headerError?: HeaderError; results: (ImportResult & { emailSent?: boolean })[] };

async function call(csv: string, dryRun: boolean): Promise<ImportResponse> {
  const { data, error } = await supabase.functions.invoke('admin-import-users', { body: { csv, dryRun } });
  if (error || !data) throw new MembershipError('common.error');
  return data as ImportResponse;
}

/** What would happen to each line (new, already has an account, invalid): nothing is created. */
export const previewImport = (csv: string) => call(csv, true);

/** Signs up the new lines with their role and sends each one a welcome email (one at a time). */
export const runImport = (csv: string) => call(csv, false);
