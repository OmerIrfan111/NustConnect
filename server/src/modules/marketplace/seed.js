/**
 * Seed data for marketplace. Run: npm run seed -- marketplace.
 * Replaces only sample items (isSample). The first six mirror the Assignment 2 prototype's product grid.
 * Sample items have no photos: the UI shows a labelled category tile instead.
 */
const Item = require('./models/Item');

const seller = (name, department, batch) => ({
  sellerId: `sample-seller-${name.toLowerCase().replace(/\s+/g, '-')}`,
  sellerName: name,
  sellerVerified: true,
  sellerDepartment: department,
  sellerBatch: batch,
});

const SAMPLES = [
  {
    title: 'Scientific Calculator',
    category: 'electronics',
    condition: 'good',
    price: 2500,
    ...seller('Muhammad Ahmed', 'BEE', '2023'),
    description: 'Casio fx-991ES Plus, lightly used for one semester. Works perfectly. Meet on campus.',
  },
  {
    title: 'Mechanical Keyboard',
    category: 'electronics',
    condition: 'like-new',
    price: 4500,
    ...seller('Ali Raza', 'BSCS', '2022'),
    description: 'Tenkeyless mechanical keyboard with blue switches and white backlight. Box included.',
  },
  {
    title: 'Data Structures Book',
    category: 'books',
    condition: 'good',
    price: 1200,
    ...seller('Sara Khan', 'BSCS', '2023'),
    description: 'Data Structures and Algorithms in C++ (4th edition). A few highlighted pages, no missing pages.',
  },
  {
    title: 'Study Table',
    category: 'hostel',
    condition: 'used',
    price: 3000,
    ...seller('Hamza Malik', 'BEE', '2023'),
    description: 'Wooden study table that fits a hostel room. Some scratches on the top. Pick up from H-10 hostel.',
  },
  {
    title: 'Arduino Starter Kit',
    category: 'fyp',
    condition: 'like-new',
    price: 2800,
    ...seller('Bilal Ahmed', 'BME', '2022'),
    description: 'Arduino Uno with breadboard, jumper wires, sensors and LEDs. Used once for an FYP prototype.',
  },
  {
    title: 'Computer Mouse',
    category: 'electronics',
    condition: 'good',
    price: 900,
    ...seller('Zain Ali', 'BSCS', '2024'),
    description: 'Wireless optical mouse with USB receiver. Battery included.',
  },
  {
    title: 'Electric Kettle',
    category: 'hostel',
    condition: 'good',
    price: 1500,
    ...seller('Ayesha Malik', 'BS Physics', '2025'),
    description: '1.7 litre electric kettle, auto shut-off works. Perfect for hostel tea.',
  },
  {
    title: 'ESP32 Development Boards (x2)',
    category: 'fyp',
    condition: 'new',
    price: 3200,
    ...seller('Usman Ali', 'BEE', '2022'),
    description: 'Two unused ESP32 DevKit boards left over from an ESE project. Still sealed.',
  },
  {
    title: 'Engineering Drawing Kit',
    category: 'other',
    condition: 'used',
    price: 700,
    ...seller('Hassan Ahmed', 'BME', '2024'),
    description: 'Drafter, set squares and compass for first-year engineering drawing.',
  },
];

module.exports = async function seed() {
  const old = await Item.countDocuments({ isSample: true });
  await Item.deleteMany({ isSample: true });
  // Spread the creation dates so "newest first" has a stable order.
  const now = Date.now();
  await Item.insertMany(SAMPLES.map((r, i) => ({ ...r, isSample: true, createdAt: new Date(now - i * 3600000) })));
  console.log(`[seed] marketplace: ${SAMPLES.length} sample items (replaced ${old})`);
};
