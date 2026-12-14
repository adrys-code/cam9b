import { useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { Hero } from '@/public/Hero';
import { AboutSection, ActivitiesBand, CalendarPreview, LocationSection, PublicFooter } from '@/public/HomeSections';
import { SortidesPreview } from '@/sortides/SortidesPreview';
import { colors } from '@/theme/tokens';

export default function HomeScreen() {
  const scroll = useRef<ScrollViewInstance>(null);
  const calendarY = useRef(0);
  return (
    <ScrollView ref={scroll} style={{ backgroundColor: colors.bg }}>
      <Hero onOutings={() => scroll.current?.scrollTo({ y: calendarY.current, animated: true })} />
      <AboutSection />
      <ActivitiesBand />
      <View onLayout={(e) => (calendarY.current = e.nativeEvent.layout.y)}>
        <CalendarPreview />
      </View>
      <SortidesPreview />
      <LocationSection />
      <PublicFooter />
    </ScrollView>
  );
}
