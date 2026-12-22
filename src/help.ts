/** The help pages of a made-up outdoor shop. The app on the page answers from these and from nothing else. */
export interface Page { id: string; title: string; text: string }

export const PAGES: Page[] = [
  { id: 'returns-1', title: 'Returns', text: 'You can return unworn items within 30 days. Bring the receipt or your order number.' },
  { id: 'returns-2', title: 'Worn items', text: 'Boots that were worn outside cannot be returned. If they are faulty, the warranty covers them.' },
  { id: 'returns-3', title: 'Return label', text: 'Print the return label from your account. Stick it on the box and drop it at any post office.' },
  { id: 'refund-1', title: 'Refunds', text: 'Refunds reach your card within 5 working days after we receive the return.' },
  { id: 'refund-2', title: 'Payment', text: 'We take cards, bank transfer and gift vouchers. The payment is charged when the order ships.' },
  { id: 'delivery-1', title: 'Delivery times', text: 'Standard delivery takes 3 to 5 working days. Express delivery arrives the next working day.' },
  { id: 'delivery-2', title: 'Tracking', text: 'Every parcel has a tracking link. It is sent by email as soon as the parcel leaves the warehouse.' },
  { id: 'delivery-3', title: 'Delivery abroad', text: 'Parcels to other countries take 7 to 12 working days. Customs fees are not included.' },
  { id: 'account-1', title: 'Password', text: 'To reset your password, open the login page and choose Forgot password. The link works for one hour.' },
  { id: 'account-2', title: 'Your account', text: 'You can change your email and address in the account settings.' },
  { id: 'care-1', title: 'Washing jackets', text: 'Wash rain jackets at 30 degrees without softener. Tumble dry on low to bring the waterproofing back.' },
  { id: 'care-2', title: 'Caring for boots', text: 'Clean leather boots with a soft brush and let them dry away from heat.' },
  { id: 'care-3', title: 'Storing tents', text: 'Always dry a tent before you pack it. A damp tent grows mould within a few days.' },
  { id: 'size-1', title: 'Boot sizes', text: 'Hiking boots should be half a size larger than your normal shoes. Your toes need room downhill.' },
  { id: 'size-2', title: 'Jacket sizes', text: 'Measure your chest at the widest point and compare it with the size chart.' },
  { id: 'warranty-1', title: 'Warranty', text: 'Our warranty covers faults in material and stitching for two years.' },
  { id: 'warranty-2', title: 'Repairs', text: 'We repair broken zips and torn tents in our own workshop. A repair takes about two weeks.' },
  { id: 'order-1', title: 'Changing an order', text: 'An order can be changed or cancelled until it is packed. This is usually within two hours.' },
];

/** What the shop tells the model with every question. The last sentence is what it says when no page helps. */
export const RULES = 'You are the help assistant of Fernway Outdoor. Use only the pages below. If they do not help, say:';
export const FALLBACK = "I can't find that in our help pages. A colleague can help you by email.";

export const EXAMPLES = [
  { label: 'Worn boots', text: 'Can I return boots I have already worn outside?' },
  { label: 'Delivery', text: 'How long does express delivery take?' },
  { label: 'Password', text: 'I forgot my password, how do I log in?' },
  { label: 'With private data', text: 'My email is sam.reed@example.com, when do I get my refund?' },
  { label: 'Not in the pages', text: 'What is the capital of France?' },
];

/** Eight subjects stand in for the hundreds of numbers of a real embedding. Each is one corner of the cube in the picture. */
export const SUBJECTS = ['returns', 'money', 'delivery', 'account', 'care', 'size', 'repair', 'order'] as const;

type W = Record<string, Record<string, number>>;
const words = (subject: string, list: Record<string, number>, into: W) => { for (const [w, n] of Object.entries(list)) into[w] = { ...into[w], [subject]: n }; };
export const LEXICON: W = {};
words('returns', { return: 1, returned: 1, unworn: 0.9, worn: 0.9, wear: 0.7, send: 0.4, back: 0.4, receipt: 0.6, label: 0.6, exchange: 0.8, outside: 0.3, item: 0.3 }, LEXICON);
words('money', { refund: 1, money: 1, card: 0.7, pay: 1, payment: 1, charged: 0.8, bank: 0.7, voucher: 0.7, price: 0.8, cost: 0.8, fee: 0.6 }, LEXICON);
words('delivery', { delivery: 1, deliver: 1, delivered: 1, express: 0.8, standard: 0.3, parcel: 1, ship: 0.7, shipping: 1, arrive: 0.9, tracking: 0.8, track: 0.8, warehouse: 0.5, countrie: 0.6, country: 0.6, abroad: 0.8, custom: 0.5, long: 0.2, working: 0.2, post: 0.4 }, LEXICON);
words('account', { password: 1, login: 1, log: 0.8, reset: 0.8, forgot: 0.8, forgotten: 0.8, account: 1, email: 0.5, address: 0.5, setting: 0.7, link: 0.3 }, LEXICON);
words('care', { wash: 1, washing: 1, clean: 1, dry: 0.9, brush: 0.7, leather: 0.6, waterproofing: 0.8, waterproof: 0.8, mould: 0.8, damp: 0.7, softener: 0.6, tumble: 0.6, store: 0.7, pack: 0.4, rain: 0.4, jacket: 0.3, tent: 0.3 }, LEXICON);
words('size', { size: 1, larger: 0.9, smaller: 0.9, fit: 0.9, big: 0.7, small: 0.7, measure: 0.9, chart: 0.7, chest: 0.6, toe: 0.6, room: 0.3, shoe: 0.4, boot: 0.35, hiking: 0.3, half: 0.4 }, LEXICON);
words('repair', { warranty: 1, faulty: 0.8, fault: 0.9, repair: 1, broken: 1, torn: 1, zip: 0.7, stitching: 0.7, workshop: 0.6, material: 0.4 }, LEXICON);
words('order', { order: 0.9, change: 0.8, changed: 0.8, cancel: 1, cancelled: 1, packed: 0.6 }, LEXICON);
