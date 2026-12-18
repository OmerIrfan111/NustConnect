const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const mongoose = require('mongoose');
const config = require('../../../core/config');
const { HttpError } = require('../../../core/errors');
const { saveUploads, removeUpload, discardFiles } = require('../../../core/storage');
const Item = require('../models/Item');
const { validateItem, validateStatus, buildItemQuery, keptPhotos } = require('../validation');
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

const removeFiles = (files = []) => discardFiles(files);

async function findVisible(id, user, { withInterest = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Item not found');
  const query = Item.findById(id);
  const item = withInterest ? await query.select('+interestedIds +contactValue') : await query;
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

/** The seller's phone / email, only for the seller and for buyers who already pressed Contact Seller. */
function contactFor(item, user) {
  if (!item.contactPreference || item.contactPreference === 'in-app') return undefined;
  const seller = isSeller(item, user);
  const contacted = (item.interestedIds || []).includes(user.id);
  return seller || contacted ? item.contactValue || '' : undefined;
}

async function getItem(req, res) {
  const item = await findVisible(req.params.id, req.user, { withInterest: true });
  const seller = isSeller(item, req.user);
  res.json({
    item: item.toPublic({ contact: contactFor(item, req.user) }),
    isSeller: seller,
    contacted: (item.interestedIds || []).includes(req.user.id),
    interestCount: seller ? (item.interestedIds || []).length : undefined,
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
    photos: await saveUploads(req.files, 'marketplace'),
    sellerId: req.user.id,
    sellerName: req.user.name,
    sellerVerified: Boolean(req.user.verified),
    sellerDepartment: req.user.department || '',
    sellerBatch: req.user.batch || '',
    activeAt: new Date(),
  });
  res.status(201).json({ item: item.toPublic({ contact: data.contactValue || undefined }) });
}

/**
 * PATCH /items/:id (multipart or JSON): the seller edits the listing. `keepPhotos` lists the current photo URLs to keep;
 * new files are added after them (at most 3 in total). Removed photos are deleted from storage. Editing renews the listing.
 * Buyers who already contacted the seller are told when the price drops.
 */
async function updateItem(req, res) {
  let item;
  let data;
  let keep;
  try {
    item = await findVisible(req.params.id, req.user, { withInterest: true });
    if (!isSeller(item, req.user)) throw new HttpError(403, 'Only the seller can edit this listing');
    data = validateItem(req.body, { existing: item });
    keep = keptPhotos(req.body, item.photos || []);
    if (keep.length + (req.files || []).length > MAX_FILES)
      throw new HttpError(400, `A listing can have at most ${MAX_FILES} photos`, { photos: 'Too many images' });
  } catch (err) {
    removeFiles(req.files);
    throw err;
  }
  const added = await saveUploads(req.files, 'marketplace');
  const removed = (item.photos || []).filter((p) => !keep.includes(p));
  const oldPrice = item.price;

  const updated = await Item.findByIdAndUpdate(
    item._id,
    { $set: { ...data, photos: [...keep, ...added], activeAt: new Date() } },
    { new: true },
  ).select('+interestedIds +contactValue');
  removed.forEach((p) => removeUpload(p));

  if (updated.status === 'available' && data.price < oldPrice) {
    for (const buyerId of updated.interestedIds || []) {
      await notifyUser(buyerId, {
        type: 'marketplace',
        title: 'Price drop on an item you contacted',
        body: `"${updated.title}" is now PKR ${data.price.toLocaleString('en-US')} (was PKR ${oldPrice.toLocaleString('en-US')}).`,
        link: `/marketplace/${updated._id}`,
      });
    }
  }
  res.json({ item: updated.toPublic({ contact: contactFor(updated, req.user) }) });
}

/** POST /items/:id/renew: the seller brings an auto-archived listing back into the results for another ARCHIVE_DAYS. */
async function renewItem(req, res) {
  const item = await findVisible(req.params.id, req.user);
  if (!isSeller(item, req.user)) throw new HttpError(403, 'Only the seller can renew this listing');
  if (item.status !== 'available') throw new HttpError(409, 'Only available listings can be renewed');
  const updated = await Item.findByIdAndUpdate(item._id, { $set: { activeAt: new Date() } }, { new: true });
  res.json({ item: updated.toPublic() });
}

/** PATCH /items/:id/status: the seller marks the item sold or available again. */
async function updateStatus(req, res) {
  const item = await findVisible(req.params.id, req.user);
  if (!isSeller(item, req.user)) throw new HttpError(403, 'Only the seller can change this listing');
  item.status = validateStatus(req.body);
  if (item.status === 'available') item.activeAt = new Date(); // relisting renews it
  await item.save();
  res.json({ item: item.toPublic() });
}

/** DELETE /items/:id: the seller (or an admin) removes the listing and its photos. */
async function deleteItem(req, res) {
  const item = await findVisible(req.params.id, req.user);
  if (!isSeller(item, req.user) && req.user.role !== 'admin')
    throw new HttpError(403, 'Only the seller can delete this listing');
  await Item.deleteOne({ _id: item._id });
  (item.photos || []).forEach((p) => removeUpload(p));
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
  // The seller's phone / email (if they chose one) is revealed to this buyer from now on.
  const contact = item.contactPreference && item.contactPreference !== 'in-app' ? item.contactValue || '' : undefined;
  res.json({ contacted: true, alreadyContacted: !first, ...(contact !== undefined ? { contact } : {}) });
}

module.exports = {
  handleUpload,
  listItems,
  getItem,
  createItem,
  updateItem,
  renewItem,
  updateStatus,
  deleteItem,
  contactSeller,
};
