import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { getMyFee } from '@/membership/fees';
import { MyFeeStatus } from '@/membership/MyFeeStatus';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/events/useNowYear', () => ({ useNowYear: () => 2026 }));
jest.mock('@/membership/fees', () => ({ ...jest.requireActual('@/membership/fees'), getMyFee: jest.fn() }));

const mockedGetMyFee = getMyFee as jest.Mock;

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

it('shows a paid fee with the year amount', async () => {
  mockedGetMyFee.mockResolvedValue({ year: 2026, paidOn: '2026-01-10', amountCents: 4000 });
  await render(<MyFeeStatus userId="u1" />);
  expect(await screen.findByText('Quota 2026 (40 €): pagada')).toBeTruthy();
  expect(mockedGetMyFee).toHaveBeenCalledWith('u1', 2026);
});

it('shows a pending fee without amount when the year has none', async () => {
  mockedGetMyFee.mockResolvedValue({ year: 2026, paidOn: null, amountCents: null });
  await render(<MyFeeStatus userId="u1" />);
  expect(await screen.findByText('Quota 2026: pendent')).toBeTruthy();
});
