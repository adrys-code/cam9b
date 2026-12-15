import { shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';

import { downloadIcs } from '../ics';

const mockFiles: { uri: string; content?: string; mimeType?: string; previewed?: boolean }[] = [];
let mockCanPreview = true;
let mockPreviewFails = false;
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    rec: (typeof mockFiles)[number];
    constructor(dir: { uri: string }, name: string) {
      this.uri = `${dir.uri}/${name}`;
      this.rec = { uri: this.uri };
      mockFiles.push(this.rec);
    }
    async write(content: string) {
      this.rec.content = content;
    }
    async canPreview({ mimeType }: { mimeType?: string } = {}) {
      this.rec.mimeType = mimeType;
      return mockCanPreview;
    }
    async preview({ mimeType }: { mimeType?: string } = {}) {
      if (mockPreviewFails) throw new Error('no viewer');
      this.rec.mimeType = mimeType;
      this.rec.previewed = true;
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } } };
});
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));

beforeEach(() => {
  mockFiles.length = 0;
  mockCanPreview = true;
  mockPreviewFails = false;
  (shareAsync as jest.Mock).mockClear();
  jest.replaceProperty(Platform, 'OS', 'android');
});

it('on the phone writes the .ics and hands it to the calendar app', async () => {
  await downloadIcs('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', 'pica-d-estats.ics');
  expect(mockFiles).toEqual([
    { uri: 'file:///cache/pica-d-estats.ics', content: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', mimeType: 'text/calendar', previewed: true },
  ]);
  expect(shareAsync).not.toHaveBeenCalled();
});

it('falls back to the share sheet when no app opens calendar files', async () => {
  mockCanPreview = false;
  await downloadIcs('X', 'a.ics');
  expect(shareAsync).toHaveBeenCalledWith('file:///cache/a.ics', expect.objectContaining({ mimeType: 'text/calendar' }));
});

it('falls back to the share sheet when the calendar app refuses it', async () => {
  mockPreviewFails = true;
  await downloadIcs('X', 'a.ics');
  expect(shareAsync).toHaveBeenCalledWith('file:///cache/a.ics', expect.objectContaining({ mimeType: 'text/calendar' }));
});
