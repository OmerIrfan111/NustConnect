/**
 * Upload storage shared by every module.
 *
 * Multer always writes the incoming file to `config.uploadDir/<folder>/` first. Then:
 *  - Without CLOUDINARY_URL (development, tests) the file stays there and is served from `/uploads/<folder>/<name>`.
 *  - With CLOUDINARY_URL (production) the file is sent to Cloudinary, the local copy is deleted, and the stored URL is
 *    Cloudinary's https URL. Free hosts such as Render wipe the local disk on every restart, so this keeps photos alive.
 *
 * Uses Cloudinary's REST API directly (signed upload / destroy), so there is no extra dependency.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('./config');
const { HttpError } = require('./errors');

const ROOT_FOLDER = 'nustconnect';

/** Parse `cloudinary://<api_key>:<api_secret>@<cloud_name>`; null when unset or malformed. */
function parseCloudinaryUrl(value) {
  if (!value) return null;
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(value.trim());
  return m ? { apiKey: m[1], apiSecret: m[2], cloudName: m[3] } : null;
}

const cloud = () => parseCloudinaryUrl(config.cloudinaryUrl);

function sign(params, apiSecret) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

async function cloudinaryCall(c, action, params, file) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signed = { ...params, timestamp };
  const form = new FormData();
  for (const [k, v] of Object.entries(signed)) form.append(k, String(v));
  form.append('api_key', c.apiKey);
  form.append('signature', sign(signed, c.apiSecret));
  if (file) form.append('file', new Blob([await fs.promises.readFile(file.path)], { type: file.mimetype }));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/image/${action}`, { method: 'POST', body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Cloudinary ${action} failed (${res.status})`);
  return body;
}

const unlinkQuietly = (p) => fs.promises.unlink(p).catch(() => {});

/** Delete multer temp files (e.g. after a validation error). */
function discardFiles(files) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  return Promise.all(list.filter((f) => f?.path).map((f) => unlinkQuietly(f.path)));
}

/**
 * Turn one multer file into the URL to store in the database.
 * @param {object} file multer file (diskStorage, saved under uploadDir/<folder>)
 * @param {string} folder e.g. 'marketplace'
 */
async function saveUpload(file, folder) {
  const c = cloud();
  if (!c) return `/uploads/${folder}/${file.filename}`;
  try {
    const publicId = path.parse(file.filename).name;
    const out = await cloudinaryCall(c, 'upload', { folder: `${ROOT_FOLDER}/${folder}`, public_id: publicId }, file);
    return out.secure_url;
  } catch (err) {
    console.error(`[storage] upload failed: ${err.message}`);
    throw new HttpError(502, 'Image upload failed. Please try again.');
  } finally {
    await unlinkQuietly(file.path);
  }
}

/** saveUpload for several files; on failure removes whatever was already stored. */
async function saveUploads(files, folder) {
  const list = Array.isArray(files) ? files : [];
  const urls = [];
  try {
    for (const f of list) urls.push(await saveUpload(f, folder));
    return urls;
  } catch (err) {
    await discardFiles(list);
    urls.forEach((u) => removeUpload(u));
    throw err;
  }
}

/** Best-effort delete of a stored upload URL (local `/uploads/...` path or a Cloudinary URL of our cloud). */
async function removeUpload(url) {
  if (!url || typeof url !== 'string') return;
  if (url.startsWith('/uploads/')) {
    const [, , folder, name] = url.split('/');
    if (folder && name) await unlinkQuietly(path.join(config.uploadDir, path.basename(folder), path.basename(name)));
    return;
  }
  const c = cloud();
  const prefix = c && `https://res.cloudinary.com/${c.cloudName}/image/upload/`;
  if (!prefix || !url.startsWith(prefix)) return;
  const publicId = url
    .slice(prefix.length)
    .replace(/^v\d+\//, '')
    .replace(/\.[a-z0-9]+$/i, '');
  if (!publicId.startsWith(`${ROOT_FOLDER}/`)) return;
  await cloudinaryCall(c, 'destroy', { public_id: publicId }).catch((err) =>
    console.warn(`[storage] could not delete ${publicId}: ${err.message}`),
  );
}

module.exports = { saveUpload, saveUploads, removeUpload, discardFiles, parseCloudinaryUrl };
