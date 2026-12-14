import { renderToString } from 'react-dom/server';
import { Text } from 'react-native';

import { useWide } from '../useWide';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1400, height: 900, scale: 1, fontScale: 1 }),
}));

function Probe() {
  return <Text>{useWide() ? 'wide' : 'narrow'}</Text>;
}

it('pre-renders and hydrates as narrow, like the static export (no window there)', () => {
  expect(renderToString(<Probe />)).toContain('narrow');
});
