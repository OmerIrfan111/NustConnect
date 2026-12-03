const mongoose = require('mongoose');

/** WF-04 category chips. */
const CATEGORIES = ['electronics', 'books', 'hostel', 'fyp', 'other'];
const CONDITIONS = ['new', 'like-new', 'good', 'used'];
const STATUSES = ['available', 'sold'];
const MAX_PRICE = 1000000; // PKR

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
    hidden: { type: Boolean, default: false, index: true }, // set by admin moderation
    isSample: { type: Boolean, default: false },
  },
  { collection: 'marketplace_items', timestamps: true },
);

itemSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    title: this.title,
    description: this.description,
    category: this.category,
    condition: this.condition,
    price: this.price,
    photos: Array.isArray(this.photos) ? this.photos : [],
    status: this.status,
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
