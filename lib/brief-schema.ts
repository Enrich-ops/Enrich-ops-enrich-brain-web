/**
 * Creative project brief — field schema.
 *
 * Faithful port of Vic Marrele's brief artifact (claude.ai/artifact/WeiP4kNioHVhGqgXgXr5jg),
 * now brain-web-native so it lives behind Enrich's Entra sign-in instead of a personal Claude.
 * Same field keys, labels, help text, required flags, tones, and deliverables columns —
 * so any brief exported from Vic's version can be migrated by key.
 */

export const TONES = [
  'Professional', 'Trustworthy', 'Direct', 'Warm', 'Conversational',
  'Playful', 'Funny', 'Energetic', 'Urgent', 'Authoritative', 'Polished', 'Premium',
] as const;

export type BriefStatus = 'draft' | 'submitted' | 'progress' | 'complete';

export const STATUS_LABEL: Record<BriefStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  progress: 'In progress',
  complete: 'Complete',
};

export type FieldType = 'text' | 'area' | 'date' | 'select' | 'link' | 'tone' | 'heading' | 'deliverables';

export type Field = {
  k: string;
  q?: string;
  help?: string;
  t: FieldType;
  req?: boolean;
  half?: boolean;
  links?: boolean;      // extra optional link rows attached to this field
  creative?: boolean;    // "for Creative to fill during development"
  opts?: string[];
  ph?: string;
};

export type Section = {
  id: string;
  n: string;
  eyebrow: string;
  title: [string, string];
  nav: string;
  intro: string;
  after?: string;
  fields: Field[];
};

export const SECTIONS: Section[] = [
  {
    id: 'assignment', n: '01', eyebrow: 'The assignment', title: ['The', 'project'], nav: 'The project',
    intro: 'Give Creative enough context to understand the request and the business reason behind it, even if they are new to the account.',
    fields: [
      { k: 'askWhat', q: 'What is being requested?', help: 'Describe the request plainly, whether it came from the client or from our team. What are we being asked to create or support?', t: 'area', req: true },
      { k: 'whyNow', q: 'Why is this happening now?', help: 'Explain the circumstances, opportunity, or problem behind the request.', t: 'area' },
      { k: 'objective', q: 'What are we trying to accomplish?', help: 'Identify the business objective, not just the deliverable. What should this work achieve?', t: 'area', req: true },
      { k: 'context', q: 'What else should Creative know?', help: 'Include useful history, previous work, lessons learned, recent conversations, or constraints.', t: 'area', links: true },
    ],
  },
  {
    id: 'audience', n: '02', eyebrow: 'The audience', title: ['Start with the', 'audience'], nav: 'Audience',
    intro: 'Good strategy and creative start with understanding people. Demographics tell us who they are; motivations, frustrations, and desires help us understand what matters to them.',
    after: 'If an important audience insight is unknown, flag it as a discovery question rather than guessing.',
    fields: [
      { k: 'audWho', q: '1. Who are we talking to?', help: 'Define the primary audience, including relevant location, life stage, demographics, and characteristics.', t: 'area', req: true, links: true },
      { k: 'audPain', q: '2. What are their pain points?', help: 'What problems, frustrations, challenges, or unmet needs do they face? What do they want to change?', t: 'area', links: true },
      { k: 'audWant', q: '3. What do they want?', help: 'What are they hoping to gain, improve, experience, or feel? Think beyond the product or service.', t: 'area', links: true },
      { k: 'audWhy', q: "4. Why should they care? What's in it for them?", help: 'From their perspective, why does this matter? What meaningful benefit are we offering?', t: 'area', links: true },
      { k: 'audBarrier', q: '5. What is standing in their way?', help: 'Consider objections, cost concerns, misconceptions, competing priorities, or reasons to hesitate.', t: 'area', links: true },
      { k: 'audSecondary', q: 'Secondary audience (if applicable)', t: 'area', links: true },
    ],
  },
  {
    id: 'message', n: '03', eyebrow: 'Message & action', title: ['What do we need to', 'communicate?'], nav: 'Message & action',
    intro: 'Use what we know about the audience to determine what they need to hear, why they should believe it, and what we want them to do.',
    fields: [
      { k: 'msgMain', q: '1. What is the most important message?', help: 'The one thing we want people to understand or remember. Do not write the ad headline here.', t: 'area', req: true },
      { k: 'msgBelieve', q: '2. Why should they believe us?', help: 'What makes the message credible? Think differentiators, customer experiences, guarantees, evidence, or results.', t: 'area' },
      { k: 'msgAction', q: '3. What do we want them to do?', help: 'State the desired action, not necessarily the final CTA wording.', t: 'area', req: true },
      { k: 'msgDest', q: '4. Where are we sending them?', help: 'Include the exact website, landing page, phone number, or other destination.', t: 'text', req: true, links: true },
      { k: 'tone', q: 'How should the message feel?', help: 'Select two or three tone words, or type your own (comma-separated).', t: 'tone' },
      { k: 'avoid', q: 'What should we avoid?', help: 'Note language, visuals, approaches, or sensitive topics that are off limits.', t: 'area' },
    ],
  },
  {
    id: 'work', n: '04', eyebrow: 'The work', title: ['Channels &', 'deliverables'], nav: 'Channels & deliverables',
    intro: 'Make clear where the work will run and why. Creative should know the assignment, while retaining room to recommend a better approach.',
    fields: [
      { k: 'channels', q: 'Where will this work be used, and why?', help: 'Identify intended channels and placements (TV, radio, paid social, digital, print, outdoor, etc.). Explain the thinking behind the choices, and whether the tactics are flexible.', t: 'area' },
      { k: '_deliv', t: 'deliverables' },
      { k: 'delivNotes', q: 'Additional delivery requirements / notes', help: 'Include alternate formats, platform rules, subtitles, printer coordination, or specifications still to confirm.', t: 'area' },
    ],
  },
  {
    id: 'requirements', n: '05', eyebrow: 'Requirements & resources', title: ['Mandatory', 'elements'], nav: 'Requirements & resources',
    intro: "Keep nonnegotiable information separate from the creative concept. Do not assume Creative knows the client's current offer or required language.",
    fields: [
      { k: 'mustInclude', q: 'What must be included?', help: 'Required copy, offer details, pricing, claims, legal disclaimers, phone numbers, brand elements, etc.', t: 'area' },
      { k: '_res', t: 'heading', q: 'What do we have to work with?', help: 'Paste direct SharePoint or source links and give each a short label. Add as many links as you need. Use N/A when a resource does not exist. Use TBD if someone still needs to supply it.' },
      { k: 'resBrand', q: 'Brand guidelines / style guide', t: 'link' },
      { k: 'resLogos', q: 'Logos & brand assets', t: 'link' },
      { k: 'resPhoto', q: 'Photography & video', t: 'link' },
      { k: 'resPrev', q: 'Previous creative', t: 'link' },
      { k: 'resRef', q: 'Reference materials', t: 'link' },
      { k: 'resOther', q: 'Additional resources', t: 'link' },
    ],
  },
  {
    id: 'timing', n: '06', eyebrow: 'Timing, approvals & budget', title: ['Project', 'timeline'], nav: 'Timing & budget',
    intro: 'Identify known dates and any deadlines that cannot move. Use TBD when a date has not been established.',
    fields: [
      { k: 'dDraft', q: 'First draft due', t: 'date', half: true },
      { k: 'dFeedback', q: 'Client feedback due', t: 'date', half: true },
      { k: 'dApproval', q: 'Final approval due', t: 'date', half: true },
      { k: 'dFiles', q: 'Final files due', t: 'date', half: true, req: true },
      { k: 'dLaunch', q: 'Launch / air / publication date', t: 'date', half: true },
      { k: 'dHard', q: 'Hard deadline / non-negotiable', t: 'text', half: true, ph: "Date and what it's tied to" },
      { k: '_appr', t: 'heading', q: 'Who needs to review and approve this work?', help: 'Identify the decision-maker and anyone who could affect the timeline, including compliance, corporate, or third parties.' },
      { k: 'apOwner', q: 'Internal project owner', t: 'text', half: true },
      { k: 'apClient', q: 'Client final approver', t: 'text', half: true, req: true },
      { k: 'apOthers', q: 'Additional approvers', t: 'text', half: true },
      { k: 'apConsolidate', q: 'Who consolidates feedback?', t: 'text', half: true },
      { k: 'schedNotes', q: 'Scheduling considerations', help: 'Include holidays, filming, print lead times, external review, or other dependencies.', t: 'area' },
      { k: '_bud', t: 'heading', q: 'Budget', help: 'Enter an established amount, or clearly indicate that an estimate is needed. Do not guess.' },
      { k: 'budStatus', q: 'Budget status', t: 'select', opts: ['', 'Established', 'Estimate needed', 'Not yet discussed'], half: true, req: true },
      { k: 'budAmount', q: 'Budget amount', t: 'text', half: true, ph: '$' },
    ],
  },
  {
    id: 'creative', n: '07', eyebrow: 'Creative development', title: ['Creative', 'considerations'], nav: 'Creative development',
    intro: 'Capture an existing idea, from the client or our team, without requiring the account team to develop the concept. Otherwise, leave this open for Creative.',
    fields: [
      { k: 'clientIdea', q: 'Is there already an idea, example, or direction?', help: 'It may come from the client or from our team. Note where it came from.', t: 'area' },
      { k: 'creativeNotes', q: 'Creative team notes / early concepts', help: 'For the creative team to complete during development.', t: 'area', creative: true },
    ],
  },
];

export const DELIV_COLUMNS: Array<[string, string]> = [
  ['type', 'Deliverable type'],
  ['desc', 'Description'],
  ['qty', 'Quantity'],
  ['versions', 'Versions / adaptations'],
  ['placements', 'Channels / placements'],
  ['size', 'Size / length'],
  ['format', 'File format'],
  ['specs', 'Specifications link'],
];

export const COVER_FIELDS: Array<[string, string, boolean]> = [
  ['client', 'Client', true],
  ['project', 'Project title', true],
  ['preparedBy', 'Prepared by', false],
  ['date', 'Date', false],
];

/** All non-structural fields flattened — useful for required-field checks. */
export const ALL_FIELDS: Array<Field & { sectionId: string }> = SECTIONS.flatMap((s) =>
  s.fields
    .filter((f) => f.t !== 'heading' && f.t !== 'deliverables')
    .map((f) => ({ ...f, sectionId: s.id })),
);
