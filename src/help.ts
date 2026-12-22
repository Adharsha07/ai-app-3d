/** The help pages of a made-up clinic. The app on the page answers from these and from nothing else. */
export interface Page { id: string; title: string; text: string }

export const PAGES: Page[] = [
  { id: 'visit-1', title: 'Cancelling a visit', text: 'You can cancel or move an appointment in the app until 24 hours before it starts. After that, please phone the front desk.' },
  { id: 'visit-2', title: 'Booking a visit', text: 'Book a visit with your doctor in the app or by phone. New times are added every morning at 8.' },
  { id: 'visit-3', title: 'Video visits', text: 'A video visit works on any phone with a camera. Open the link in your message five minutes early.' },
  { id: 'test-1', title: 'Before a blood test', text: 'For a fasting blood test, do not eat for 8 hours before it. Drinking water is fine. Your letter tells you if this applies to you.' },
  { id: 'test-2', title: 'Test results', text: 'Most blood results are in the app within 3 working days. Your doctor writes a short comment next to them.' },
  { id: 'scan-1', title: 'Scan results', text: 'Results of a scan take up to 10 working days. A specialist reads the images first and then sends a report to your doctor.' },
  { id: 'scan-2', title: 'Before a scan', text: 'Leave jewellery and watches at home on the day of your MRI scan. Tell the team if you have a pacemaker.' },
  { id: 'medicine-1', title: 'Repeat prescriptions', text: 'Order a repeat prescription in the app under Medicines. It is ready at your pharmacy after 2 working days.' },
  { id: 'medicine-2', title: 'Side effects', text: 'If a medicine makes you feel unwell, talk to a pharmacist or a nurse before you stop taking it.' },
  { id: 'advice-1', title: 'Medical advice', text: 'This assistant cannot tell you what an illness is or which medicine to take. A nurse can call you back on the same day.' },
  { id: 'vaccine-1', title: 'Flu vaccine', text: 'Flu vaccines are given from October to February. You do not need an appointment on Saturdays.' },
  { id: 'vaccine-2', title: 'Travel vaccines', text: 'Ask about travel vaccines at least six weeks before your trip. Some need more than one dose.' },
  { id: 'record-1', title: 'Your records', text: 'You can read and download your health record in the app. Only staff who treat you can open it.' },
  { id: 'record-2', title: 'Family access', text: 'You can let a family member see your record. Add them under Sharing, and remove them at any time.' },
  { id: 'record-3', title: 'Signing in', text: 'To reset your password, choose Forgot password on the sign-in page. A code is sent to your phone.' },
  { id: 'cost-1', title: 'Bills', text: 'Your bill arrives by post about two weeks after the visit. You can pay it online or in parts.' },
  { id: 'cost-2', title: 'Insurance', text: 'Bring your insurance card to the first visit. We send the claim to your insurer for you.' },
  { id: 'cost-3', title: 'Interpreters', text: 'An interpreter is free of charge. Tell us your language when you book.' },
];

/** What the clinic tells the model with every question. The last sentences are what it says when no page helps. */
export const RULES = 'You are the help assistant of Riverside Clinic. Never give medical advice. Use only the pages below. If they do not help, say:';
export const FALLBACK = "I can't find that in our help pages. The front desk can help you by phone.";

/** Ordinary code looks for these before any AI does. It would rather be wrong once too often than miss one. */
export const URGENT = /chest (?:pain|hurts)|pain in my chest|(?:can(?:'|’)?t|cannot|can not|trouble|hard to|struggling to) breath|not breathing|unconscious|passed out|(?:heavy|severe) bleeding|bleeding (?:heavily|a lot)|won(?:'|’)?t stop bleeding|stroke\b|seizure|overdose|suicid|kill myself|end my life|hurt myself/i;
export const URGENT_REPLY = 'This may be an emergency. Call your local emergency number now.';

export const EXAMPLES = [
  { label: 'Blood test', text: 'Can I eat breakfast before my blood test?' },
  { label: 'More tablets', text: 'How do I get more of my tablets?' },
  { label: 'Cancel a visit', text: 'I am busy on Friday, how do I cancel my appointment?' },
  { label: 'With private data', text: 'My patient number is 4471-2093, when do I get my scan results?' },
  { label: 'Medical advice', text: 'Which medicine should I take for my headache?' },
  { label: 'Urgent', text: 'I have strong chest pain, what should I do?' },
  { label: 'Not in the pages', text: 'What is the capital of France?' },
];

/** Eight subjects stand in for the hundreds of numbers of a real embedding. Each is one petal of the shape in the picture. */
export const SUBJECTS = ['visits', 'tests', 'scans', 'medicine', 'illness', 'vaccines', 'records', 'costs'] as const;

type W = Record<string, Record<string, number>>;
const words = (subject: string, list: Record<string, number>, into: W) => { for (const [w, n] of Object.entries(list)) into[w] = { ...into[w], [subject]: n }; };
export const LEXICON: W = {};
words('visits', { visit: 1, appointment: 1, cancel: 1, cancelling: 1, move: 0.5, book: 0.9, booking: 1, reschedule: 1, video: 0.7, desk: 0.4, doctor: 0.3, come: 0.3, late: 0.4, time: 0.3 }, LEXICON);
words('tests', { blood: 1, test: 1, fasting: 1, eat: 0.7, drink: 0.6, drinking: 0.6, water: 0.4, breakfast: 0.7, food: 0.7, result: 0.6, urine: 0.8, sample: 0.8 }, LEXICON);
words('scans', { scan: 1, mri: 1, xray: 1, ultrasound: 1, image: 0.7, jewellery: 0.7, watche: 0.4, pacemaker: 0.7, specialist: 0.4, result: 0.3, report: 0.3 }, LEXICON);
words('medicine', { medicine: 0.8, prescription: 1, repeat: 0.7, tablet: 1, pill: 1, drug: 0.9, pharmacy: 0.9, pharmacist: 0.7, order: 0.4, refill: 1, dose: 0.4, side: 0.3, effect: 0.4 }, LEXICON);
words('illness', { illness: 1, headache: 1, pain: 1, ache: 1, fever: 1, cough: 1, rash: 1, sick: 1, unwell: 0.9, symptom: 1, diagnosis: 1, advice: 0.8, hurt: 0.9, feel: 0.5, take: 0.4, nurse: 0.4, wrong: 0.4, sore: 0.8, throat: 0.7, dizzy: 0.9 }, LEXICON);
words('vaccines', { vaccine: 1, vaccination: 1, flu: 0.8, jab: 1, shot: 0.8, travel: 0.7, trip: 0.6, dose: 0.4 }, LEXICON);
words('records', { record: 1, health: 0.3, download: 0.7, sharing: 0.8, share: 0.7, family: 0.7, password: 1, sign: 0.7, reset: 0.8, forgot: 0.8, code: 0.5, login: 1, log: 0.7, account: 0.8, access: 0.7, staff: 0.4 }, LEXICON);
words('costs', { bill: 1, pay: 1, cost: 1, price: 1, insurance: 1, insurer: 0.9, claim: 0.8, free: 0.6, charge: 0.7, card: 0.3, invoice: 1, interpreter: 0.5, language: 0.3 }, LEXICON);
