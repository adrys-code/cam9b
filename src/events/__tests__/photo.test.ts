import { supabase } from '@/lib/supabase';
import { compressImage, pickPhotos } from '@/sortides/photos';

import { EventError } from '../api';
import { eventPhotoUrl, KEEP_PHOTO, pickEventPhoto, saveEventPhoto } from '../photo';

const upload = jest.fn();
const remove = jest.fn();
const createSignedUrl = jest.fn();
const eq = jest.fn();
const update = jest.fn(() => ({ eq }));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    storage: { from: jest.fn() },
  },
}));

jest.mock('@/sortides/photos', () => ({
  compressImage: jest.fn(),
  pickPhotos: jest.fn(),
}));

const storageFrom = supabase.storage.from as jest.Mock;
const from = supabase.from as jest.Mock;
const compress = compressImage as jest.Mock;
const photos = pickPhotos as jest.Mock;
const bytes = new ArrayBuffer(8);

beforeEach(() => {
  jest.clearAllMocks();
  storageFrom.mockReturnValue({ upload, remove, createSignedUrl });
  from.mockReturnValue({ update });
  upload.mockResolvedValue({ data: {}, error: null });
  remove.mockResolvedValue({ data: [], error: null });
  eq.mockResolvedValue({ error: null });
  compress.mockResolvedValue(bytes);
  jest.spyOn(Date, 'now').mockReturnValue(1700000000000);
});

afterEach(() => jest.restoreAllMocks());

describe('pickEventPhoto', () => {
  it('uses the crònica photo picker, one photo', async () => {
    photos.mockResolvedValue(['file:///foto.jpg']);
    await expect(pickEventPhoto()).resolves.toBe('file:///foto.jpg');
    expect(photos).toHaveBeenCalledWith(1);
  });
  it('null when cancelled', async () => {
    photos.mockResolvedValue([]);
    await expect(pickEventPhoto()).resolves.toBeNull();
  });
});

describe('saveEventPhoto', () => {
  it('does nothing to keep the photo', async () => {
    await saveEventPhoto('e1', KEEP_PHOTO, 'e1/old.jpg');
    expect(storageFrom).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it('compresses and uploads a new photo under the event folder, points the event at it, and deletes the old one', async () => {
    await saveEventPhoto('e1', { kind: 'set', uri: 'file:///foto.jpg' }, 'e1/old.jpg');
    expect(compress).toHaveBeenCalledWith('file:///foto.jpg');
    expect(storageFrom).toHaveBeenCalledWith('event-photos');
    expect(upload).toHaveBeenCalledWith('e1/1700000000000.jpg', bytes, { contentType: 'image/jpeg' });
    expect(from).toHaveBeenCalledWith('events');
    expect(update).toHaveBeenCalledWith({ photo_path: 'e1/1700000000000.jpg' });
    expect(eq).toHaveBeenCalledWith('id', 'e1');
    expect(remove).toHaveBeenCalledWith(['e1/old.jpg']);
    // The row points at the new file before the old one goes.
    expect(eq.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
  });

  it('a first photo deletes nothing', async () => {
    await saveEventPhoto('e1', { kind: 'set', uri: 'file:///foto.jpg' }, null);
    expect(upload).toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('clears the photo, then deletes its file', async () => {
    await saveEventPhoto('e1', { kind: 'remove' }, 'e1/old.jpg');
    expect(update).toHaveBeenCalledWith({ photo_path: null });
    expect(remove).toHaveBeenCalledWith(['e1/old.jpg']);
    expect(upload).not.toHaveBeenCalled();
  });

  it('removing when there is none does nothing', async () => {
    await saveEventPhoto('e1', { kind: 'remove' }, null);
    expect(from).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('a failed upload leaves the event as it was', async () => {
    upload.mockResolvedValue({ data: null, error: { message: 'too big' } });
    await expect(saveEventPhoto('e1', { kind: 'set', uri: 'file:///foto.jpg' }, 'e1/old.jpg')).rejects.toEqual(
      new EventError('events.form.photoUploadError'),
    );
    expect(from).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('a refused update deletes the new file and keeps the old one', async () => {
    eq.mockResolvedValue({ error: { message: 'new row violates row-level security' } });
    await expect(saveEventPhoto('e1', { kind: 'set', uri: 'file:///foto.jpg' }, 'e1/old.jpg')).rejects.toBeInstanceOf(EventError);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(['e1/1700000000000.jpg']);
  });
});

describe('eventPhotoUrl', () => {
  it('signs the path for an hour (the bucket is private)', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/x' }, error: null });
    await expect(eventPhotoUrl('e1/a.jpg')).resolves.toBe('https://signed/x');
    expect(storageFrom).toHaveBeenCalledWith('event-photos');
    expect(createSignedUrl).toHaveBeenCalledWith('e1/a.jpg', 3600);
  });
  it('null without a photo, or when the caller may not read it', async () => {
    await expect(eventPhotoUrl(null)).resolves.toBeNull();
    expect(createSignedUrl).not.toHaveBeenCalled();
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'Object not found' } });
    await expect(eventPhotoUrl('e2/a.jpg')).resolves.toBeNull();
  });
});
