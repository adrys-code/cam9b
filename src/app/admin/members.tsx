import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useNowYear } from '@/events/useNowYear';
import { ImportUsers } from '@/admin/ImportUsers';
import { exportFileName, listMembersForExport, membersCsv, membersReportHtml, saveCsv } from '@/admin/memberExport';
import type { AppRole } from '@/membership/adminMember';
import { getCatalogue, listMembersWithFees, type MemberWithFee } from '@/membership/fees';
import { getFormYear } from '@/membership/memberForm';
import { useLoader } from '@/lib/useLoader';
import { MemberCard } from '@/membership/MemberCard';
import { useViewportWidth } from '@/public/useWide';
import { space } from '@/theme/tokens';
import { openReport, pageFontFaces, shareReportPdf } from '@/treasury/report';
import { Screen } from '@/ui/Screen';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { CheckChip } from '@/ui/CheckChip';
import { SubTabs } from '@/ui/SubTabs';

type RoleTab = 'users' | 'members' | 'admins';
/** Who each tab lists: admins are socis too. */
const ROLES_OF: Record<RoleTab, AppRole[]> = { users: ['user'], members: ['member', 'admin'], admins: ['admin'] };
const TABS: RoleTab[] = ['users', 'members', 'admins'];
/** The export's groups: one role each (unlike the tabs, Socis there means just the socis). */
const EXPORT_ROLES: AppRole[] = ['user', 'member', 'admin'];
const LIST_OF: Record<AppRole, RoleTab> = { user: 'users', member: 'members', admin: 'admins' };

/**
 * /admin/members: every account in three tabs (Usuaris, Socis with the admins, Admins) and the
 * bulk sign-up from a CSV. Roles change on each person's page; fees are Tresoreria → Quotes.
 */
export default function MembersScreen() {
  const { t, i18n } = useTranslation();
  const year = useNowYear();
  const fetchMembers = useCallback(
    (): Promise<MemberWithFee[]> => (year === undefined ? Promise.resolve([]) : listMembersWithFees(year)),
    [year],
  );
  const { data: members, reload } = useLoader(fetchMembers);
  const [tab, setTab] = useState<RoleTab>('members');
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Who goes in the export (multi-choice): user, member, admin. Starts as the tab on screen. */
  const [exportRoles, setExportRoles] = useState<AppRole[]>([]);

  const counts = Object.fromEntries(TABS.map((k) => [k, members?.filter((m) => ROLES_OF[k].includes(m.role)).length ?? 0])) as Record<RoleTab, number>;
  const needle = normalize(query.trim());
  const shown = members?.filter((m) => ROLES_OF[tab].includes(m.role) && (!needle || normalize(`${m.full_name ?? ''} ${m.email}`).includes(needle)));
  /** Everyone with a ticked role, with every field the export needs (the search does not apply). */
  const exportRows = async () => {
    const year = await getFormYear();
    const [rows, catalogue] = await Promise.all([listMembersForExport(year), getCatalogue(year)]);
    return { rows: rows.filter((m) => exportRoles.includes(m.role)), catalogue };
  };
  const roleCount = (r: AppRole) => members?.filter((m) => m.role === r).length ?? 0;
  /** "Socis", "Socis i admins", "Usuaris, socis i admins": the PDF's title and the file name. */
  const listTitle = EXPORT_ROLES.filter((r) => exportRoles.includes(r))
    .map((r, i) => {
      const label = t(`admin.export.lists.${LIST_OF[r]}`);
      return i === 0 ? label : label.toLowerCase();
    })
    .reduce((acc, label, i, all) => (i === 0 ? label : `${acc}${i === all.length - 1 ? ` ${t('admin.export.and')} ` : ', '}${label}`), '');
  const toggleExport = () => {
    if (!exporting) setExportRoles(ROLES_OF[tab]);
    setExporting((v) => !v);
  };
  const toggleRole = (r: AppRole) => setExportRoles((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));

  const exportCsv = async () => {
    setExportError(null);
    if (!exportRoles.length) return;
    try {
      const { rows, catalogue } = await exportRows();
      const csv = membersCsv(rows, i18n.language === 'es' ? 'es' : 'ca', catalogue);
      await saveCsv(csv, exportFileName(listTitle, localToday(), 'csv'), Platform.OS);
    } catch {
      setExportError('admin.export.failed');
    }
  };

  const exportPdf = async () => {
    setExportError(null);
    if (!exportRoles.length) return;
    // Web: open the tab inside the click (popup blockers), fill it once the data is in.
    const tab = Platform.OS === 'web' ? window.open('', '_blank') : null;
    if (Platform.OS === 'web' && !tab) return setExportError('admin.export.blocked');
    try {
      const { rows, catalogue } = await exportRows();
      const base = { rows, catalogue, t, lang: i18n.language, title: listTitle, generatedOn: localToday() };
      if (Platform.OS === 'web') {
        openReport(membersReportHtml({ ...base, fontFaceCss: pageFontFaces(document) }), tab);
        return;
      }
      await shareReportPdf(membersReportHtml({ ...base, fontFaceCss: '', toolbar: false }), listTitle, {
        landscape: true,
        fileName: exportFileName(listTitle, localToday(), 'pdf'),
      });
    } catch {
      tab?.close();
      setExportError('admin.export.failed');
    }
  };

  const width = useViewportWidth();
  const columns = columnsFor(width);

  return (
    <Screen maxWidth={ADMIN_WIDTH}>
      <View style={styles.top}>
        <AdminTabs />
        <Title>{t('admin.membersTitle')}</Title>
        <View style={styles.row}>
          <Button
            label={t(importing ? 'admin.import.close' : 'admin.import.open')}
            variant="outline"
            compact
            onPress={() => setImporting((v) => !v)}
          />
          <Button
            label={t(exporting ? 'admin.export.close' : 'admin.export.open')}
            variant="outline"
            compact
            onPress={toggleExport}
          />
        </View>
        {exporting ? (
          <View style={styles.exportBox}>
            <MonoLabel size={11} tone="muted">
              {t('admin.export.who')}
            </MonoLabel>
            <View style={styles.row}>
              {EXPORT_ROLES.map((r) => (
                <CheckChip
                  key={r}
                  label={t('admin.export.group', { label: t(`admin.export.lists.${LIST_OF[r]}`), count: roleCount(r) })}
                  checked={exportRoles.includes(r)}
                  onPress={() => toggleRole(r)}
                />
              ))}
            </View>
            {exportRoles.length ? null : <Notice>{t('admin.export.none')}</Notice>}
            <MonoLabel size={11} tone="muted">
              {t('admin.export.format')}
            </MonoLabel>
            <View style={styles.row}>
              <Button label={t('admin.export.csv')} compact onPress={() => void exportCsv()} />
              <Button label={t('admin.export.pdf')} compact onPress={() => void exportPdf()} />
            </View>
          </View>
        ) : null}
        {exportError ? <Notice tone="error">{t(exportError)}</Notice> : null}
        {importing ? <ImportUsers onDone={reload} /> : null}
        <SubTabs label={t('admin.people.tabsLabel')} value={tab} onChange={setTab} tabs={TABS.map((k) => ({ value: k, label: t(`admin.people.${k}`, { count: counts[k] }) }))} />
        <TextField
          label={t('admin.search')}
          placeholder={t('admin.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {shown?.length === 0 ? <Notice>{t('admin.people.empty')}</Notice> : null}
      </View>
      <View style={styles.grid}>
        {shown?.map((m) => (
          <View key={m.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <MemberCard member={m} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

/** Today on this device, 'YYYY-MM-DD' (for the file name and the PDF's date). */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Same column as the other admin tabs (requests, material). */
const ADMIN_WIDTH = 720;
const GAP = space.sm + space.xs;
/** Smallest card that still fits the avatar, name and pill. */
const CARD_MIN = 150;
/** Screen side padding (space.lg each side). */
const SIDE = 2 * space.lg;

function contentWidth(width: number): number {
  return Math.min(width - SIDE, ADMIN_WIDTH);
}

/** 4 per row in the 720 px column, 3 on mid widths, 2 on phones (and before hydration, width 0). */
function columnsFor(width: number): number {
  return Math.min(4, Math.max(2, Math.floor((contentWidth(width) + GAP) / (CARD_MIN + GAP))));
}

/** Name or email contains the query, ignoring case and accents. */
function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const styles = StyleSheet.create({
  top: { gap: space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  exportBox: { gap: space.sm },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GAP / 2,
    rowGap: GAP,
  },
  cell: { paddingHorizontal: GAP / 2 },
});
