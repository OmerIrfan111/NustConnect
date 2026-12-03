const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const mongoose = require('mongoose');
const config = require('../../../core/config');
const { HttpError } = require('../../../core/errors');
const Item = require('../models/Item');
const { validateItem, validateStatus, buildItemQuery } = require('../validation');
const { notifyUser } = require('../notifyHelper');

const UPLOAD_DIR = path.join(config.uploadDir, 'marketplace');
const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const MAX_FILES = 3;
const MAX_BYTES = (config.maxUploadMb || 5) * 1024 * 1024;

const isStaff = (user) => user && (user.role === 'moderator' || user.role === 'admin');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      cb(null, UPLOAD_DIR);
    },
    // Random names: the original file name is never used on disk or in URLs.
    filename: (req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: MAX_BYTES, files: MAX_FILES },
  fileFilter: (req, file, cb) =>
    TYPES[file.mimetype]
      ? cb(null, true)
      : cb(new HttpError(400, 'Upload JPEG, PNG or WebP images only', { photos: 'Images only' })),
}).array('photos', MAX_FILES);

/** Multer wrapper that turns upload errors into friendly 400s and skips non-multipart requests. */
function handleUpload(req, res, next) {
  if (!String(req.headers['content-type'] || '').includes('multipart/form-data')) return next();
  return upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE')
      return next(
        new HttpError(400, `Each image must be ${config.maxUploadMb || 5} MB or smaller`, {
          photos: 'Image too large',
        }),
      );
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE')
      return next(new HttpError(400, `Upload at most ${MAX_FILES} images`, { photos: 'Too many images' }));
    return next(err);
  });
}

const removeFiles = (files = []) => files.forEach((f) => fs.promises.unlink(f.path).catch(() => {}));

async function findVisible(id, user, { withInterest = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Item not found');
  const query = Item.findById(id);
  const item = withInterest ? await query.select('+interestedIds') : await query;
  if (!item || (item.hidden && !isStaff(user))) throw new HttpError(404, 'Item not found');
  return item;
}

const isSeller = (item, user) => item.sellerId === user.id;

/** GET /items: search, chips, filters and sorting (WF-04), all done by the database. */
async function listItems(req, res) {
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const { filter, sort } = buildItemQuery(req.query, { staff: isStaff(req.user), userId: req.user.id });
  const [rows, total] = await Promise.all([Item.find(filter).sort(sort).limit(limit), Item.countDocuments(filter)]);
  res.json({ items: rows.map((r) => r.toPublic()), total });
}

async function getItem(req, res) {
  const item = await findVisible(req.params.id, req.user, { withInterest: true });
  res.json({
    item: item.toPublic(),
    isSeller: isSeller(item, req.user),
    contacted: (item.interestedIds || []).includes(req.user.id),
    interestCount: isSeller(item, req.user) ? (item.interestedIds || []).length : undefined,
  });
}

/** POST /items (multipart): Post an Item with up to 3 photos. */
async function createItem(req, res) {
  let data;
  try {
    data = validateItem(req.body);
  } catch (err) {
    removeFiles(req.files);
    throw err;
  }
  const item = await Item.create({
    ...data,
    photos: (req.files || []).map((f) => `/uploads/marketplace/${f.filename}`),
    sellerId: req.user.id,
    sellerName: req.user.name,
    sellerVerified: Boolean(req.user.verified),
    sellerDepartment: req.user.department || '',
    sellerBatch: req.user.batch || '',
  });
  res.status(201).json({ item: item.toPublic() });
}

/** PATCH /items/:id/status: the seller marks the item sold or available again. */
async function updateStatus(req, res) {
  const item = await findVisible(req.params.id, req.user);
  if (!isSeller(item, req.user)) throw new HttpError(403, 'Only the seller can change this listing');
  item.status = validateStatus(req.body);
  await item.save();
  res.json({ item: item.toPublic() });
}

/** DELETE /items/:id: the seller (or an admin) removes the listing and its photos. */
async function deleteItem(req, res) {
  const item = await findVisible(req.params.id, req.user);
  if (!isSeller(item, req.user) && req.user.role !== 'admin')
    throw new HttpError(403, 'Only the seller can delete this listing');
  await Item.deleteOne({ _id: item._id });
  for (const p of item.photos || []) {
    if (p.startsWith('/uploads/marketplace/'))
      fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(p))).catch(() => {});
  }
  res.status(204).end();
}

/** POST /items/:id/interest: "Contact Seller". Notifies the seller once per buyer (no in-app chat yet). */
async function contactSeller(req, res) {
  const item = await findVisible(req.params.id, req.user, { withInterest: true });
  if (isSeller(item, req.user)) throw new HttpError(409, 'This is your own listing');
  if (item.status !== 'available') throw new HttpError(409, 'This item has already been sold');

  const added = await Item.updateOne(
    { _id: item._id, interestedIds: { $ne: req.user.id } },
    { $addToSet: { interestedIds: req.user.id } },
  );
  const first = added.modifiedCount > 0;
  if (first) {
    await notifyUser(item.sellerId, {
      type: 'marketplace',
      title: 'Someone is interested in your item',
      body: `${req.user.name} wants to buy "${item.title}" (PKR ${item.price.toLocaleString('en-US')}).`,
      link: `/marketplace/${item._id}`,
      important: true,
    });
  }
  res.json({ contacted: true, alreadyContacted: !first });
}

module.exports = { handleUpload, listItems, getItem, createItem, updateStatus, deleteItem, contactSeller };
