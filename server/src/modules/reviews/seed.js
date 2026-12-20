/**
 * Seed data for reviews & opportunities. Run: npm run seed -- reviews.
 * Replaces only sample entities, reviews and opportunities (isSample). Teachers are fictional ("Dr. Sample (CS)", as in the
 * prototype) so no real person is reviewed; every sample item is labelled sample data in the UI.
 */
const Entity = require('./models/Entity');
const Review = require('./models/Review');
const Opportunity = require('./models/Opportunity');
const AlumniProfile = require('./models/AlumniProfile');

/** Fictional alumni (sample data, labelled in the UI). In-app contact only, so no address is ever shown for them. */
const ALUMNI = [
  {
    name: 'Ayesha Siddiqui (sample)',
    headline: 'Backend Engineer at a fintech startup',
    company: 'Sample Fintech',
    field: 'software',
    school: 'SEECS',
    batch: '2019',
    city: 'Islamabad',
    skills: ['node', 'mongodb', 'system design'],
    bio: 'Happy to talk about backend interviews, internships and the first year at work.',
  },
  {
    name: 'Usman Tariq (sample)',
    headline: 'Data Scientist',
    company: 'Sample Analytics',
    field: 'data',
    school: 'SEECS',
    batch: '2018',
    city: 'Lahore',
    skills: ['python', 'machine learning', 'sql'],
    bio: 'Can help with ML projects, Kaggle and picking an FYP topic in data.',
  },
  {
    name: 'Fatima Noor (sample)',
    headline: 'Electrical Design Engineer',
    company: 'Sample Power Systems',
    field: 'electrical',
    school: 'SEECS',
    batch: '2017',
    city: 'Karachi',
    skills: ['pcb design', 'embedded', 'matlab'],
    bio: 'Mentoring on embedded FYPs and moving from university projects to industry hardware work.',
  },
  {
    name: 'Bilal Hassan (sample)',
    headline: 'Product Manager',
    company: 'Sample E-commerce',
    field: 'business',
    school: 'NBS',
    batch: '2016',
    city: 'Dubai',
    skills: ['product', 'strategy'],
    bio: 'Currently not taking mentees, but listed for the directory.',
    mentoring: false,
  },
];

const ENTITIES = [
  {
    key: 'cs',
    name: 'Dr. Sample (CS)',
    type: 'teacher',
    department: 'SEECS',
    description: 'Sample teacher profile: Data Structures and Algorithms.',
  },
  {
    key: 'ee',
    name: 'Dr. Sample (EE)',
    type: 'teacher',
    department: 'SEECS',
    description: 'Sample teacher profile: Circuit Analysis.',
  },
  {
    key: 'me',
    name: 'Dr. Sample (ME)',
    type: 'teacher',
    department: 'SMME',
    description: 'Sample teacher profile: Thermodynamics.',
  },
  {
    key: 'bba',
    name: 'Ms. Sample (Business)',
    type: 'teacher',
    department: 'NBS',
    description: 'Sample teacher profile: Principles of Marketing.',
  },
  {
    key: 'concordia',
    name: 'Concordia Food Court',
    type: 'cafe',
    department: '',
    description: 'Central food court with several stalls.',
  },
  {
    key: 'seecscafe',
    name: 'SEECS Cafe',
    type: 'cafe',
    department: 'SEECS',
    description: 'Small cafe near the SEECS labs.',
  },
  {
    key: 'nbscafe',
    name: 'NBS Coffee Corner',
    type: 'cafe',
    department: 'NBS',
    description: 'Coffee and snacks at NBS.',
  },
  { key: 'h2', name: 'Hostel H-2', type: 'hostel', department: '', description: 'Boys hostel, double rooms.' },
  {
    key: 'h10',
    name: 'Hostel H-10',
    type: 'hostel',
    department: '',
    description: 'Boys hostel, single and double rooms.',
  },
  { key: 'h2mess', name: 'Hostel H-2 Mess', type: 'mess', department: '', description: 'Mess for H-2 residents.' },
  { key: 'h10mess', name: 'Hostel H-10 Mess', type: 'mess', department: '', description: 'Mess for H-10 residents.' },
  {
    key: 'seecs',
    name: 'SEECS',
    type: 'school',
    department: 'SEECS',
    description: 'School of Electrical Engineering and Computer Science.',
  },
  {
    key: 'smme',
    name: 'SMME',
    type: 'school',
    department: 'SMME',
    description: 'School of Mechanical and Manufacturing Engineering.',
  },
  { key: 'nbs', name: 'NBS', type: 'school', department: 'NBS', description: 'NUST Business School.' },
];

// [entity key, rating, title, body, anonymous, days ago]
const REVIEWS = [
  [
    'cs',
    5,
    'Clear and well organised lectures',
    'Explains every algorithm with a worked example before the code. Assignments are tough but fair, and office hours actually help.',
    true,
    2,
  ],
  [
    'cs',
    4,
    'Helpful teaching staff',
    'Quizzes are frequent, so you cannot leave everything for the end. Slides are shared on time and the grading rubric is clear.',
    false,
    9,
  ],
  [
    'ee',
    3,
    'Good content, fast pace',
    'Knows the subject well but moves quickly through the derivations. Practising the past papers made a big difference for me.',
    true,
    6,
  ],
  [
    'me',
    4,
    'Practical examples from industry',
    'Connects the theory to real plants and machines, which keeps the class interesting. Lab reports are marked strictly.',
    true,
    14,
  ],
  [
    'bba',
    5,
    'Engaging and interactive classes',
    'Case studies every week and a lot of class discussion. Presentations are part of the grade, so come prepared.',
    true,
    4,
  ],
  [
    'concordia',
    4,
    'Affordable and convenient',
    'Lots of options at reasonable prices. It gets crowded at lunch, so go a little early if you have a lab right after.',
    false,
    1,
  ],
  [
    'concordia',
    3,
    'Good variety, slow at peak hours',
    'Food is decent and portions are fair. Queues between 1 and 2 PM can be long.',
    true,
    8,
  ],
  [
    'seecscafe',
    4,
    'Best tea near the labs',
    'Quick service and good chai. Seating is limited, but it is perfect for a short break between classes.',
    true,
    3,
  ],
  [
    'nbscafe',
    5,
    'Great coffee and quiet seating',
    'Good coffee and a calm place to study between classes. Slightly pricier than the food court but worth it.',
    true,
    11,
  ],
  [
    'h2',
    3,
    'Decent rooms, Wi-Fi could be better',
    'Rooms are spacious and clean. The Wi-Fi drops in the evenings when everyone is online.',
    true,
    5,
  ],
  [
    'h10',
    4,
    'Quiet and well maintained',
    'Maintenance requests are handled within a day or two. Common room is a nice place to study.',
    true,
    12,
  ],
  [
    'h2mess',
    3,
    'Consistent but repetitive menu',
    'Food is hygienic and on time, but the weekly menu repeats a lot. Friday dinner is the highlight.',
    true,
    7,
  ],
  [
    'h10mess',
    4,
    'Good portions and clean kitchen',
    'Breakfast is the best meal of the day. The mess committee listens to feedback.',
    true,
    10,
  ],
  [
    'seecs',
    5,
    'Great labs and active societies',
    'Well equipped labs and plenty of tech societies and events. Course load is heavy in the second year.',
    true,
    15,
  ],
  [
    'smme',
    4,
    'Strong workshops',
    'Hands-on workshops and a good final year project culture. Some classrooms need better projectors.',
    true,
    13,
  ],
  [
    'nbs',
    4,
    'Good career support',
    'Career fairs and alumni talks are frequent. The building is modern and comfortable.',
    true,
    16,
  ],
];

const poster = (name, role = 'alumni') => ({
  postedById: `sample-opp-${name.toLowerCase().replace(/\s+/g, '-')}`,
  postedByName: name,
  postedByRole: role,
  postedByVerified: true,
});

/** 5 future-deadline opportunities + 1 past-deadline (closed) opportunity, relative to seed run time. */
function buildSampleOpportunities(now = Date.now()) {
  const inDays = (d) => new Date(now + d * 86400000);
  return [
    {
      type: 'internship',
      title: 'Software Engineering Summer Intern',
      organization: 'Systems Limited',
      location: 'Islamabad · Hybrid',
      description:
        'Paid 10-week full-stack engineering internship for third-year CS/SE students comfortable with React, Node.js and relational or document databases.',
      deadline: inDays(12),
      applyLink: 'https://www.systemsltd.com/careers',
      ...poster('Ayesha Malik', 'alumni'),
    },
    {
      type: 'referral',
      title: 'Alumni Referral: Associate Data Analyst',
      organization: 'Jazz (VEON)',
      location: 'Islamabad',
      description:
        'NUST NBS/SEECS alumni referral track for final-year students with strong SQL, Python analytics and dashboarding projects. Attach your resume and GitHub.',
      deadline: inDays(5),
      applyLink: 'mailto:careers.sample@nustconnect.local',
      ...poster('Bilal Raza', 'alumni'),
    },
    {
      type: 'internship',
      title: 'Embedded Systems & Firmware Intern',
      organization: 'National Science & Technology Park (NSTP)',
      location: 'NUST H-12, Islamabad',
      description:
        'Part-time campus-based firmware role working with STM32/ESP32 microcontrollers, FreeRTOS and PCB bring-up inside an NSTP hardware startup.',
      deadline: inDays(18),
      applyLink: 'https://nstp.pk',
      ...poster('Usman Ali', 'alumni'),
    },
    {
      type: 'job',
      title: 'Junior Frontend Engineer (Graduating Batch)',
      organization: 'SadaPay Tech',
      location: 'Remote · Pakistan',
      description:
        'Entry-level product engineering role for graduating NUST students focused on accessible web interfaces, design systems and automated UI testing.',
      deadline: inDays(25),
      applyLink: 'https://sadapay.pk/careers',
      ...poster('Sara Khan', 'alumni'),
    },
    {
      type: 'referral',
      title: 'Mechanical Design Trainee Referral',
      organization: 'Fatima Group',
      location: 'Lahore',
      description:
        'Graduate trainee referral for SMME seniors experienced with SolidWorks, CAD/FEA simulations and plant maintenance fundamentals.',
      deadline: inDays(9),
      applyLink: 'https://fatima-group.com/careers',
      ...poster('Hamza Malik', 'alumni'),
    },
    {
      type: 'internship',
      title: 'AI Research Assistant (Winter Cohort)',
      organization: 'NCAI Lab, NUST H-12',
      location: 'SEECS / NCAI, NUST H-12',
      description:
        'Undergraduate research assistantship on computer vision and document understanding. Applications for the winter cohort have closed.',
      deadline: inDays(-4),
      applyLink: 'https://ncai.pk',
      ...poster('Zain Ali', 'student'),
    },
  ];
}

module.exports = async function seed() {
  const oldEntities = await Entity.countDocuments({ isSample: true });
  await Review.deleteMany({ isSample: true });
  await Entity.deleteMany({ isSample: true });

  const created = await Entity.insertMany(
    ENTITIES.map((e) => ({
      name: e.name,
      type: e.type,
      department: e.department,
      description: e.description,
      isSample: true,
    })),
  );
  const byKey = Object.fromEntries(ENTITIES.map((e, i) => [e.key, created[i]]));
  const now = Date.now();
  await Review.insertMany(
    REVIEWS.map(([key, rating, title, body, anonymous, daysAgo], i) => {
      const e = byKey[key];
      return {
        entityId: String(e._id),
        entityType: e.type,
        entityName: e.name,
        department: e.department,
        authorId: `sample-student-${i + 1}`,
        authorName: 'Sample Student',
        anonymous,
        rating,
        title,
        body,
        isSample: true,
        createdAt: new Date(now - daysAgo * 86400000),
      };
    }),
  );
  console.log(
    `[seed] reviews: ${ENTITIES.length} places/people (replaced ${oldEntities}) and ${REVIEWS.length} sample reviews`,
  );

  const oldOpps = await Opportunity.countDocuments({ isSample: true });
  await Opportunity.deleteMany({ isSample: true });
  const sampleOpps = buildSampleOpportunities(now);
  await Opportunity.insertMany(
    sampleOpps.map((o, i) => ({
      ...o,
      isSample: true,
      createdAt: new Date(now - i * 3600000),
    })),
  );
  console.log(`[seed] reviews: ${sampleOpps.length} sample opportunities (replaced ${oldOpps})`);

  await AlumniProfile.deleteMany({ isSample: true });
  await AlumniProfile.insertMany(
    ALUMNI.map((a, i) => ({
      mentoring: true,
      ...a,
      userId: `sample-alumni-${i + 1}`,
      verified: true,
      contactPreference: 'in-app',
      isSample: true,
    })),
  );
  console.log(`[seed] reviews: ${ALUMNI.length} sample alumni profiles`);
};
module.exports.buildSampleOpportunities = buildSampleOpportunities;
