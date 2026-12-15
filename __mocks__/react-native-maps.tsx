// Jest stand-in for react-native-maps (native module, no renderer in tests): host Views that keep
// every prop, so tests read `coordinate`, `coordinates`, `onPress`... and fire them.
import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { View } from 'react-native';

type Props = Record<string, unknown> & { children?: ReactNode };

export const mapHandle = {
  animateToRegion: jest.fn(),
  animateCamera: jest.fn(),
  getCamera: jest.fn(() => Promise.resolve({ center: { latitude: 0, longitude: 0 }, zoom: 13, heading: 0, pitch: 0 })),
};

const MapView = forwardRef<typeof mapHandle, Props>(function MapView(props, ref) {
  useImperativeHandle(ref, () => mapHandle);
  return <View testID="rn-map" {...props} />;
});

export default MapView;
export const PROVIDER_GOOGLE = 'google';
export const PROVIDER_DEFAULT = undefined;
export const Marker = (props: Props) => <View testID="rn-marker" {...props} />;
export const Polyline = (props: Props) => <View testID="rn-polyline" {...props} />;
