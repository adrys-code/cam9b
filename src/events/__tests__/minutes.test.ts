import * as DocumentPicker from 'expo-document-picker';

import { supabase } from '@/lib/supabase';
import { compressImage, pickPhotos } from '@/sortides/photos';

import { EventError } from '../api';
import { minutesUrl, pickMinutesFile, pickMinutesPhoto, removeMinutes, uploadMinutes } from '../minutes';

const upload = jest.fn();
const remove = jest.fn();
const createSignedUrl = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    storage: { from: jest.fn() },
  },
}));

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

jest.mock('@/sortides/photos', () => ({
  compressImage: jest.fn(),
  pickPhotos: jest.fn(),
}));

const rpc = supabase.rpc as jest.Mock;
const storageFrom = supabase.storage.from as jest.Mock;
const getDocumentAsync = DocumentPicker.getDocumentAsync as jest.Mock;
const compress = compressImage as jest.Mock;
const photos = pickPhotos as jest.Mock;
const pdfBytes = new ArrayBuffer(4);

beforeEach(() => {
  jest.clearAllMocks();
  storageFrom.mockReturnValue({ upload, remove, createSignedUrl });
  upload.mockResolvedValue({ data: {}, error: null });
  remove.mockResolvedValue({ data: [], error: null });
  jest.spyOn(Date, 'now').mockReturnValue(1700000000000);
  globalThis.fetch = jest.fn().mockResolvedValue({ arrayBuffer: () => Promise.resolve(pdfBytes) }) as jest.Mock;
});

afterEach(() => jest.restoreAllMocks());

describe('pickMinutesFile', () => {
  it('opens the document picker for a PDF or an image, without base64 on web', async () => {
    getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///acta.pdf', name: 'acta.pdf', mimeType: 'application/pdf', lastModified: 0 }],
    });
    expect(await pickMinutesFile()).toEqual({ uri: 'file:///acta.pdf', mimeType: 'application/pdf', file: undefined });
    expect(getDocumentAsync).toHaveBeenCalledWith(
      expect.objectContaining({ type: ['application/pdf', 'image/*'], base64: false, multiple: false }),
    );
  });

  it('returns null when cancelled', async () => {
    getDocumentAsync.mockResolvedValue({ canceled: true, assets: null });
    expect(await pickMinutesFile()).toBeNull();
  });
});

describe('pickMinutesPhoto', () => {
  it('reuses the report photo picker for one image', async () => {
    photos.mockResolvedValue(['file:///foto.heic']);
    expect(await pickMinutesPhoto()).toEqual({ uri: 'file:///foto.heic', mimeType: 'image/*' });
    expect(photos).toHaveBeenCalledWith(1);
  });

  it('returns null when no photo was picked', async () => {
    photos.mockResolvedValue([]);
    expect(await pickMinutesPhoto()).toBeNull();
  });
});

describe('uploadMinutes', () => {
  it('uploads a PDF under the meeting folder and sets it as the minutes file', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const path = await uploadMinutes('e1', { uri: 'file:///acta.pdf', mimeType: 'application/pdf' });
    expect(path).toBe('e1/1700000000000.pdf');
    expect(storageFrom).toHaveBeenCalledWith('minutes');
    expect(upload).toHaveBeenCalledWith('e1/1700000000000.pdf', pdfBytes, { contentType: 'application/pdf' });
    expect(rpc).toHaveBeenCalledWith('set_minutes_path', { p_event: 'e1', p_path: 'e1/1700000000000.pdf' });
    expect(compress).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('uploads the web File object as it is', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const file = { size: 3 } as unknown as Blob;
    await uploadMinutes('e1', { uri: 'blob:x', mimeType: 'application/pdf', file });
    expect(upload).toHaveBeenCalledWith('e1/1700000000000.pdf', file, { contentType: 'application/pdf' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('compresses a photo to JPEG before uploading it', async () => {
    const jpeg = new ArrayBuffer(8);
    compress.mockResolvedValue(jpeg);
    rpc.mockResolvedValue({ data: null, error: null });
    await uploadMinutes('e1', { uri: 'file:///foto.heic', mimeType: 'image/heic' });
    expect(compress).toHaveBeenCalledWith('file:///foto.heic', 2000);
    expect(upload).toHaveBeenCalledWith('e1/1700000000000.jpg', jpeg, { contentType: 'image/jpeg' });
  });

  it('removes the replaced file after setting the new one', async () => {
    rpc.mockResolvedValue({ data: 'e1/old.pdf', error: null });
    await uploadMinutes('e1', { uri: 'file:///acta.pdf', mimeType: 'application/pdf' });
    expect(remove).toHaveBeenCalledWith(['e1/old.pdf']);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
  });

  it('does not touch the minutes when the upload fails', async () => {
    upload.mockResolvedValue({ data: null, error: { message: 'new row violates row-level security policy' } });
    await expect(uploadMinutes('e1', { uri: 'file:///acta.pdf', mimeType: 'application/pdf' })).rejects.toEqual(
      new EventError('events.minutes.uploadError'),
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it('cleans up the upload when the minutes cannot be set', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not allowed' } });
    await expect(uploadMinutes('e1', { uri: 'file:///acta.pdf', mimeType: 'application/pdf' })).rejects.toEqual(
      new EventError('events.errors.notAllowed'),
    );
    expect(remove).toHaveBeenCalledWith(['e1/1700000000000.pdf']);
  });

  it('rejects other file types without uploading', async () => {
    await expect(uploadMinutes('e1', { uri: 'file:///a.docx', mimeType: 'application/msword' })).rejects.toEqual(
      new EventError('events.minutes.badType'),
    );
    expect(upload).not.toHaveBeenCalled();
  });
});

describe('removeMinutes', () => {
  it('clears the minutes file, then deletes the object', async () => {
    rpc.mockResolvedValue({ data: 'e1/old.pdf', error: null });
    await removeMinutes('e1');
    expect(rpc).toHaveBeenCalledWith('set_minutes_path', { p_event: 'e1', p_path: null });
    expect(remove).toHaveBeenCalledWith(['e1/old.pdf']);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
  });

  it('does nothing to storage when there was no file', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await removeMinutes('e1');
    expect(remove).not.toHaveBeenCalled();
  });

  it('explains when it is not allowed', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not allowed' } });
    await expect(removeMinutes('e1')).rejects.toEqual(new EventError('events.errors.notAllowed'));
  });
});

describe('minutesUrl', () => {
  it('signs the file for one hour', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://x/signed' }, error: null });
    expect(await minutesUrl('e1/a.pdf')).toBe('https://x/signed');
    expect(storageFrom).toHaveBeenCalledWith('minutes');
    expect(createSignedUrl).toHaveBeenCalledWith('e1/a.pdf', 3600);
  });

  it('returns null when it cannot be signed (not a member)', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'Object not found' } });
    expect(await minutesUrl('e1/a.pdf')).toBeNull();
  });
});
