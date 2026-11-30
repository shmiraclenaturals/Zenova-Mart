import { Product, ReviewTag } from '../types';

export interface GeneratedSampleReview {
  id: string;
  author: string;
  city: string;
  tag: ReviewTag;
  rating: number;
  date: string;
  timestampMs: number;
  comment: string;
  color?: string;
  images: string[];
  boughtAgain: boolean;
  isVerifiedBuyer: boolean;
}

const REVIEWER_NAMES = [
  'Ayesha Siddiqui',
  'Muhammad Muneeb',
  'Tahira Jawad',
  'G8_Alishba syed',
  'Hamza Tariq',
  'Sana Javed',
  'Bilal Ahmed',
  'Areeba Nadeem',
  'Us***a',
  'Ha***ni',
  'Zainab Farooq',
  'Omer Qureshi',
  'Hira Usman',
  'Saadullah Khan',
  'Ma***m R.',
  'Faisal Mahmood',
  'NidaKamran_pk',
  'Danish Raza',
  'K***n S.',
  'Mariam Khalid',
  'Taha Sheikh',
  'Sadia Anwar',
  'Adeel Abbas',
  'Nimra Tariq',
  'Sh***b A.',
  'Kiran Batool',
  'Hassan Raza',
  'Waqas Yousaf',
  'Faiza Iqbal',
  'Salman Haider',
  'Laiba Noor',
  'Zeeshan Ali',
  'R***a M.',
  'Amna Jamil',
  'Jawad Akhtar',
  'Hafsa Rehman',
  'Ibraheem_07',
  'Mehwish Zahid',
  'Asadullah Baig',
  'Sehrish Arif',
  'Umer Farooq',
  'B***l H.',
  'Neha Sohail',
  'Farhan Siddique',
  'Mahnoor Aziz',
  'Kamran Shafiq',
  'Dua_Fatima',
  'Tariq Mehmood',
  'Samina Yasir',
  'Arsalan Mir',
  'Rimsha Ashraf',
  'Noman Qadir',
  'Iqra Sajid',
  'Haris Butt',
  'Tooba Waqar',
  'Shahzaib Khan',
];

const PK_CITIES = [
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Sialkot',
  'Gujranwala',
  'Hyderabad',
  'Quetta',
  'Bahawalpur',
  'Abbottabad',
  'Sargodha',
  'Gujrat',
  'Wah Cantt',
  'Jhelum',
  'Mardan',
];

const REVIEW_DATES = [
  { label: 'Nov 24, 2026', ms: Date.UTC(2026, 10, 24) },
  { label: 'Nov 18, 2026', ms: Date.UTC(2026, 10, 18) },
  { label: 'Nov 11, 2026', ms: Date.UTC(2026, 10, 11) },
  { label: 'Nov 4, 2026', ms: Date.UTC(2026, 10, 4) },
  { label: 'Oct 29, 2026', ms: Date.UTC(2026, 9, 29) },
  { label: 'Oct 21, 2026', ms: Date.UTC(2026, 9, 21) },
  { label: 'Oct 14, 2026', ms: Date.UTC(2026, 9, 14) },
  { label: 'Oct 6, 2026', ms: Date.UTC(2026, 9, 6) },
  { label: 'Sep 27, 2026', ms: Date.UTC(2026, 8, 27) },
  { label: 'Sep 15, 2026', ms: Date.UTC(2026, 8, 15) },
  { label: 'Aug 28, 2026', ms: Date.UTC(2026, 7, 28) },
  { label: 'Aug 12, 2026', ms: Date.UTC(2026, 7, 12) },
  { label: 'Jul 23, 2026', ms: Date.UTC(2026, 6, 23) },
  { label: 'Jul 8, 2026', ms: Date.UTC(2026, 6, 8) },
  { label: 'Jun 18, 2026', ms: Date.UTC(2026, 5, 18) },
  { label: 'Jun 14, 2026', ms: Date.UTC(2026, 5, 14) },
  { label: 'May 19, 2026', ms: Date.UTC(2026, 4, 19) },
  { label: 'May 13, 2026', ms: Date.UTC(2026, 4, 13) },
];

type DomainKey =
  | 'electronics'
  | 'fashion'
  | 'footwear'
  | 'home'
  | 'beauty'
  | 'jewelry'
  | 'sports'
  | 'auto'
  | 'toys'
  | 'general';

interface DomainPhraseBank {
  openings: string[];
  details: string[];
  closings: string[];
}

const DOMAIN_BANKS: Record<DomainKey, DomainPhraseBank> = {
  electronics: {
    openings: [
      'Works smoothly straight out of the box',
      'Very reliable performance for daily use',
      'Clean finishing and solid build quality',
      'Great gadget, works exactly as described',
      'Impressed with the quality at this price',
      'Best purchase this month, zero issues so far',
    ],
    details: [
      'Connectivity and response feel fast and stable.',
      'Material feels sturdy, not cheap plastic at all.',
      'Battery/power output holds up nicely during regular use.',
      'Exact match to the product pictures and specifications.',
      'Buttons and joints feel well put together.',
      'Tested right after Cash on Delivery arrived and everything worked.',
    ],
    closings: [
      'Packed safely with bubble wrap, delivered on time.',
      'Highly recommended for anyone ordering in Pakistan.',
      'Great value for money, would happily buy again.',
      'Courier called before delivery, smooth COD experience.',
    ],
  },
  fashion: {
    openings: [
      'Fabric feels super comfortable and soft',
      'Stitching is neat and clean',
      'Looks very stylish when worn',
      'Absolutely loved the material and fitting',
      'Nice texture and rich color in real life',
      'Very practical for everyday wear',
    ],
    details: [
      'Color matches the listing photos closely without fading.',
      'Seams and finishing look durable even after washing.',
      'Lightweight yet feels quality to the touch.',
      'Fits comfortably without feeling tight or rough.',
      'Looks neat both casually and for outings.',
      'No loose threads, neatly folded inside the parcel.',
    ],
    closings: [
      'Fast Cash on Delivery, satisfied with the order.',
      'Worth every rupee at this price.',
      'Will order another color next time.',
      'Delivered quickly to my doorstep.',
    ],
  },
  footwear: {
    openings: [
      'Super comfortable sole for walking',
      'True to size and lightweight on the feet',
      'Grip and cushioning feel really nice',
      'Clean shape and neat finishing',
      'Very satisfied with comfort and build',
      'Looks even better in real life than in photos',
    ],
    details: [
      'No uncomfortable rubbing, soft inner lining.',
      'Sole traction works well on tiles and outdoor paths.',
      'Stitching and adhesive around the edges are tidy.',
      'Exact color match and well balanced weight.',
      'Easy to clean after regular daily wear.',
      'Zero chemical smell and arrived neatly boxed/packed.',
    ],
    closings: [
      'Cash on Delivery reached within a few days.',
      'Great everyday pair for the price.',
      'Definitely recommending to family.',
      'Very happy with Zenova Mart service.',
    ],
  },
  home: {
    openings: [
      'So practical and saves a lot of space',
      'Looks neat and sturdy in my room',
      'Very useful household item for daily routine',
      'Surprisingly spacious and well designed',
      'Clean modern look, blends right into the room',
      'Thick durable material, holds weight easily',
    ],
    details: [
      'Organizes everything cleanly without clutter.',
      'Easy to wipe clean and assemble in seconds.',
      'Exact same size and color as shown in pictures.',
      'Edges are smooth and well molded with good finish.',
      'Makes daily kitchen and home chores much simpler.',
      'Ordered one to test and now getting more for the house.',
    ],
    closings: [
      'Parcel arrived intact via Cash on Delivery.',
      'Worth the money, practical addition at home.',
      'Fast dispatch and polite rider.',
      'Highly recommended for tidy home organization.',
    ],
  },
  beauty: {
    openings: [
      'Looks super classy on my dressing table',
      'Keeps all essentials organized in one place',
      'Gentle, smooth and great daily quality',
      'Best organizer/accessory, compact yet spacious',
      'Very satisfied with the finishing and look',
      'Exact aesthetic color match to the photos',
    ],
    details: [
      'Fits bottles, brushes and small accessories effortlessly.',
      'Smooth surface and clean corners with zero sharp edges.',
      'Feels sturdy when rotated or moved around.',
      'Great for keeping morning routine quick and clutter free.',
      'Nice compact footprint that looks expensive.',
      'Well sealed and protected inside shipping packaging.',
    ],
    closings: [
      'Arrived safely in Pakistan via COD.',
      'Great gift option too, totally worth it.',
      'Delivered right on schedule.',
      'Will definitely shop more from this store.',
    ],
  },
  jewelry: {
    openings: [
      'Elegant finish and classy look on the wrist',
      'Shines nicely without looking overdone',
      'Feels weighty and premium in hand',
      'Exact match to photos, very clean detailing',
      'Loved the design and comfortable clasp',
      'Looks much more expensive than the price',
    ],
    details: [
      'Strap/clasp locks securely and adjusts easily.',
      'Polish and dial/stone detailing look crisp up close.',
      'Pairs well with both formal and casual outfits.',
      'No scratches, came protected inside neat wrapping.',
      'Timekeeping/finish has been great since day one.',
      'Friends immediately asked where I ordered it from.',
    ],
    closings: [
      'Packed carefully and delivered via COD.',
      'Perfect gift choice, highly recommended.',
      'Great value for money.',
      'Very happy with the quick delivery.',
    ],
  },
  sports: {
    openings: [
      'Solid grip and dependable outdoor durability',
      'Great companion for workouts and travel',
      'Sturdy construction, handles heavy use well',
      'Lightweight to carry and easy to set up',
      'Exactly what I needed for daily fitness',
      'Very good compression/support during movement',
    ],
    details: [
      'Material breathes well and feels tough under stress.',
      'Stays firmly in place without slipping.',
      'Compact enough to toss in a gym bag or backpack.',
      'Weather-resistant finish looks ready for long term use.',
      'Exact dimensions and build as listed on the page.',
      'Tested outdoors right away and performed reliably.',
    ],
    closings: [
      'Delivered safely with Cash on Delivery.',
      'Worth the price for fitness and outdoor lovers.',
      'Fast service across Pakistan.',
      'Would gladly buy a spare set.',
    ],
  },
  auto: {
    openings: [
      'Holds firmly even on bumpy roads',
      'Super handy accessory to keep in the car',
      'Clean fit and sturdy clamp/build',
      'Works reliably without rattling or slipping',
      'Solid upgrade for daily driving comfort',
      'Very practical and well-engineered design',
    ],
    details: [
      'Installs in seconds with no tools required.',
      'Grip padding protects surfaces from scratches.',
      'Compact design stays out of the way while driving.',
      'Tested on city roads and highways, holds steady.',
      'Exact match to the photos and dimensions.',
      'Durable material handles car heat comfortably.',
    ],
    closings: [
      'Cash on Delivery arrived fast and intact.',
      'Every car owner should grab one at this price.',
      'Great value and dependable seller.',
      'Highly recommended.',
    ],
  },
  toys: {
    openings: [
      'Kids absolutely loved playing with it',
      'Bright colors and safe smooth plastic edges',
      'Great fun and keeps children engaged for hours',
      'Durable enough to handle energetic play',
      'Nice educational gift at a very fair price',
      'Works smoothly and looks adorable',
    ],
    details: [
      'Pieces fit together properly without rough corners.',
      'Good size for little hands and easy to store.',
      'Exact match to the product pictures.',
      'Encourages creativity away from mobile screens.',
      'Arrived nicely packed so it worked great as a gift.',
      'Sturdy quality compared to local shop options.',
    ],
    closings: [
      'Delivered quickly on Cash on Delivery.',
      'Worth every penny seeing the kids happy.',
      'Will order more gifts from Zenova Mart.',
      'Smooth ordering process.',
    ],
  },
  general: {
    openings: [
      'Best product, completely satisfied with purchase',
      'Great quality and exact match to the photos',
      'Very useful item for everyday needs',
      'Solid build quality and neat finishing',
      'Nice item, totally worth the price',
      'Impressed with how well it works',
    ],
    details: [
      'Finishing and color match the listing pictures accurately.',
      'Material feels sturdy and reliable in daily use.',
      'Arrived cleanly packed with zero damage in transit.',
      'Dimensions and features match the description closely.',
      'Great everyday utility at a reasonable PKR price.',
      'Smooth WhatsApp/COD confirmation before dispatch.',
    ],
    closings: [
      'Delivered on time via Cash on Delivery.',
      'Highly recommended seller and product.',
      'Will definitely shop here again.',
      'Great value for money.',
    ],
  },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 123456789;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectDomain(product: Product): DomainKey {
  const hay = `${product.category} ${product.subcategory} ${product.title}`.toLowerCase();
  if (/(shoe|sneaker|slipper|trainer|flat|footwear|boot)/.test(hay)) return 'footwear';
  if (/(clothing|shirt|hoodie|dress|knit|sock|beanie|cap|jacket|top|apparel|bag)/.test(hay))
    return 'fashion';
  if (/(beauty|hair|facial|makeup|brush|oral|teeth|cosmetic|dressing|skin)/.test(hay))
    return 'beauty';
  if (/(watch|jewelry|sunglass|ring|necklace|bracelet)/.test(hay)) return 'jewelry';
  if (/(car|auto|vehicle|bike|motor)/.test(hay)) return 'auto';
  if (/(toy|game|puzzle|kid|educational)/.test(hay)) return 'toys';
  if (/(sport|fitness|outdoor|camping|gym|cycling|knee|compression)/.test(hay)) return 'sports';
  if (/(electronic|phone|screen|charger|lamp|projector|solar|led|wireless|usb|audio)/.test(hay))
    return 'electronics';
  if (/(home|kitchen|organizer|storage|closet|cleaning|duster|pillow|cushion|coffee|tea|bath|faucet|blender|chopper)/.test(hay))
    return 'home';
  return 'general';
}

const TAG_CYCLE: ReviewTag[] = ['Practical', 'Quality', 'Value', 'Practical', 'Quality', 'Value'];

export function generateDeterministicProductReviews(product: Product): GeneratedSampleReview[] {
  const domain = detectDomain(product);
  const bank = DOMAIN_BANKS[domain];
  const seed = hashSeed(`${product.id}|${product.category}|${product.subcategory}|${product.title}`);
  const rng = createRng(seed);

  const colors = product.colors && product.colors.length > 0 ? product.colors : [];
  const gallery =
    product.gallery && product.gallery.length > 0 ? product.gallery : [product.imageUrl];

  // Pick 6 distinct reviewer indices, dates, cities, and phrase slices per product
  const usedNameIdx = new Set<number>();
  const usedOpenIdx = new Set<number>();
  const usedDetailIdx = new Set<number>();

  const reviews: GeneratedSampleReview[] = [];
  const count = 6;

  for (let i = 0; i < count; i++) {
    let nameIdx = Math.floor(rng() * REVIEWER_NAMES.length);
    while (usedNameIdx.has(nameIdx) && usedNameIdx.size < REVIEWER_NAMES.length) {
      nameIdx = (nameIdx + 1) % REVIEWER_NAMES.length;
    }
    usedNameIdx.add(nameIdx);

    let openIdx = Math.floor(rng() * bank.openings.length);
    while (usedOpenIdx.has(openIdx) && usedOpenIdx.size < bank.openings.length) {
      openIdx = (openIdx + 1) % bank.openings.length;
    }
    usedOpenIdx.add(openIdx);

    let detailIdx = Math.floor(rng() * bank.details.length);
    while (usedDetailIdx.has(detailIdx) && usedDetailIdx.size < bank.details.length) {
      detailIdx = (detailIdx + 1) % bank.details.length;
    }
    usedDetailIdx.add(detailIdx);

    const closingIdx = Math.floor(rng() * bank.closings.length);
    const cityIdx = Math.floor(rng() * PK_CITIES.length);
    const dateIdx = (Math.floor(rng() * REVIEW_DATES.length) + i) % REVIEW_DATES.length;
    const dateEntry = REVIEW_DATES[dateIdx];

    // Natural rating mix (~85% 5-star, ~15% 4-star)
    const rating = rng() > 0.16 ? 5 : 4;
    const tag = TAG_CYCLE[(i + Math.floor(rng() * 3)) % TAG_CYCLE.length];
    const color = colors.length > 0 ? colors[i % colors.length] : undefined;

    // Attach gallery photos cleanly on slots 1 and 3 so photo filters work naturally
    const images: string[] = [];
    if (i === 1 && gallery[0]) {
      images.push(gallery[0]);
      if (gallery[1] && gallery[1] !== gallery[0]) {
        images.push(gallery[1]);
      }
    } else if (i === 3 && (gallery[1] || gallery[0])) {
      images.push(gallery[1] || gallery[0]);
    }

    const colorMention =
      color && i % 2 === 0 ? ` (${color} looks super neat)` : '';

    const comment = `${bank.openings[openIdx]}${colorMention}\n${bank.details[detailIdx]}\n${bank.closings[closingIdx]}`;

    reviews.push({
      id: `${product.id}-auto-rev-${i + 1}`,
      author: REVIEWER_NAMES[nameIdx],
      city: PK_CITIES[cityIdx],
      tag,
      rating,
      date: dateEntry.label,
      timestampMs: dateEntry.ms - i * 86400000,
      comment,
      color,
      images,
      boughtAgain: i % 4 !== 3,
      isVerifiedBuyer: true,
    });
  }

  return reviews;
}
