import { PublicHeader } from '@/public/PublicHeader';
import { Hero } from '@/public/Hero';
import {
  AboutSection,
  ActivitiesBand,
  ActivityTicker,
  CalendarPreview,
  InstagramGrid,
  JoinBand,
  LocationSection,
  TopStrip,
} from '@/public/HomeSections';
import { Page } from '@/ui/Screen';

// The top strip scrolls away; the header (index 1) sticks to the top.
export default function HomeScreen() {
  return (
    <Page footer="full" stickyHeaderIndices={[1]}>
      <TopStrip />
      <PublicHeader />
      <Hero />
      <ActivityTicker />
      <AboutSection />
      <ActivitiesBand />
      <CalendarPreview />
      <JoinBand />
      <InstagramGrid />
      <LocationSection />
    </Page>
  );
}
