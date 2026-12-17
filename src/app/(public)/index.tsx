import { PublicHeader } from '@/public/PublicHeader';
import { Hero } from '@/public/Hero';
import {
  AboutSection,
  ActivityTicker,
  CalendarPreview,
  InstagramGrid,
  JoinBand,
  LocationSection,
  TopStrip,
} from '@/public/HomeSections';
import { NeighbourhoodSection, SectionsShowcase } from '@/public/ClubSections';
import { useHashScroll } from '@/public/hashScroll';
import { Page } from '@/ui/Screen';

// The top strip scrolls away; the header (index 1) sticks to the top.
export default function HomeScreen() {
  // «On som» from another page (/#on-som): land on it once the page has grown.
  useHashScroll();
  return (
    <Page stickyHeaderIndices={[1]}>
      <TopStrip />
      <PublicHeader />
      <Hero />
      <ActivityTicker />
      <AboutSection />
      <SectionsShowcase />
      <CalendarPreview />
      <NeighbourhoodSection />
      <JoinBand />
      <InstagramGrid />
      <LocationSection />
    </Page>
  );
}
