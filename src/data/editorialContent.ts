export type BlogCategory =
  | 'Shopping Guides'
  | 'Home & Kitchen'
  | 'Smart Tech'
  | 'Fashion & Care';

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  publishedAt: string;
  readTime: string;
  author: string;
  coverImage: string;
  shopCategory?: string;
  keyTakeaways: string[];
  sections: {
    heading: string;
    paragraphs: string[];
  }[];
}

export type CourseCategory = 'E-Commerce' | 'Smart Tech' | 'Home & Styling';

export interface CourseLesson {
  id: string;
  title: string;
  duration: string;
  summary: string;
  content: string[];
  actionStep: string;
}

export interface CourseItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: CourseCategory;
  level: 'Beginner' | 'Intermediate' | 'Practical';
  instructor: string;
  totalDuration: string;
  coverImage: string;
  shopCategory?: string;
  lessons: CourseLesson[];
}

export const BLOG_CATEGORIES: ('All' | BlogCategory)[] = [
  'All',
  'Shopping Guides',
  'Home & Kitchen',
  'Smart Tech',
  'Fashion & Care',
];

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'verify-cash-on-delivery-parcel-pakistan',
    title: 'How to Verify Your Cash on Delivery Parcel Before Paying in Pakistan',
    excerpt:
      'A practical 4-point doorstep checklist covering courier tracking, outer seal inspection, and Zenova Mart order confirmation codes.',
    category: 'Shopping Guides',
    publishedAt: 'December 6, 2026',
    readTime: '4 min read',
    author: 'Zenova Editorial Team',
    coverImage: '/assets/hero-banner-studio.jpg',
    keyTakeaways: [
      'Always match the Order Code (#ZM-...) from your SMS or WhatsApp confirmation against the courier flyer label.',
      'Check the outer tamper seal and verify the declared total PKR amount before handing cash to the rider.',
      'Keep a quick unboxing clip ready if you need a free 7-day replacement via WhatsApp customer care.',
    ],
    sections: [
      {
        heading: '01. Match Your Order Code and COD Amount First',
        paragraphs: [
          'Every Cash on Delivery shipment dispatched through PostEx, Speedaf, or TCS carries an Order Reference matching the confirmation triggered immediately after your checkout.',
          'Before paying cash at the doorstep, confirm the exact PKR total matches your order summary including any applicable standard delivery charge.',
        ],
      },
      {
        heading: '02. Inspect Packaging Integrity at Delivery',
        paragraphs: [
          'Look closely at the flyer corners and tape seams for signs of transit tearing. Legitimate marketplace dispatches arrive cleanly sealed with printed consignment labels rather than handwritten scraps.',
        ],
      },
      {
        heading: '03. Record a 20-Second Unboxing Video for Instant Protection',
        paragraphs: [
          'If an item arrives damaged or differs from your selected color variant, Zenova Mart’s 7-day return policy covers replacements without extra hassle when you share your Order Code and photo on WhatsApp.',
        ],
      },
    ],
  },
  {
    slug: 'budget-home-kitchen-organizers-under-2500',
    title: 'Smart Home & Kitchen Organizers That Declutter Small Spaces Under Rs. 2,500',
    excerpt:
      'Simple vertical racks, rotating vanity caddies, and telescopic cleaning tools that double usable counter space in apartments and family homes.',
    category: 'Home & Kitchen',
    publishedAt: 'December 3, 2026',
    readTime: '5 min read',
    author: 'Sana Tariq',
    coverImage: '/assets/categories/kitchenware/cover.jpg',
    shopCategory: 'Home & Kitchen',
    keyTakeaways: [
      'Use vertical 360-degree rotating organizers on narrow dressing tables and spice corners.',
      'Choose washable microfiber telescopic dusters for ceiling fans instead of climbing stools.',
      'Pair transparent storage boxes with clear labels to stop duplicate pantry purchases.',
    ],
    sections: [
      {
        heading: '01. Go Vertical on Counters and Dressing Tables',
        paragraphs: [
          'Most clutter comes from spreading daily bottles flat across surfaces. A tiered rotating organizer stores skincare, spices, or condiments within a single compact footprint.',
        ],
      },
      {
        heading: '02. Reach High Dust Safely With Extendable Tools',
        paragraphs: [
          'Ceiling fans, AC vents, and curtain rods accumulate dust quickly during dry Pakistani summers. Telescopic bendable dusters extend up to 250cm so weekly cleaning takes less than five minutes.',
        ],
      },
    ],
  },
  {
    slug: 'safe-fast-charging-adapters-daily-devices',
    title: 'Choosing Safe Fast-Charging Hubs and Cables for Phones, Earbuds, and Laptops',
    excerpt:
      'How to prevent battery heat, identify sturdy braided USB-C cables, and pick multi-port charging stations for family desks.',
    category: 'Smart Tech',
    publishedAt: 'November 29, 2026',
    readTime: '4 min read',
    author: 'Hamza Khalid',
    coverImage: '/assets/categories/electronic-accessories/cover.jpg',
    shopCategory: 'Electronics & Accessories',
    keyTakeaways: [
      'Use regulated multi-port hubs instead of cheap unbranded extension splitters.',
      'Keep ventilation space around compact projectors and GaN chargers during summer evenings.',
      'Pair privacy screen protectors with proper alignment frames to avoid dust bubbles.',
    ],
    sections: [
      {
        heading: '01. Consolidate Bedside Tangled Chargers',
        paragraphs: [
          'Instead of crowding one power strip with four unstable bricks, a single regulated multi-port desktop hub balances current delivery across smartphones, power banks, and wireless earbuds.',
        ],
      },
      {
        heading: '02. Protect Your Display Without Losing Brightness',
        paragraphs: [
          '9H anti-spy tempered glass shields keep banking and WhatsApp messages private on buses and cafes while protecting against accidental drops.',
        ],
      },
    ],
  },
  {
    slug: 'protect-sneakers-in-washing-machine',
    title: 'How to Machine-Wash Sneakers Safely Without Bending Soles or Scratching Drums',
    excerpt:
      'Step-by-step laundry guidance using padded mesh shoe bags, cold wash cycles, and air-drying techniques.',
    category: 'Fashion & Care',
    publishedAt: 'November 24, 2026',
    readTime: '3 min read',
    author: 'Ayesha Siddiqui',
    coverImage: '/assets/categories/shoes/cover.jpg',
    shopCategory: 'Shoes & Footwear',
    keyTakeaways: [
      'Remove loose insoles and shake out dry mud before placing sneakers inside a cushioned mesh bag.',
      'Always choose a gentle cold cycle (30°C or below) so midsole glue never softens.',
      'Air dry in shade rather than direct midday sun to keep white mesh crisp.',
    ],
    sections: [
      {
        heading: '01. Buffer Impact With a Cushioned Mesh Wash Bag',
        paragraphs: [
          'Loose sneakers bang aggressively against washing machine drums, wearing out eyelets and scuffing canvas. A zippered cushioned laundry bag absorbs impact while letting soapy water circulate freely.',
        ],
      },
      {
        heading: '02. Skip High-Heat Spin and Direct Sun Drying',
        paragraphs: [
          'Hot water weakens outsole adhesives. Let sneakers dry naturally in a ventilated shaded spot stuffed loosely with clean paper to preserve toe shape.',
        ],
      },
    ],
  },
  {
    slug: 'mini-projector-movie-night-setup-guide',
    title: 'Setting Up a Cozy Home Cinema Corner With a Portable Smart Projector',
    excerpt:
      'Optimal throw distances, wall color tips, and Bluetooth speaker pairing for living rooms and rooftop evenings.',
    category: 'Smart Tech',
    publishedAt: 'November 18, 2026',
    readTime: '5 min read',
    author: 'Bilal Raza',
    coverImage: '/assets/categories/electronics/cover.jpg',
    shopCategory: 'Electronics & Accessories',
    keyTakeaways: [
      'Place portable LED projectors 1.8 to 2.5 meters away from a plain matte white wall.',
      'Combine ambient RGB wall lighting behind the viewer for relaxed eye comfort.',
      'Pair external speakers via AUX or Bluetooth for louder family cricket and movie nights.',
    ],
    sections: [
      {
        heading: '01. Focus and Distance Sweet Spot',
        paragraphs: [
          'Most compact projectors deliver their sharpest 70–100 inch picture at roughly two meters from a flat light wall. Avoid projecting onto textured glossy paint where reflections create hotspots.',
        ],
      },
      {
        heading: '02. Comfortable Seating Makes the Experience',
        paragraphs: [
          'Pair your setup with an inflatable lounge bean bag chair and warm ambient lamp lighting so you can pack everything away neatly within minutes after a match or film.',
        ],
      },
    ],
  },
  {
    slug: 'essential-home-linen-and-bedding-rotation',
    title: 'Seasonal Home Linen Care: Keeping Bedsheets Soft Through Warm Summers',
    excerpt:
      'Breathable cotton weaves, mild detergent dosing, and folded cupboard rotation habits for longer-lasting home linen.',
    category: 'Home & Kitchen',
    publishedAt: 'November 11, 2026',
    readTime: '4 min read',
    author: 'Sana Tariq',
    coverImage: '/assets/categories/home-linen/cover.jpg',
    shopCategory: 'Home Decor & Linen',
    keyTakeaways: [
      'Rotate at least two sheet sets per bed weekly to cut fiber friction in half.',
      'Avoid overloading detergent caps—residue stiffens cotton threads over time.',
      'Store off-season sets inside breathable cotton or zip organizer pouches.',
    ],
    sections: [
      {
        heading: '01. Wash Lightly and Skip Excess Softener',
        paragraphs: [
          'Heavy liquid softeners coat cotton threads with a waxy film that traps heat. Using mild detergent on a gentle cycle preserves breathability for Pakistani summers.',
        ],
      },
    ],
  },
];

export const COURSE_CATEGORIES: ('All' | CourseCategory)[] = [
  'All',
  'E-Commerce',
  'Smart Tech',
  'Home & Styling',
];

export const COURSES: CourseItem[] = [
  {
    id: 'course-cod-ecommerce-pakistan',
    slug: 'pakistan-cod-ecommerce-mastery',
    title: 'Cash on Delivery E-Commerce & WhatsApp Selling (Pakistan)',
    subtitle:
      'Learn how online stores win customer trust, confirm orders on WhatsApp, reduce parcel returns, and scale across Pakistan.',
    category: 'E-Commerce',
    level: 'Beginner',
    instructor: 'Zenova Store Operations Team',
    totalDuration: '45 mins · 5 Lessons',
    coverImage: '/assets/hero-banner-studio.jpg',
    lessons: [
      {
        id: 'cod-1',
        title: 'Building Customer Trust Without Prepayment',
        duration: '8 min',
        summary: 'Why verified product photography, exact PKR pricing, and clear return terms convert first-time buyers.',
        content: [
          'Over 85% of first-time shoppers in Pakistan prefer paying Cash on Delivery because it removes payment risk before seeing the parcel.',
          'Display high-resolution, real product images, transparent shipping fees (or clear free-shipping thresholds), and a 7-day return guarantee near every buy button.',
        ],
        actionStep: 'Audit your product cards for clear PKR pricing, stock status, and visible delivery terms.',
      },
      {
        id: 'cod-2',
        title: 'WhatsApp Order Confirmation & Verification Workflows',
        duration: '10 min',
        summary: 'Prevent fake orders and wrong addresses with fast two-step SMS & WhatsApp confirmation.',
        content: [
          'Confirming the customer phone number, city, and nearby landmark immediately after checkout catches typos before the courier picks up the parcel.',
          'Automated confirmation messages containing the Order Code (#ZM-...) reassure genuine customers while filtering spam submissions.',
        ],
        actionStep: 'Use a consistent confirmation message template listing Order Code, total PKR, and rider call reminder.',
      },
      {
        id: 'cod-3',
        title: 'Working With PostEx, Speedaf & TCS Couriers',
        duration: '9 min',
        summary: 'Choosing the right courier lane for Karachi, Lahore, Islamabad, and Tier-2 towns.',
        content: [
          'Major metro lanes typically deliver in 24–72 hours, while outer tehsils take 3–5 working days. Setting honest expectations lowers customer anxiety.',
          'Always pack fragile organizers and electronics with bubble wrap and rigid outer boxes so transit handling never causes cracks.',
        ],
        actionStep: 'Include accurate city dropdowns and landmark fields in every checkout form.',
      },
      {
        id: 'cod-4',
        title: 'Handling Returns, Complaints & 30-Day Price Adjustments',
        duration: '9 min',
        summary: 'Turn damaged-parcel tickets into repeat customers with calm, structured support.',
        content: [
          'Fast ticket resolution builds word-of-mouth referrals. Having a dedicated WhatsApp complaints helpline and structured ticket form keeps customers informed.',
        ],
        actionStep: 'Respond to return photos within 24 hours with a clear replacement or refund path.',
      },
      {
        id: 'cod-5',
        title: 'Catalogue Photography & Product Copywriting',
        duration: '9 min',
        summary: 'Write scannable titles, color swatches, and practical dimensions that answer questions upfront.',
        content: [
          'Customers abandon carts when dimensions, material type, or color options are ambiguous. Include clear bullet specs and match every color swatch to its real photo.',
        ],
        actionStep: 'Map each color option directly to its matching gallery slide.',
      },
    ],
  },
  {
    id: 'course-smart-home-gadgets',
    slug: 'smart-home-gadgets-setup-guide',
    title: 'Smart Home Gadgets, Charging Hubs & Portable Cinema Setup',
    subtitle:
      'Get the best performance and longest battery lifespan out of projectors, wireless chargers, blenders, and ambient lighting.',
    category: 'Smart Tech',
    level: 'Practical',
    instructor: 'Hamza Khalid',
    totalDuration: '32 mins · 4 Lessons',
    coverImage: '/assets/categories/electronics/cover.jpg',
    shopCategory: 'Electronics & Accessories',
    lessons: [
      {
        id: 'tech-1',
        title: 'Mini Projector Placement, Focus & Sound Pairing',
        duration: '8 min',
        summary: 'Dial in keystone alignment, wall contrast, and external Bluetooth audio cleanly.',
        content: [
          'Position the projector level with the lower third of your wall, keep air vents unobstructed, and focus edge text first before dimming lights.',
        ],
        actionStep: 'Test HDMI and screen-mirroring at a 2-meter distance on a matte white surface.',
      },
      {
        id: 'tech-2',
        title: 'Multi-Port Fast Charging Safety at Home',
        duration: '8 min',
        summary: 'Avoid overheating batteries during load-shedding voltage fluctuations.',
        content: [
          'Plug multi-port charging stations into surge-protected sockets whenever UPS or generator power switches over.',
        ],
        actionStep: 'Reserve high-wattage ports for laptops/tablets and standard ports for earbuds.',
      },
      {
        id: 'tech-3',
        title: 'Portable USB Juicer Care & Blade Longevity',
        duration: '8 min',
        summary: 'Blend smooth shakes safely without dulling stainless blades or soaking USB seals.',
        content: [
          'Always add liquid first, cut firm fruits into 2cm cubes, and close the silicone charging port cover tightly before rinsing.',
        ],
        actionStep: 'Clean right after blending with a quick 10-second warm water + soap pulse.',
      },
      {
        id: 'tech-4',
        title: 'Applying 9H Privacy Glass With Zero Dust Bubbles',
        duration: '8 min',
        summary: 'Use steamy-room trick and alignment frames for a factory-clean screen fit.',
        content: [
          'Wipe with the wet pad, buff dry, lift tiny specks with dust stickers, and drop the glass smoothly from the top edge.',
        ],
        actionStep: 'Press firmly along the center spine so air pushes outward naturally.',
      },
    ],
  },
  {
    id: 'course-home-organization-system',
    slug: 'home-organization-and-micro-living',
    title: 'Everyday Home Organization & Compact Room Styling',
    subtitle:
      'Practical room-by-room reset routines for kitchens, wardrobes, bathrooms, and study desks using affordable organizers.',
    category: 'Home & Styling',
    level: 'Beginner',
    instructor: 'Sana Tariq',
    totalDuration: '30 mins · 4 Lessons',
    coverImage: '/assets/categories/home-essentials/cover.jpg',
    shopCategory: 'Home & Kitchen',
    lessons: [
      {
        id: 'home-1',
        title: 'The 15-Minute Countertop & Vanity Reset',
        duration: '7 min',
        summary: 'Group daily bottles by frequency and corral them on rotating trays.',
        content: [
          'Keeping 80% of countertop space clear makes small bedrooms and bathrooms feel calmer and easier to wipe down daily.',
        ],
        actionStep: 'Move daily skincare and brushes into one vertical 360-degree caddy.',
      },
      {
        id: 'home-2',
        title: 'Wardrobe Folding & Laundry Protection Zones',
        duration: '8 min',
        summary: 'Separate delicate knits and sneakers inside mesh wash bags and breathable bins.',
        content: [
          'Zoning shelves by season prevents stacked piles from collapsing every morning.',
        ],
        actionStep: 'Keep one dedicated mesh laundry bag near your shoe rack for quick weekend washes.',
      },
      {
        id: 'home-3',
        title: 'High-Reach Dusting Without Ladder Risk',
        duration: '7 min',
        summary: 'Weekly ceiling fan, curtain cornice, and AC louver maintenance.',
        content: [
          'Microfiber traps fine Lahore/Karachi dust electrostatically rather than knocking it back onto bedsheets.',
        ],
        actionStep: 'Wash microfiber duster heads in mild soapy water every two weeks.',
      },
      {
        id: 'home-4',
        title: 'Evening Lighting & Cozy Lounge Zones',
        duration: '8 min',
        summary: 'Layer warm projection lamps with movable floor seating for multi-purpose rooms.',
        content: [
          'Switching from harsh overhead tubelights to soft indirect accent lamps relaxes the room within seconds.',
        ],
        actionStep: 'Angle indirect ambient light toward an empty corner wall.',
      },
    ],
  },
  {
    id: 'course-wardrobe-footwear-care',
    slug: 'garment-and-footwear-care-basics',
    title: 'Sneaker, Handbag & Wardrobe Maintenance Essentials',
    subtitle:
      'Keep footwear, unstitched fabrics, and everyday handbags looking sharp across humid monsoons and dusty commutes.',
    category: 'Home & Styling',
    level: 'Practical',
    instructor: 'Ayesha Siddiqui',
    totalDuration: '28 mins · 4 Lessons',
    coverImage: '/assets/categories/womens-handbags/cover.jpg',
    shopCategory: 'Bags & Luggage',
    lessons: [
      {
        id: 'care-1',
        title: 'Safe Machine Washing for Sneakers & Slip-Ons',
        duration: '7 min',
        summary: 'Cold-water washing inside protective bags to stop seam splitting.',
        content: [
          'Remove laces separately and wash on a delicate cycle with mild liquid detergent.',
        ],
        actionStep: 'Never tumble-dry sneakers on heat.',
      },
      {
        id: 'care-2',
        title: 'Monsoon Handbag Conditioning & Storage',
        duration: '7 min',
        summary: 'Protect faux leather and hardware against moisture spots.',
        content: [
          'Wipe rain splashes immediately with a soft dry cloth and store bags upright stuffed lightly with tissue paper.',
        ],
        actionStep: 'Keep silica packets inside seasonal handbag dust covers.',
      },
      {
        id: 'care-3',
        title: 'Caring for Embroidered & Unstitched Suits',
        duration: '7 min',
        summary: 'Avoid snags and color bleed during first washes.',
        content: [
          'Turn embroidered fronts inside out and wash with cool water only.',
        ],
        actionStep: 'Steam from the reverse side using moderate heat.',
      },
      {
        id: 'care-4',
        title: 'Everyday Jewellery & Watch Tarnish Prevention',
        duration: '7 min',
        summary: 'Apply perfume first, put accessories on last.',
        content: [
          'Perfumes and lotions accelerate tarnishing on fashion alloys; wipe pieces dry after wear.',
        ],
        actionStep: 'Store watches and rings in dry compartmentalized trays.',
      },
    ],
  },
];
