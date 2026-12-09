const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const config = require('./config');
const { saveUpload, saveUploads, removeUpload, parseCloudinaryUrl } = require('./storage');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-storage-'));
const original = { uploadDir: config.uploadDir, cloudinaryUrl: config.cloudinaryUrl };

function makeFile(folder, name = 'abc123.png') {
  const dir = path.join(config.uploadDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, name);
  fs.writeFileSync(p, 'img');
  return { path: p, filename: name, mimetype: 'image/png' };
}

beforeEach(() => {
  config.uploadDir = tmpRoot;
  config.cloudinaryUrl = '';
});

afterAll(() => {
  Object.assign(config, original);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

afterEach(() => jest.restoreAllMocks());

test('parseCloudinaryUrl reads key, secret and cloud name', () => {
  expect(parseCloudinaryUrl('cloudinary://key1:sec2@mycloud')).toEqual({ apiKey: 'key1', apiSecret: 'sec2', cloudName: 'mycloud' });
  expect(parseCloudinaryUrl('')).toBeNull();
  expect(parseCloudinaryUrl('https://nope')).toBeNull();
});

test('without Cloudinary, files stay on disk and are served from /uploads', async () => {
  const file = makeFile('marketplace');
  expect(await saveUpload(file, 'marketplace')).toBe('/uploads/marketplace/abc123.png');
  expect(fs.existsSync(file.path)).toBe(true);

  await removeUpload('/uploads/marketplace/abc123.png');
  expect(fs.existsSync(file.path)).toBe(false);
});

test('removeUpload never leaves the upload folder', async () => {
  const outside = path.join(tmpRoot, '..', 'nc-storage-outside.txt');
  fs.writeFileSync(outside, 'keep');
  await removeUpload('/uploads/../../nc-storage-outside.txt');
  expect(fs.existsSync(outside)).toBe(true);
  fs.unlinkSync(outside);
});

test('with Cloudinary, files are uploaded, the local copy deleted, and the https URL returned', async () => {
  config.cloudinaryUrl = 'cloudinary://k:s@demo';
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/nustconnect/lostfound/abc123.png' }),
  });
  const file = makeFile('lostfound');

  const url = await saveUpload(file, 'lostfound');

  expect(url).toBe('https://res.cloudinary.com/demo/image/upload/v1/nustconnect/lostfound/abc123.png');
  expect(fs.existsSync(file.path)).toBe(false);
  const [endpoint, init] = fetchMock.mock.calls[0];
  expect(endpoint).toBe('https://api.cloudinary.com/v1_1/demo/image/upload');
  expect(init.body.get('folder')).toBe('nustconnect/lostfound');
  expect(init.body.get('public_id')).toBe('abc123');
  expect(init.body.get('signature')).toMatch(/^[a-f0-9]{40}$/);
});

test('a failed Cloudinary upload becomes a 502 and cleans up temp files', async () => {
  config.cloudinaryUrl = 'cloudinary://k:s@demo';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) });
  const a = makeFile('marketplace', 'a.png');
  const b = makeFile('marketplace', 'b.png');

  await expect(saveUploads([a, b], 'marketplace')).rejects.toMatchObject({ status: 502 });
  expect(fs.existsSync(a.path)).toBe(false);
  expect(fs.existsSync(b.path)).toBe(false);
});

test('removeUpload destroys only our own Cloudinary images', async () => {
  config.cloudinaryUrl = 'cloudinary://k:s@demo';
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ result: 'ok' }) });

  await removeUpload('https://res.cloudinary.com/demo/image/upload/v17/nustconnect/avatars/xyz.webp');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('https://api.cloudinary.com/v1_1/demo/image/destroy');
  expect(fetchMock.mock.calls[0][1].body.get('public_id')).toBe('nustconnect/avatars/xyz');

  await removeUpload('https://res.cloudinary.com/other/image/upload/v1/nustconnect/a.png');
  await removeUpload('https://example.com/a.png');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
