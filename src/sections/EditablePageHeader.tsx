import type { ReactNode } from 'react';
import { View } from 'react-native';

import { fonts } from '@/theme/tokens';
import { PageHeader } from '@/ui/PageTop';
import { SectionContainer } from '@/ui/Section';
import { EditableSection } from './EditableSection';
import { sidePhotos } from './model';
import { SectionBand, SectionParagraphs, SectionPhotos, textColor } from './parts';
import type { SectionAddress } from './registry';

/**
 * The title-only page top (`PageHeader`) as an editable section: label = eyebrow, title + accent =
 * the `page` headline, text = an intro under it. Another background turns it into a band; two
 * columns put the section's photos beside the title. `action` (a CTA) is not editable.
 */
export function EditablePageHeader({
  address,
  action,
  maxWidth,
  testID,
  last,
}: {
  address: SectionAddress;
  action?: (onInk: boolean) => ReactNode;
  maxWidth?: number;
  testID?: string;
  last?: boolean;
}) {
  return (
    <EditableSection address={address} last={last}>
      {(c) => {
        const photos = sidePhotos(c).length > 0;
        const header = (
          <PageHeader
            testID={testID}
            eyebrow={c.label || undefined}
            title={{ line1: c.title, line2: c.accent || undefined }}
            tone={c.tone}
            maxWidth={maxWidth}
            action={
              action || photos ? (
                <View style={{ flexShrink: 1, gap: 24, alignItems: 'flex-end', flexBasis: photos ? 360 : undefined, flexGrow: photos ? 1 : 0, maxWidth: photos ? 520 : undefined }}>
                  {photos ? <SectionPhotos c={c} /> : null}
                  {action ? action(c.tone === 'ink') : null}
                </View>
              ) : undefined
            }
          />
        );
        const intro =
          c.paragraphs.length > 0 ? (
            <SectionContainer innerStyle={{ gap: 12, paddingBottom: 32, ...(maxWidth ? { maxWidth } : null) }}>
              <SectionParagraphs c={c} style={{ fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: textColor(c.tone), maxWidth: 760 }} />
            </SectionContainer>
          ) : null;
        // Paper and no intro: exactly the PageHeader every list page had.
        if (c.bg === 'paper' && !intro) return header;
        return (
          <SectionBand c={c} testID="page-header-band" innerStyle={{ paddingHorizontal: 0, maxWidth: undefined }}>
            {header}
            {intro}
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}
