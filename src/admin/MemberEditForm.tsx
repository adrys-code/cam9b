import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { updateMemberProfile, type AdminMember, type AppRole } from '@/membership/adminMember';
import { MembershipError } from '@/membership/api';
import { profileDefaults, ProfileFields } from '@/profile/ProfileFields';
import { profileSchema, type ProfileInput } from '@/profile/schema';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Notice } from '@/ui/Text';

const ROLES: readonly AppRole[] = ['user', 'member', 'admin'];

/**
 * The admin's edit form for one member: the same fields the member edits on their profile, plus
 * the role. The parent shows the success notice and reloads. Mount it once the member has loaded (keyed by id) so the defaults are the stored row.
 */
export function MemberEditForm({ member, onSaved }: { member: AdminMember; onSaved: (role: AppRole) => void }) {
  const { t } = useTranslation();
  const [role, setRole] = useState<AppRole>(member.role);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: profileDefaults(member),
  });

  const onSubmit = handleSubmit(async (v) => {
    setErrorKey(null);
    try {
      await updateMemberProfile(member.id, v, role);
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
      return;
    }
    onSaved(role);
  });

  return (
    <View style={{ gap: space.md }}>
      <ProfileFields control={control} federatedLabel={t('admin.federated')} />
      <SegmentedChoice
        label={t('admin.member.role')}
        value={role}
        onChange={setRole}
        options={ROLES.map((r) => ({ value: r, label: t(`profile.roles.${r}`) }))}
      />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('common.save')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </View>
  );
}
