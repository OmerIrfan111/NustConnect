/**
 * Seed data for marketplace. Run: npm run seed -- marketplace.
 * Replaces only sample items and sample SkillSwap posts (isSample). The first six mirror the Assignment 2 prototype's product grid.
 * Sample items have no photos: the UI shows a labelled category tile instead.
 */
const Item = require('./models/Item');
const SkillPost = require('./models/SkillPost');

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
    projectType: 'fyp',
    hardwareCondition: 'working',
    components: ['Arduino Uno R3', 'Breadboard (830 points)', 'Jumper wires', 'HC-SR04 ultrasonic sensor', 'LED and resistor pack'],
    contactPreference: 'phone',
    contactValue: '0300-0000000', // sample number, not a real person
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
    projectType: 'ese',
    hardwareCondition: 'untested',
    components: ['ESP32 DevKit V1 (x2)', 'Micro-USB cables (x2)'],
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

const owner = (name) => ({
  ownerId: `sample-skill-${name.toLowerCase().replace(/\s+/g, '-')}`,
  ownerName: name,
  ownerVerified: true,
});

/** SkillSwap & Team Finder samples: two offers, two requests and two teams. Always labelled "Sample data" in the UI. */
const SAMPLE_SKILLS = [
  {
    kind: 'offer',
    title: 'Python tutoring for CS-101',
    description: 'I can help first-year students with loops, functions and the first assignments. Two evenings a week, on campus or online.',
    skills: ['python', 'tutoring', 'programming'],
    ...owner('Sara Khan'),
  },
  {
    kind: 'offer',
    title: 'Logo and poster design for society events',
    description: 'Happy to design posters, banners and logos for your society or event. I work in Figma and Illustrator and can deliver in two days.',
    skills: ['figma', 'graphic design', 'illustrator'],
    contactPreference: 'in-app',
    ...owner('Ayesha Malik'),
  },
  {
    kind: 'request',
    title: 'Need help with PCB design for my ESE project',
    description: 'Looking for someone who has used KiCad or Altium to review my schematic and help me lay out a two-layer board before the deadline.',
    skills: ['pcb', 'kicad', 'electronics'],
    ...owner('Bilal Ahmed'),
  },
  {
    kind: 'request',
    title: 'Looking for a Calculus II study partner',
    description: 'Struggling with series and multivariable integrals. Would like to meet twice a week at the library and work through past papers together.',
    skills: ['calculus', 'maths', 'study group'],
    ...owner('Hamza Malik'),
  },
  {
    kind: 'team',
    title: 'FYP team needs a React developer',
    description: 'We are three CS students building a campus navigation app for our final year project. We need one more person comfortable with React and REST APIs.',
    skills: ['react', 'node', 'mongodb'],
    ...owner('Ali Raza'),
  },
  {
    kind: 'team',
    title: 'Robotics club: building a line follower',
    description: 'Forming a team for the inter-university robotics competition. We have the mechanics covered and need people who know Arduino, sensors and PID control.',
    skills: ['arduino', 'robotics', 'pid control'],
    ...owner('Usman Ali'),
  },
];

module.exports = async function seed() {
  const old = await Item.countDocuments({ isSample: true });
  await Item.deleteMany({ isSample: true });
  // Spread the creation dates so "newest first" has a stable order.
  const now = Date.now();
  await Item.insertMany(SAMPLES.map((r, i) => ({ ...r, isSample: true, createdAt: new Date(now - i * 3600000) })));
  console.log(`[seed] marketplace: ${SAMPLES.length} sample items (replaced ${old})`);

  const oldPosts = await SkillPost.countDocuments({ isSample: true });
  await SkillPost.deleteMany({ isSample: true });
  await SkillPost.insertMany(SAMPLE_SKILLS.map((r, i) => ({ ...r, isSample: true, createdAt: new Date(now - i * 3600000) })));
  console.log(`[seed] marketplace: ${SAMPLE_SKILLS.length} sample SkillSwap posts (replaced ${oldPosts})`);
};
