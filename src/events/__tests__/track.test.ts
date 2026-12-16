import { colors, trackColors } from '@/theme/tokens';

import { cleanTrackUrls, isWikilocUrl, parseGpx, trackColorAt, trackNameOf, trackStoragePath, trackView, wikilocTitle, wikilocTrailId } from '../track';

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
  it('prefers the GPX line, then Wikiloc', () => {
    expect(trackView({ hasGpx: true, gpxPoints: 10, trackUrl: 'https://www.wikiloc.com/x-1' })).toBe('gpx');
    expect(trackView({ hasGpx: false, gpxPoints: 0, trackUrl: 'https://www.wikiloc.com/x-1' })).toBe('wikiloc');
  });
  it('keeps a download-only view for a GPX without a usable line', () => {
    expect(trackView({ hasGpx: true, gpxPoints: 1, trackUrl: null })).toBe('file');
    expect(trackView({ hasGpx: true, gpxPoints: 0, trackUrl: null })).toBe('file');
  });
  it('hides the section with nothing to show (never falls back to the place pins)', () => {
    expect(trackView({ hasGpx: false, gpxPoints: 0, trackUrl: null })).toBeNull();
  });
});

describe('trackStoragePath', () => {
  it('keeps the event folder and a safe name, with a suffix so two uploads never share a file', () => {
    expect(trackStoragePath('00000000-0000-0000-0000-0000000000a2', 'Pica d’Estats (pujada).GPX', 'k3x9a')).toBe(
      '00000000-0000-0000-0000-0000000000a2/Pica-d-Estats-pujada-k3x9a.gpx',
    );
    expect(trackStoragePath('e1', '.gpx', 'aa')).toBe('e1/track-aa.gpx');
  });
});

describe('trackNameOf', () => {
  it('is the file name without .gpx (the default name of a track)', () => {
    expect(trackNameOf('Pujada al Pica.gpx')).toBe('Pujada al Pica');
    expect(trackNameOf('e1/baixada.GPX')).toBe('baixada');
  });
});

describe('trackColorAt', () => {
  it('gives each track its own theme colour, starting with ink, and cycles past the palette', () => {
    expect(trackColorAt(0)).toBe(colors.ink);
    expect(new Set(trackColors).size).toBe(trackColors.length);
    expect(trackColors.length).toBeGreaterThanOrEqual(4);
    expect(trackColorAt(trackColors.length)).toBe(trackColorAt(0));
  });
});

describe('several Wikiloc links', () => {
  it('cleans the list: trimmed, no blanks, no repeats, in order', () => {
    expect(cleanTrackUrls([' https://ca.wikiloc.com/a-1 ', '', '  ', 'https://ca.wikiloc.com/b-2', 'https://ca.wikiloc.com/a-1'])).toEqual([
      'https://ca.wikiloc.com/a-1',
      'https://ca.wikiloc.com/b-2',
    ]);
  });

  it('names a link after its trail ("…/pica-d-estats-12345678" → "Pica d estats")', () => {
    expect(wikilocTitle('https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678')).toBe('Pica d estats');
    expect(wikilocTitle('https://www.wikiloc.com/wikiloc/view.do?id=123')).toBeNull();
    expect(wikilocTitle('not a url')).toBeNull();
  });
});
