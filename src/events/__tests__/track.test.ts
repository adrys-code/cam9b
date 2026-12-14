import { gpxFileName, isWikilocUrl, parseGpx, trackView, wikilocTrailId } from '../track';

const gpx = `<?xml version="1.0"?>
<gpx version="1.1" creator="test"><trk><name>Ruta</name><trkseg>
  <trkpt lat="42.2390" lon="1.7020"><ele>1800</ele></trkpt>
  <trkpt lon="1.7120" lat="42.2450"/>
  <trkpt lat='42.2500' lon='1.7200'></trkpt>
</trkseg></trk></gpx>`;

describe('parseGpx', () => {
  it('reads track points in order, whatever the attribute order or quotes', () => {
    const r = parseGpx(gpx);
    expect(r.points).toEqual([
      { lat: 42.239, lng: 1.702 },
      { lat: 42.245, lng: 1.712 },
      { lat: 42.25, lng: 1.72 },
    ]);
    expect(r.distanceKm).toBeGreaterThan(1.5);
    expect(r.distanceKm).toBeLessThan(2);
  });
  it('reads route points when there is no track', () => {
    expect(parseGpx('<gpx><rte><rtept lat="41" lon="2"/><rtept lat="41.01" lon="2"/></rte></gpx>').points).toHaveLength(2);
  });
  it('returns no points for an empty file', () => {
    expect(parseGpx('')).toEqual({ points: [], distanceKm: 0 });
    expect(parseGpx('<gpx></gpx>')).toEqual({ points: [], distanceKm: 0 });
  });
  it('skips malformed or out-of-range points', () => {
    const r = parseGpx('<gpx><trkpt lat="abc" lon="2"/><trkpt lat="95" lon="2"/><trkpt lat="41" lon="2"/><trkpt lon="3"/></gpx>');
    expect(r.points).toEqual([{ lat: 41, lng: 2 }]);
    expect(parseGpx('not xml at all <<<').points).toEqual([]);
  });
});

describe('Wikiloc links', () => {
  it('accepts https wikiloc.com and its language subdomains only', () => {
    expect(isWikilocUrl('https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678')).toBe(true);
    expect(isWikilocUrl('https://www.wikiloc.com/hiking-trails/x-1')).toBe(true);
    expect(isWikilocUrl('https://wikiloc.com/hiking-trails/x-1')).toBe(true);
    expect(isWikilocUrl('http://www.wikiloc.com/hiking-trails/x-1')).toBe(false);
    expect(isWikilocUrl('https://evilwikiloc.com/x')).toBe(false);
    expect(isWikilocUrl('https://wikiloc.com.evil.example/x')).toBe(false);
    expect(isWikilocUrl('nope')).toBe(false);
  });
  it('extracts the trail id from a trail URL', () => {
    expect(wikilocTrailId('https://ca.wikiloc.com/rutes-senderisme/pedraforca-per-la-canal-12345678')).toBe('12345678');
    expect(wikilocTrailId('https://www.wikiloc.com/hiking-trails/pica-d-estats-987654?utm=x#map')).toBe('987654');
    expect(wikilocTrailId('https://www.wikiloc.com/wikiloc/view.do?id=4455')).toBe('4455');
    expect(wikilocTrailId('https://www.wikiloc.com/wikiloc/user.do?id=12')).toBeNull();
    expect(wikilocTrailId('https://www.wikiloc.com/')).toBeNull();
    expect(wikilocTrailId('https://example.com/trail-123')).toBeNull();
  });
});

describe('trackView', () => {
  const pin = { lat: 41.4, lng: 2.1 };
  it('prefers the GPX line, then Wikiloc, then the pins', () => {
    expect(trackView({ hasGpx: true, gpxPoints: 10, trackUrl: 'https://www.wikiloc.com/x-1', pins: [pin] })).toBe('gpx');
    expect(trackView({ hasGpx: false, gpxPoints: 0, trackUrl: 'https://www.wikiloc.com/x-1', pins: [pin] })).toBe('wikiloc');
    expect(trackView({ hasGpx: false, gpxPoints: 0, trackUrl: null, pins: [pin] })).toBe('pins');
  });
  it('keeps a download-only view for a GPX without a usable line', () => {
    expect(trackView({ hasGpx: true, gpxPoints: 1, trackUrl: null, pins: [] })).toBe('file');
    expect(trackView({ hasGpx: true, gpxPoints: 0, trackUrl: null, pins: [pin] })).toBe('pins');
  });
  it('hides the section with nothing to show', () => {
    expect(trackView({ hasGpx: false, gpxPoints: 0, trackUrl: null, pins: [] })).toBeNull();
  });
});

describe('gpxFileName', () => {
  it('shows the stored file name', () => {
    expect(gpxFileName('00000000-0000-0000-0000-0000000000a2/pedraforca.gpx')).toBe('pedraforca.gpx');
    expect(gpxFileName(null)).toBeNull();
  });
});
