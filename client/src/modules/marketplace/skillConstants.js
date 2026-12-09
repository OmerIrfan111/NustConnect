/** SkillSwap & Team Finder: the three kinds of post and the contact preferences (mirrors the server model). */
export const KINDS = [
  { value: 'offer', label: 'Offers', single: 'Offer', hint: 'I can teach or help with…' },
  { value: 'request', label: 'Requests', single: 'Request', hint: 'I need help with…' },
  { value: 'team', label: 'Team Finder', single: 'Team', hint: 'I am looking for teammates for…' },
];

export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.value, k.single]));
export const KIND_BADGE = { offer: 'available', request: 'new', team: 'neutral' };

export const CONTACTS = [
  { value: 'in-app', label: 'In the app (they get a notification)' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
];

export const MAX_SKILLS = 8;
