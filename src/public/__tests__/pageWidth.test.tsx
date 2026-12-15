import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { TestEditProvider } from '@/sections/editContext';
import { valueOf } from '@/sections/model';
import { defaultsOf } from '@/sections/registry';
import { sections } from '@/theme/tokens';
import { useViewportWidth, useWide } from '../useWide';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1400, height: 900, scale: 1, fontScale: 1 }),
}));

function Width() {
  return <Text testID="w">{`${useViewportWidth()} ${useWide(1000) ? 'wide' : 'narrow'}`}</Text>;
}
const draft = { address: 'portada/vine' as const, value: valueOf(defaultsOf('portada/vine'), null) };

describe('with the section drawer open (it pushes the page on wide screens)', () => {
  it('lays the page out in the width left beside the drawer', async () => {
    await render(
      <TestEditProvider draft={draft}>
        <Width />
      </TestEditProvider>,
    );
    // 1400 - 460 = 940: narrower than the 1000 breakpoint.
    expect(screen.getByTestId('w')).toHaveTextContent(`${1400 - sections.drawerWidth} narrow`);
  });

  it('uses the whole window with no drawer open', async () => {
    await render(
      <TestEditProvider>
        <Width />
      </TestEditProvider>,
    );
    expect(screen.getByTestId('w')).toHaveTextContent('1400 wide');
  });
});
