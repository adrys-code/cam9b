import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { PlaceField } from '@/ui/PlaceField';

import { PLACE_KEYS, type PlaceName } from './places';
import type { EventFormValues } from './schema';

/** A PlaceField bound to the form's text field and its lat/lng pair (e.g. meetingPoint + meetingLat/meetingLng). */
export function PlaceFormField({ control, name, label, hint }: { control: Control<EventFormValues>; name: PlaceName; label: string; hint?: string }) {
  const { t } = useTranslation();
  const text = useController({ control, name });
  const lat = useController({ control, name: PLACE_KEYS[name].lat });
  const lng = useController({ control, name: PLACE_KEYS[name].lng });
  const message = text.fieldState.error?.message ?? lat.fieldState.error?.message ?? lng.fieldState.error?.message;
  return (
    <PlaceField
      label={t(label)}
      hint={hint ? t(hint) : undefined}
      value={{ text: (text.field.value as string) ?? '', lat: (lat.field.value as number | null) ?? null, lng: (lng.field.value as number | null) ?? null }}
      onChange={(v) => {
        text.field.onChange(v.text);
        lat.field.onChange(v.lat);
        lng.field.onChange(v.lng);
      }}
      onBlur={text.field.onBlur}
      error={message ? t(message) : undefined}
    />
  );
}
