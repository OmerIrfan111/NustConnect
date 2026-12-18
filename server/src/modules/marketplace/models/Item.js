const mongoose = require('mongoose');

/** WF-04 category chips. */
const CATEGORIES = ['electronics', 'books', 'hostel', 'fyp', 'other'];
const CONDITIONS = ['new', 'like-new', 'good', 'used'];
const STATUSES = ['available', 'sold'];
const MAX_PRICE = 1000000; // PKR
/** How the seller wants buyers to reach them. The phone / email is shown only to buyers who pressed Contact Seller. */
const CONTACTS = ['in-app', 'phone', 'email'];
/** FYP/ESE Hardware extras (category `fyp`). */
const PROJECT_TYPES = ['fyp', 'ese', 'semester', 'other'];
const HARDWARE_CONDITIONS = ['working', 'partly-working', 'untested', 'for-parts'];
const MAX_COMPONENTS = 20;
/** Available listings not renewed or edited for this many days drop out of the default results (auto-archive). */
const ARCHIVE_DAYS = 60;

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    condition: { type: String, enum: CONDITIONS, required: true, index: true },
    price: { type: Number, required: true, min: 0, max: MAX_PRICE, index: true },
    photos: { type: [String], default: [] },
    status: { type: String, enum: STATUSES, default: 'available', index: true },
    sellerId: { type: String, required: true, index: true },
    sellerName: { type: String, required: true, trim: true, maxlength: 80 },
    sellerVerified: { type: Boolean, default: false },
    sellerDepartment: { type: String, default: '', trim: true, maxlength: 60 },
    sellerBatch: { type: String, default: '', trim: true, maxlength: 10 },
    // Users who pressed "Contact Seller", so the seller is notified once per buyer. Never sent to clients.
    interestedIds: { type: [String], default: [], select: false },
    contactPreference: { type: String, enum: CONTACTS, default: 'in-app' },
    // Phone number or email for the chosen preference. Never listed; only returned to the seller and to buyers who contacted.
    contactValue: { type: String, default: '', trim: true, maxlength: 120, select: false },
    projectType: { type: String, enum: ['', ...PROJECT_TYPES], default: '' },
    components: { type: [String], default: [] },
    hardwareCondition: { type: String, enum: ['', ...HARDWARE_CONDITIONS], default: '' },
    // Last time the seller posted, edited, renewed or relisted it. Drives auto-archive (no job needed).
    activeAt: { type: Date, default: Date.now, index: true },
    hidden: { type: Boolean, default: false, index: true }, // set by admin moderation
    isSample: { type: Boolean, default: false },
  },
  { collection: 'marketplace_items', timestamps: true },
);

/** When an available listing stops showing in the default results. */
itemSchema.methods.archivesAt = function archivesAt() {
  const base = this.activeAt || this.createdAt || new Date();
  return new Date(new Date(base).getTime() + ARCHIVE_DAYS * 86400000);
};

/** `contact` is passed only for the seller and for buyers who already pressed Contact Seller. */
itemSchema.methods.toPublic = function toPublic({ contact } = {}) {
  const archivesAt = this.archivesAt();
  return {
    id: String(this._id),
    title: this.title,
    description: this.description,
    category: this.category,
    condition: this.condition,
    price: this.price,
    photos: Array.isArray(this.photos) ? this.photos : [],
    status: this.status,
    archived: this.status === 'available' && archivesAt <= new Date(),
    archivesAt,
    contactPreference: this.contactPreference || 'in-app',
    ...(contact !== undefined ? { contact } : {}),
    hardware:
      this.category === 'fyp'
        ? {
            projectType: this.projectType || '',
            components: Array.isArray(this.components) ? this.components : [],
            condition: this.hardwareCondition || '',
          }
        : null,
    isSample: Boolean(this.isSample),
    seller: {
      id: this.sellerId,
      name: this.sellerName,
      verified: Boolean(this.sellerVerified),
      department: this.sellerDepartment,
      batch: this.sellerBatch,
    },
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.MarketplaceItem || mongoose.model('MarketplaceItem', itemSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.CONDITIONS = CONDITIONS;
module.exports.STATUSES = STATUSES;
module.exports.MAX_PRICE = MAX_PRICE;
module.exports.CONTACTS = CONTACTS;
module.exports.PROJECT_TYPES = PROJECT_TYPES;
module.exports.HARDWARE_CONDITIONS = HARDWARE_CONDITIONS;
module.exports.MAX_COMPONENTS = MAX_COMPONENTS;
module.exports.ARCHIVE_DAYS = ARCHIVE_DAYS;
