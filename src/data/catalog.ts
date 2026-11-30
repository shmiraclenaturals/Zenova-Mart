import { CategoryGroup, Product } from '../types';

export type StudioIconType =
  | 'blender'
  | 'lamp'
  | 'pillow'
  | 'charger'
  | 'watch'
  | 'solar'
  | 'wrench'
  | 'sleep'
  | 'teeth'
  | 'roller'
  | 'lights'
  | 'coaster'
  | 'dolphin'
  | 'sofa_navy'
  | 'sofa_camping'
  | 'bean_cover'
  | 'sofa_pump'
  | 'spray'
  | 'slippers'
  | 'chopper'
  | 'comb'
  | 'clips'
  | 'faucet'
  | 'beanie'
  | 'patches'
  | 'infuser'
  | 'tablets'
  | 'glasses'
  | 'glue'
  | 'moon'
  | 'screwdriver'
  | 'socks'
  | 'brush_face'
  | 'knee'
  | 'pry_kit'
  | 'shoe_bag'
  | 'organizer'
  | 'screen'
  | 'duster'
  | 'projector';

export function makeStudioSvgDataUri(
  bgTop: string,
  bgBottom: string,
  accent: string,
  label: string,
  iconType: StudioIconType
): string {
  let glyph = '';
  switch (iconType) {
    case 'shoe_bag':
      glyph = `
        <rect x="105" y="135" width="210" height="145" rx="34" fill="#FACC15" stroke="#CA8A04" stroke-width="5"/>
        <rect x="132" y="155" width="156" height="95" rx="22" fill="#FEF08A"/>
        <path d="M148 228 C165 182 230 182 268 212 L274 234 L148 234 Z" fill="#1E293B"/>
        <line x1="185" y1="196" x2="215" y2="210" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
      `;
      break;
    case 'organizer':
      glyph = `
        <ellipse cx="210" cy="272" rx="92" ry="22" fill="#FDE68A" stroke="${accent}" stroke-width="4"/>
        <rect x="135" y="128" width="150" height="140" rx="18" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
        <line x1="135" y1="186" x2="285" y2="186" stroke="${accent}" stroke-width="4"/>
        <rect x="155" y="96" width="26" height="60" rx="8" fill="#FB7701"/>
        <rect x="195" y="88" width="32" height="72" rx="8" fill="#EC4899"/>
        <rect x="240" y="104" width="24" height="54" rx="8" fill="#38BDF8"/>
      `;
      break;
    case 'screen':
      glyph = `
        <rect x="128" y="88" width="108" height="196" rx="18" fill="#0F172A" stroke="#334155" stroke-width="5"/>
        <rect x="184" y="102" width="108" height="196" rx="18" fill="#1E293B" stroke="#64748B" stroke-width="4"/>
        <rect x="194" y="116" width="88" height="168" rx="10" fill="#020617"/>
        <circle cx="238" cy="196" r="24" fill="${accent}" opacity="0.25"/>
        <text x="238" y="202" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#ffffff">3 PCS</text>
      `;
      break;
    case 'duster':
      glyph = `
        <line x1="125" y1="288" x2="225" y2="188" stroke="#64748B" stroke-width="12" stroke-linecap="round"/>
        <ellipse cx="258" cy="155" rx="58" ry="28" transform="rotate(-45 258 155)" fill="#CBD5E1" stroke="#94A3B8" stroke-width="4"/>
        <ellipse cx="258" cy="155" rx="38" ry="16" transform="rotate(-45 258 155)" fill="${accent}" opacity="0.35"/>
      `;
      break;
    case 'projector':
      glyph = `
        <rect x="120" y="135" width="180" height="125" rx="22" fill="#F8FAFC" stroke="#94A3B8" stroke-width="4"/>
        <circle cx="210" cy="196" r="38" fill="#0F172A" stroke="#334155" stroke-width="6"/>
        <circle cx="210" cy="196" r="18" fill="${accent}" opacity="0.85"/>
        <rect x="150" y="115" width="120" height="18" rx="6" fill="#E2E8F0"/>
      `;
      break;
    case 'blender':
      glyph = `
        <rect x="165" y="95" width="90" height="140" rx="18" fill="#ffffff" stroke="${accent}" stroke-width="5"/>
        <rect x="178" y="110" width="64" height="90" rx="8" fill="${accent}" opacity="0.22"/>
        <circle cx="210" cy="155" r="24" fill="${accent}" opacity="0.85"/>
        <rect x="155" y="235" width="110" height="70" rx="16" fill="#1E293B"/>
        <circle cx="210" cy="270" r="10" fill="${accent}"/>
        <rect x="172" y="75" width="76" height="22" rx="8" fill="${accent}"/>
      `;
      break;
    case 'lamp':
      glyph = `
        <circle cx="210" cy="155" r="68" fill="#0F172A"/>
        <circle cx="210" cy="155" r="54" fill="${accent}" opacity="0.28"/>
        <circle cx="192" cy="136" r="18" fill="${accent}" opacity="0.7"/>
        <circle cx="228" cy="172" r="22" fill="#38BDF8" opacity="0.65"/>
        <rect x="175" y="232" width="70" height="44" rx="10" fill="#1E293B"/>
        <rect x="196" y="220" width="28" height="16" fill="#334155"/>
      `;
      break;
    case 'pillow':
      glyph = `
        <path d="M125 225 C115 150 155 105 210 105 C265 105 305 150 295 225 C285 265 250 270 235 245 C225 228 195 228 185 245 C170 270 135 265 125 225 Z" fill="${accent}" opacity="0.9"/>
        <path d="M165 160 C180 140 240 140 255 160" stroke="#ffffff" stroke-width="6" stroke-linecap="round" fill="none" opacity="0.5"/>
      `;
      break;
    case 'charger':
      glyph = `
        <rect x="140" y="115" width="140" height="150" rx="20" fill="#1E293B"/>
        <rect x="160" y="138" width="44" height="16" rx="6" fill="${accent}"/>
        <rect x="160" y="168" width="44" height="16" rx="6" fill="${accent}"/>
        <rect x="160" y="198" width="60" height="18" rx="6" fill="#38BDF8"/>
        <text x="235" y="170" fill="#ffffff" font-family="sans-serif" font-size="22" font-weight="bold">65W</text>
        <text x="235" y="196" fill="${accent}" font-family="sans-serif" font-size="13" font-weight="bold">GAN</text>
      `;
      break;
    case 'watch':
      glyph = `
        <rect x="182" y="76" width="56" height="248" rx="14" fill="#334155"/>
        <rect x="155" y="128" width="110" height="144" rx="28" fill="#0F172A" stroke="#94A3B8" stroke-width="5"/>
        <circle cx="210" cy="200" r="36" fill="none" stroke="${accent}" stroke-width="6"/>
        <line x1="210" y1="200" x2="210" y2="174" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
        <line x1="210" y1="200" x2="228" y2="210" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'solar':
      glyph = `
        <rect x="125" y="105" width="170" height="80" rx="10" fill="#0F172A" stroke="#475569" stroke-width="4"/>
        <line x1="165" y1="105" x2="165" y2="185" stroke="#334155" stroke-width="2"/>
        <line x1="210" y1="105" x2="210" y2="185" stroke="#334155" stroke-width="2"/>
        <line x1="255" y1="105" x2="255" y2="185" stroke="#334155" stroke-width="2"/>
        <rect x="135" y="198" width="150" height="46" rx="10" fill="#1E293B"/>
        <circle cx="165" cy="221" r="10" fill="${accent}"/>
        <circle cx="210" cy="221" r="10" fill="${accent}"/>
        <circle cx="255" cy="221" r="10" fill="${accent}"/>
        <polygon points="150,248 270,248 295,295 125,295" fill="${accent}" opacity="0.25"/>
      `;
      break;
    case 'wrench':
      glyph = `
        <path d="M150 250 L245 155 C265 162 288 152 294 130 L272 142 L258 128 L270 106 C248 112 238 135 245 155" fill="none" stroke="#334155" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="125" y="232" width="52" height="24" rx="8" transform="rotate(-45 151 244)" fill="${accent}"/>
      `;
      break;
    case 'sleep':
      glyph = `
        <path d="M105 185 C105 145 155 135 210 155 C265 135 315 145 315 185 C315 232 265 248 228 220 C218 212 202 212 192 220 C155 248 105 232 105 185 Z" fill="#1E293B"/>
        <circle cx="160" cy="185" r="22" fill="#0F172A" stroke="${accent}" stroke-width="3"/>
        <circle cx="260" cy="185" r="22" fill="#0F172A" stroke="${accent}" stroke-width="3"/>
      `;
      break;
    case 'teeth':
      glyph = `
        <rect x="145" y="105" width="130" height="150" rx="22" fill="#ffffff" stroke="${accent}" stroke-width="5"/>
        <rect x="145" y="90" width="130" height="28" rx="10" fill="#1E293B"/>
        <circle cx="210" cy="180" r="34" fill="${accent}" opacity="0.2"/>
        <text x="210" y="186" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="${accent}">5D WHITE</text>
      `;
      break;
    case 'roller':
      glyph = `
        <rect x="115" y="160" width="190" height="58" rx="24" fill="#334155"/>
        <rect x="135" y="150" width="28" height="78" rx="10" fill="${accent}"/>
        <rect x="175" y="150" width="28" height="78" rx="10" fill="${accent}"/>
        <rect x="215" y="150" width="28" height="78" rx="10" fill="${accent}"/>
        <rect x="255" y="150" width="28" height="78" rx="10" fill="${accent}"/>
      `;
      break;
    case 'lights':
      glyph = `
        <path d="M90 140 Q150 210 210 140 T330 140" fill="none" stroke="#334155" stroke-width="4"/>
        <circle cx="115" cy="166" r="14" fill="${accent}"/>
        <circle cx="162" cy="176" r="14" fill="#FDE047"/>
        <circle cx="210" cy="142" r="14" fill="${accent}"/>
        <circle cx="258" cy="174" r="14" fill="#FDE047"/>
        <circle cx="304" cy="164" r="14" fill="${accent}"/>
      `;
      break;
    case 'coaster':
      glyph = `
        <circle cx="170" cy="185" r="56" fill="#ffffff" stroke="${accent}" stroke-width="6"/>
        <circle cx="248" cy="205" r="56" fill="#FEF2F2" stroke="#16A34A" stroke-width="6"/>
        <circle cx="210" cy="165" r="56" fill="#FFFBEB" stroke="#DC2626" stroke-width="6"/>
      `;
      break;
    case 'dolphin':
      glyph = `
        <rect x="145" y="248" width="130" height="32" rx="12" fill="#0F172A"/>
        <path d="M165 245 C155 180 185 115 245 120 C265 122 278 145 258 175 C238 205 255 235 235 245 Z" fill="#38BDF8" opacity="0.82" stroke="#ffffff" stroke-width="3"/>
      `;
      break;
    case 'sofa_navy':
    case 'sofa_camping':
    case 'bean_cover':
    case 'sofa_pump':
      glyph = `
        <ellipse cx="210" cy="218" rx="102" ry="74" fill="${accent}"/>
        <ellipse cx="210" cy="172" rx="76" ry="48" fill="${accent}" opacity="0.85"/>
        <path d="M148 210 Q210 245 272 210" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.4"/>
      `;
      break;
    case 'spray':
      glyph = `
        <rect x="172" y="135" width="76" height="150" rx="16" fill="#ffffff" stroke="${accent}" stroke-width="5"/>
        <rect x="188" y="96" width="44" height="40" rx="8" fill="#1E293B"/>
        <rect x="186" y="175" width="48" height="64" rx="8" fill="${accent}" opacity="0.22"/>
        <circle cx="248" cy="112" r="7" fill="#38BDF8"/>
        <circle cx="268" cy="100" r="5" fill="#38BDF8"/>
      `;
      break;
    case 'slippers':
      glyph = `
        <ellipse cx="165" cy="200" rx="42" ry="86" transform="rotate(-10 165 200)" fill="#E2E8F0" stroke="${accent}" stroke-width="6"/>
        <ellipse cx="255" cy="205" rx="42" ry="86" transform="rotate(10 255 205)" fill="#E2E8F0" stroke="${accent}" stroke-width="6"/>
        <path d="M128 172 Q165 152 202 172" stroke="${accent}" stroke-width="18" stroke-linecap="round" fill="none"/>
        <path d="M218 176 Q255 156 292 176" stroke="${accent}" stroke-width="18" stroke-linecap="round" fill="none"/>
      `;
      break;
    case 'chopper':
      glyph = `
        <rect x="130" y="150" width="160" height="110" rx="16" fill="#F8FAFC" stroke="${accent}" stroke-width="5"/>
        <rect x="140" y="122" width="140" height="32" rx="10" fill="${accent}"/>
        <circle cx="210" cy="205" r="32" fill="#EF4444" opacity="0.75"/>
      `;
      break;
    case 'comb':
      glyph = `
        <rect x="115" y="170" width="190" height="42" rx="14" fill="#1E293B"/>
        <line x1="135" y1="140" x2="135" y2="170" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
        <line x1="160" y1="140" x2="160" y2="170" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
        <line x1="185" y1="140" x2="185" y2="170" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
        <line x1="210" y1="140" x2="210" y2="170" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
      `;
      break;
    case 'clips':
      glyph = `
        <circle cx="160" cy="160" r="28" fill="#ffffff" stroke="${accent}" stroke-width="6"/>
        <circle cx="260" cy="160" r="28" fill="#ffffff" stroke="${accent}" stroke-width="6"/>
        <circle cx="160" cy="240" r="28" fill="#ffffff" stroke="${accent}" stroke-width="6"/>
        <circle cx="260" cy="240" r="28" fill="#ffffff" stroke="${accent}" stroke-width="6"/>
      `;
      break;
    case 'faucet':
      glyph = `
        <path d="M135 235 L135 155 C135 115 215 115 215 155 L215 182" fill="none" stroke="#94A3B8" stroke-width="24" stroke-linecap="round"/>
        <rect x="188" y="180" width="54" height="42" rx="10" fill="${accent}"/>
        <line x1="196" y1="232" x2="196" y2="275" stroke="#38BDF8" stroke-width="5" stroke-dasharray="6 6"/>
        <line x1="215" y1="232" x2="215" y2="275" stroke="#38BDF8" stroke-width="5" stroke-dasharray="6 6"/>
        <line x1="234" y1="232" x2="234" y2="275" stroke="#38BDF8" stroke-width="5" stroke-dasharray="6 6"/>
      `;
      break;
    case 'beanie':
      glyph = `
        <path d="M130 205 C130 120 290 120 290 205 Z" fill="#1E293B"/>
        <rect x="122" y="195" width="176" height="40" rx="14" fill="#334155"/>
        <rect x="186" y="205" width="48" height="20" rx="4" fill="${accent}"/>
      `;
      break;
    case 'patches':
      glyph = `
        <rect x="122" y="128" width="176" height="136" rx="18" fill="#FDE047" stroke="#CA8A04" stroke-width="4"/>
        <circle cx="210" cy="196" r="38" fill="#ffffff"/>
        <text x="210" y="202" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#15803D">30 PCS</text>
      `;
      break;
    case 'infuser':
      glyph = `
        <circle cx="210" cy="200" r="56" fill="#CBD5E1" stroke="#64748B" stroke-width="6"/>
        <line x1="210" y1="100" x2="210" y2="144" stroke="#64748B" stroke-width="5"/>
        <circle cx="210" cy="96" r="10" fill="none" stroke="${accent}" stroke-width="4"/>
      `;
      break;
    case 'tablets':
      glyph = `
        <rect x="135" y="110" width="150" height="175" rx="20" fill="#ffffff" stroke="${accent}" stroke-width="5"/>
        <circle cx="210" cy="196" r="40" fill="${accent}" opacity="0.28"/>
        <text x="210" y="202" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="${accent}">30 PCS</text>
      `;
      break;
    case 'glasses':
      glyph = `
        <rect x="108" y="158" width="88" height="58" rx="16" fill="#FACC15" stroke="#1E293B" stroke-width="6"/>
        <rect x="224" y="158" width="88" height="58" rx="16" fill="#FACC15" stroke="#1E293B" stroke-width="6"/>
        <line x1="196" y1="178" x2="224" y2="178" stroke="#1E293B" stroke-width="6"/>
      `;
      break;
    case 'glue':
      glyph = `
        <path d="M185 110 L235 110 L250 265 L170 265 Z" fill="${accent}"/>
        <polygon points="200,72 220,72 225,110 195,110" fill="#1E293B"/>
        <rect x="182" y="156" width="56" height="72" rx="6" fill="#ffffff"/>
      `;
      break;
    case 'moon':
      glyph = `
        <circle cx="210" cy="182" r="76" fill="${accent}" opacity="0.9"/>
        <circle cx="182" cy="158" r="16" fill="#ffffff" opacity="0.3"/>
        <circle cx="236" cy="204" r="20" fill="#ffffff" opacity="0.24"/>
        <rect x="172" y="264" width="76" height="22" rx="8" fill="#1E293B"/>
      `;
      break;
    case 'screwdriver':
      glyph = `
        <rect x="195" y="95" width="30" height="90" rx="8" fill="#94A3B8"/>
        <rect x="185" y="185" width="50" height="95" rx="12" fill="${accent}"/>
        <circle cx="210" cy="95" r="14" fill="none" stroke="#475569" stroke-width="5"/>
      `;
      break;
    case 'socks':
      glyph = `
        <path d="M145 105 L188 105 L188 228 L238 248 L220 278 L145 245 Z" fill="#1E293B"/>
        <path d="M210 115 L253 115 L253 238 L298 256 L280 286 L210 255 Z" fill="#475569"/>
      `;
      break;
    case 'brush_face':
      glyph = `
        <ellipse cx="210" cy="186" rx="56" ry="74" fill="${accent}"/>
        <circle cx="192" cy="166" r="6" fill="#ffffff" opacity="0.7"/>
        <circle cx="210" cy="166" r="6" fill="#ffffff" opacity="0.7"/>
        <circle cx="228" cy="166" r="6" fill="#ffffff" opacity="0.7"/>
        <circle cx="192" cy="192" r="6" fill="#ffffff" opacity="0.7"/>
        <circle cx="210" cy="192" r="6" fill="#ffffff" opacity="0.7"/>
        <circle cx="228" cy="192" r="6" fill="#ffffff" opacity="0.7"/>
      `;
      break;
    case 'knee':
      glyph = `
        <path d="M158 105 L262 105 L248 280 L172 280 Z" fill="#1E293B"/>
        <rect x="164" y="168" width="92" height="28" rx="8" fill="${accent}"/>
      `;
      break;
    case 'pry_kit':
      glyph = `
        <rect x="125" y="110" width="24" height="175" rx="10" fill="${accent}"/>
        <rect x="168" y="122" width="24" height="162" rx="10" fill="#FB7701"/>
        <rect x="211" y="116" width="24" height="168" rx="10" fill="${accent}"/>
        <rect x="254" y="130" width="24" height="154" rx="10" fill="#FB7701"/>
      `;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 420">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
    </defs>
    <rect width="420" height="420" fill="url(#g)"/>
    <ellipse cx="210" cy="316" rx="108" ry="18" fill="#000000" opacity="0.06"/>
    ${glyph}
    ${label ? `<text x="210" y="366" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#334155" letter-spacing="0.5">${label}</text>` : ''}
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const catImg = (accent: string, _label: string, icon: StudioIconType) =>
  makeStudioSvgDataUri('#F8FAFC', '#EEF2F6', accent, '', icon);

export const CATEGORY_IMAGE_ASSETS = {
  fashion: './src/assets/images/cat_fashion_apparel_1796019069698.jpg',
  mensClothing: './src/assets/images/cat_mens_clothing_1796025703031.jpg',
  footwear: './src/assets/images/cat_footwear_shoes_1796019069776.jpg',
  jewelry: './src/assets/images/cat_jewelry_watches_1796019070956.jpg',
  sports: './src/assets/images/cat_sports_fitness_1796019070761.jpg',
  toolsAuto: './src/assets/images/cat_tools_automotive_1796019070828.jpg',
  automotive: './src/assets/images/cat_automotive_1796025703602.jpg',
  kitchenAppliances: './src/assets/images/cat_kitchen_appliances_1796019071359.jpg',
  foodGrocery: './src/assets/images/cat_food_grocery_1796025702158.jpg',
  bagsShoes: './src/assets/images/product_shoe_washing_bag_1795872664971.jpg',
  bagsLuggage: './src/assets/images/cat_bags_luggage_1796025703241.jpg',
  beauty: './src/assets/images/product_makeup_organizer_1795872666695.jpg',
  electronics: './src/assets/images/product_mini_projector_1795872667550.jpg',
  electronicsMain: './src/assets/images/cat_electronics_1796025704954.jpg',
  phones: './src/assets/images/product_privacy_screen_kit_1795872667345.jpg',
  cleaningHome: './src/assets/images/product_retractable_duster_1795872667700.jpg',
  healthHousehold: './src/assets/images/cat_health_household_1796025703194.jpg',
  furniture: './src/assets/images/product_bean_bag_sofa_1795872668054.jpg',
  toys: './src/assets/images/cat_toys_games_1796019445385.jpg',
  baby: './src/assets/images/cat_baby_maternity_1796019444973.jpg',
  patio: './src/assets/images/cat_patio_garden_1796019445239.jpg',
  artsOffice: './src/assets/images/cat_arts_office_1796019444953.jpg',
  pets: './src/assets/images/cat_pet_supplies_1796019445657.jpg',
  music: './src/assets/images/cat_musical_instruments_1796019445538.jpg',
} as const;

export function getCategoryDefaultImage(categoryName: string): string {
  const name = (categoryName || '').trim().toLowerCase();
  if (!name) return CATEGORY_IMAGE_ASSETS.bagsShoes;

  if (/(toy|game|puzzle|educational|remote control|board game)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.toys;
  }
  if (/(baby|maternity|infant|nursery|feeding|diaper)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.baby;
  }
  if (/(patio|garden|lawn|solar|outdoor light|plant|hose)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.patio;
  }
  if (/(pet|dog|cat|animal|collar|feeder|grooming)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.pets;
  }
  if (/(music|instrument|guitar|mic|microphone|studio gear)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.music;
  }
  if (/(art|craft|sewing|office|school|stationery|desk|writing|personalized)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.artsOffice;
  }
  if (/(food|grocery|coffee|tea|seasoning|spice|honey|pantry)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.foodGrocery;
  }
  if (/(automotive|car |car$|vehicle|dashboard|mount|interior organizer|rain & glass)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.automotive;
  }
  if (/(bag|luggage|suitcase|travel|backpack|wallet|purse|duffel)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.bagsLuggage;
  }
  if (/(shoe|sneaker|slipper|sandal|boot|heel|footwear)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.footwear;
  }
  if (/(men's cloth|mens cloth|polo|denim|hoodie|tees|activewear)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.mensClothing;
  }
  if (/(cloth|fashion|apparel|wear|dress|shirt|kurta|abaya|jacket|jeans|kid|knitwear|loungewear|socks|beanie|outerwear|tops)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.fashion;
  }
  if (/(watch|jewel|ring|bracelet|sunglass|glass|necklace|earring|accessor|holiday gift)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.jewelry;
  }
  if (/(beauty|makeup|cosmetic|skin|hair|personal care|perfume|salon|facial|organizer)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.beauty;
  }
  if (/(phone|mobile|cell|screen|case|charger|cable|power bank|plug|outlet|stand)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.phones;
  }
  if (/(smart home|projector|doorbell|surveillance|home entertainment)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.electronics;
  }
  if (/(electronic|gadget|tech|audio|headphone|speaker|laptop|computer|gaming|cyber|wifi|network)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.electronicsMain;
  }
  if (/(kitchen|appliance|cook|blender|juicer|dining)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.kitchenAppliances;
  }
  if (/(health|household|massage|neck|sleep|oral|teeth|wellness|towel|roller)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.healthHousehold;
  }
  if (/(sport|fitness|gym|exercise|camping|outdoor|cycling|yoga|compression|foot|knee)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.sports;
  }
  if (/(tool|hardware|wrench|diy|repair|glue|adhesive|building|fixture|flashlight)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.toolsAuto;
  }
  if (/(furniture|sofa|chair|bed|table|living|bedroom|bathroom|cushion|pillow)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.furniture;
  }
  if (/(clean|duster|vacuum|floor|faucet|laundry|wash bag|closet)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.cleaningHome;
  }
  if (/(best-selling|recommended|featured|new arrival|flash|free shipping|cash on delivery)/.test(name)) {
    return CATEGORY_IMAGE_ASSETS.bagsShoes;
  }
  return CATEGORY_IMAGE_ASSETS.bagsShoes;
}

export const MEGA_CATEGORIES: CategoryGroup[] = [
  {
    id: 'cat-featured',
    name: 'Featured',
    imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes,
    imageLocked: false,
    sortOrder: 0,
    subcategories: [
      { name: 'Best-Selling Items', accent: '#FB7701', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
      { name: '5-Star Rated', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Cash on Delivery Top Picks', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Under Rs. 1,500', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.cleaningHome },
      { name: 'Flash Home Deals', accent: '#DC2626', imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances },
      { name: 'New Arrivals', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Holiday Gift Deals', accent: '#E11D48', imageUrl: CATEGORY_IMAGE_ASSETS.jewelry },
      { name: 'Cyber Deals', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
    ],
  },
  {
    id: 'cat-home-kitchen',
    name: 'Home & Kitchen',
    imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances,
    imageLocked: false,
    sortOrder: 1,
    subcategories: [
      { name: 'Closet & Laundry Storage', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
      { name: 'Kitchen Gadgets', accent: '#F97316', imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances },
      { name: 'Cleaning Tools', accent: '#0EA5E9', imageUrl: CATEGORY_IMAGE_ASSETS.cleaningHome },
      { name: 'Storage & Organization', accent: '#10B981', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Bedding & Cushions', accent: '#8B5CF6', imageUrl: CATEGORY_IMAGE_ASSETS.furniture },
      { name: 'Coffee & Tea Tools', accent: '#78350F', imageUrl: CATEGORY_IMAGE_ASSETS.foodGrocery },
      { name: 'Bathroom Accessories', accent: '#06B6D4', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
      { name: 'Wall & Home Decor', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
    ],
  },
  {
    id: 'cat-womens-clothing',
    name: "Women's Clothing",
    imageUrl: CATEGORY_IMAGE_ASSETS.fashion,
    imageLocked: false,
    sortOrder: 2,
    subcategories: [
      { name: 'Seasonal Knitwear', accent: '#E11D48', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'Loungewear & Comfort', accent: '#8B5CF6', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'Winter Socks & Wraps', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'Everyday Tops', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
    ],
  },
  {
    id: 'cat-womens-curve',
    name: "Women's Curve Clothing",
    imageUrl: CATEGORY_IMAGE_ASSETS.fashion,
    imageLocked: false,
    sortOrder: 3,
    subcategories: [
      { name: 'Plus Size Dresses', accent: '#DB2777', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'Plus Size Loungewear', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'Plus Size Outerwear', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
    ],
  },
  {
    id: 'cat-womens-shoes',
    name: "Women's Shoes",
    imageUrl: CATEGORY_IMAGE_ASSETS.footwear,
    imageLocked: false,
    sortOrder: 4,
    subcategories: [
      { name: 'Comfort Flats', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.footwear },
      { name: 'Running Sneakers', accent: '#0EA5E9', imageUrl: CATEGORY_IMAGE_ASSETS.footwear },
      { name: 'Home Slippers', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
    ],
  },
  {
    id: 'cat-mens-clothing',
    name: "Men's Clothing",
    imageUrl: CATEGORY_IMAGE_ASSETS.mensClothing,
    imageLocked: false,
    sortOrder: 5,
    subcategories: [
      { name: 'Winter Beanies & Caps', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.mensClothing },
      { name: 'Thermal Socks', accent: '#334155', imageUrl: CATEGORY_IMAGE_ASSETS.mensClothing },
      { name: 'Everyday Tees & Hoodies', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.mensClothing },
      { name: 'Activewear Sets', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.sports },
    ],
  },
  {
    id: 'cat-mens-shoes',
    name: "Men's Shoes",
    imageUrl: CATEGORY_IMAGE_ASSETS.footwear,
    imageLocked: false,
    sortOrder: 6,
    subcategories: [
      { name: 'Sneakers & Trainers', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.footwear },
      { name: 'Shoe Care & Wash Bags', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
      { name: 'EVA Cloud Slippers', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.footwear },
    ],
  },
  {
    id: 'cat-sports-outdoors',
    name: 'Sports & Outdoors',
    imageUrl: CATEGORY_IMAGE_ASSETS.sports,
    imageLocked: false,
    sortOrder: 7,
    subcategories: [
      { name: 'Fitness & Compression', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.sports },
      { name: 'Outdoor Gear', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Cycling Accessories', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.sports },
      { name: 'Camping Lights', accent: '#F59E0B', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
    ],
  },
  {
    id: 'cat-jewelry-accessories',
    name: 'Jewelry & Accessories',
    imageUrl: CATEGORY_IMAGE_ASSETS.jewelry,
    imageLocked: false,
    sortOrder: 8,
    subcategories: [
      { name: 'Wrist Watches', accent: '#0F172A', imageUrl: CATEGORY_IMAGE_ASSETS.jewelry },
      { name: 'Night Vision & Sunglasses', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.jewelry },
      { name: 'Jewelry Organizers', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
    ],
  },
  {
    id: 'cat-beauty-personal-care',
    name: 'Beauty & Personal Care',
    imageUrl: CATEGORY_IMAGE_ASSETS.beauty,
    imageLocked: false,
    sortOrder: 9,
    subcategories: [
      { name: 'Rotating Organizers', accent: '#DB2777', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Hair Brushes & Dye Tools', accent: '#9333EA', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Facial Cleansing', accent: '#0D9488', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Oral & Teeth Care', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
    ],
  },
  {
    id: 'cat-toys-games',
    name: 'Toys & Games',
    imageUrl: CATEGORY_IMAGE_ASSETS.toys,
    imageLocked: false,
    sortOrder: 10,
    subcategories: [
      { name: 'Educational Toys', accent: '#F59E0B', imageUrl: CATEGORY_IMAGE_ASSETS.toys },
      { name: 'Remote Control Gadgets', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.toys },
      { name: 'Puzzle & Board Games', accent: '#10B981', imageUrl: CATEGORY_IMAGE_ASSETS.toys },
    ],
  },
  {
    id: 'cat-automotive',
    name: 'Automotive',
    imageUrl: CATEGORY_IMAGE_ASSETS.automotive,
    imageLocked: false,
    sortOrder: 11,
    subcategories: [
      { name: 'Car Phone Mounts', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.automotive },
      { name: 'Rain & Glass Repellent', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.automotive },
      { name: 'Interior Organizers', accent: '#475569', imageUrl: CATEGORY_IMAGE_ASSETS.automotive },
    ],
  },
  {
    id: 'cat-kids-fashion',
    name: "Kids' Fashion",
    imageUrl: CATEGORY_IMAGE_ASSETS.fashion,
    imageLocked: false,
    sortOrder: 12,
    subcategories: [
      { name: 'Kids Sets & Hoodies', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
      { name: 'School Backpacks', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.bagsLuggage },
      { name: 'Winter Accessories', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.fashion },
    ],
  },
  {
    id: 'cat-baby-maternity',
    name: 'Baby & Maternity',
    imageUrl: CATEGORY_IMAGE_ASSETS.baby,
    imageLocked: false,
    sortOrder: 13,
    subcategories: [
      { name: 'Baby Care Organizers', accent: '#F43F5E', imageUrl: CATEGORY_IMAGE_ASSETS.baby },
      { name: 'Safety Corner Guards', accent: '#0EA5E9', imageUrl: CATEGORY_IMAGE_ASSETS.baby },
      { name: 'Feeding Essentials', accent: '#10B981', imageUrl: CATEGORY_IMAGE_ASSETS.baby },
    ],
  },
  {
    id: 'cat-bags-luggage',
    name: 'Bags & Luggage',
    imageUrl: CATEGORY_IMAGE_ASSETS.bagsLuggage,
    imageLocked: false,
    sortOrder: 14,
    subcategories: [
      { name: 'Travel Organizers', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.bagsLuggage },
      { name: 'Shoe Storage Bags', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
      { name: 'Laptop Backpacks', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.bagsLuggage },
    ],
  },
  {
    id: 'cat-patio-garden',
    name: 'Patio, Lawn & Garden',
    imageUrl: CATEGORY_IMAGE_ASSETS.patio,
    imageLocked: false,
    sortOrder: 15,
    subcategories: [
      { name: 'Solar Wall Lights', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Garden Hose & Tools', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Outdoor Seating', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.furniture },
    ],
  },
  {
    id: 'cat-arts-crafts',
    name: 'Arts, Crafts & Sewing',
    imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice,
    imageLocked: false,
    sortOrder: 16,
    subcategories: [
      { name: 'DIY Kits & Adhesives', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
      { name: 'Sewing Organizers', accent: '#DB2777', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
    ],
  },
  {
    id: 'cat-electronics',
    name: 'Electronics',
    imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain,
    imageLocked: false,
    sortOrder: 17,
    subcategories: [
      { name: 'Mini Projectors', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: '65W GaN Charging Hubs', accent: '#0D9488', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Bluetooth Audio', accent: '#4F46E5', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
    ],
  },
  {
    id: 'cat-tools-home',
    name: 'Tools & Home Improvement',
    imageUrl: CATEGORY_IMAGE_ASSETS.toolsAuto,
    imageLocked: false,
    sortOrder: 18,
    subcategories: [
      { name: 'Lighting & Ceiling Fans', accent: '#F59E0B', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: 'Holiday Lighting', accent: '#E11D48', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Building Supplies', accent: '#64748B', imageUrl: CATEGORY_IMAGE_ASSETS.toolsAuto },
      { name: 'Hardware & Adhesives', accent: '#DC2626', imageUrl: CATEGORY_IMAGE_ASSETS.toolsAuto },
      { name: 'Outdoor Lighting', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Flashlights', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.toolsAuto },
      { name: 'Bath Fixtures', accent: '#06B6D4', imageUrl: CATEGORY_IMAGE_ASSETS.cleaningHome },
      { name: 'Hand Tools & Wrenches', accent: '#475569', imageUrl: CATEGORY_IMAGE_ASSETS.toolsAuto },
    ],
  },
  {
    id: 'cat-appliances',
    name: 'Appliances',
    imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances,
    imageLocked: false,
    sortOrder: 19,
    subcategories: [
      { name: 'Fans & Air Conditioners', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Hair Care Electronics', accent: '#DB2777', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Electric Massagers', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
      { name: 'Kitchen Appliances', accent: '#F97316', imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances },
      { name: 'Vacuums & Floor Care', accent: '#334155', imageUrl: CATEGORY_IMAGE_ASSETS.cleaningHome },
      { name: 'Laundry Supplies', accent: '#EAB308', imageUrl: CATEGORY_IMAGE_ASSETS.bagsShoes },
      { name: 'Juicers & Food Processors', accent: '#FB7701', imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances },
      { name: 'Oral Care Electronics', accent: '#0EA5E9', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
    ],
  },
  {
    id: 'cat-office-school',
    name: 'Office & School Supplies',
    imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice,
    imageLocked: false,
    sortOrder: 20,
    subcategories: [
      { name: 'Personalized Products', accent: '#6366F1', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
      { name: 'Office & School Supplies', accent: '#4F46E5', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
      { name: 'Office Electronics', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Writing Supplies', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
      { name: 'Storage & Organization', accent: '#059669', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Desk Accessories', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
    ],
  },
  {
    id: 'cat-health-household',
    name: 'Health & Household',
    imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold,
    imageLocked: false,
    sortOrder: 21,
    subcategories: [
      { name: 'Beauty & Organizers', accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
      { name: 'Household & Cleaning', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.cleaningHome },
      { name: 'Oral Care Products', accent: '#06B6D4', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
      { name: 'Neck & Sleep Comfort', accent: '#6366F1', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
      { name: 'Electric Massagers', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.healthHousehold },
      { name: 'Foot Health & Rollers', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.sports },
    ],
  },
  {
    id: 'cat-pet-supplies',
    name: 'Pet Supplies',
    imageUrl: CATEGORY_IMAGE_ASSETS.pets,
    imageLocked: false,
    sortOrder: 22,
    subcategories: [
      { name: 'Pet Beds & Bedding', accent: '#B45309', imageUrl: CATEGORY_IMAGE_ASSETS.pets },
      { name: 'Pet Cleaning & Grooming', accent: '#0D9488', imageUrl: CATEGORY_IMAGE_ASSETS.pets },
      { name: 'Bowls & Feeders', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.pets },
      { name: 'Collars & Harnesses', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.pets },
    ],
  },
  {
    id: 'cat-cell-phones',
    name: 'Cell Phones & Accessories',
    imageUrl: CATEGORY_IMAGE_ASSETS.phones,
    imageLocked: false,
    sortOrder: 23,
    subcategories: [
      { name: 'Screen Protectors', accent: '#1E293B', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Cases & Holsters', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Chargers & GaN Hubs', accent: '#0D9488', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Cables & Adapters', accent: '#4338CA', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Power Banks', accent: '#15803D', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Phone Stands', accent: '#64748B', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Wireless Chargers', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
    ],
  },
  {
    id: 'cat-smart-home',
    name: 'Smart Home',
    imageUrl: CATEGORY_IMAGE_ASSETS.electronics,
    imageLocked: false,
    sortOrder: 24,
    subcategories: [
      { name: 'Smartwatch & Accessories', accent: '#0F172A', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Smart Lighting', accent: '#F59E0B', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: 'Security & Surveillance', accent: '#DC2626', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: 'Smart Devices & Projectors', accent: '#2563EB', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: 'Home Entertainment', accent: '#7C3AED', imageUrl: CATEGORY_IMAGE_ASSETS.electronics },
      { name: 'WiFi & Networking', accent: '#0284C7', imageUrl: CATEGORY_IMAGE_ASSETS.electronicsMain },
      { name: 'Smart Doorbells & Locks', accent: '#059669', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
      { name: 'Plugs & Outlets', accent: '#475569', imageUrl: CATEGORY_IMAGE_ASSETS.phones },
    ],
  },
  {
    id: 'cat-musical',
    name: 'Musical Instruments',
    imageUrl: CATEGORY_IMAGE_ASSETS.music,
    imageLocked: false,
    sortOrder: 25,
    subcategories: [
      { name: 'Mini Microphones', accent: '#0F172A', imageUrl: CATEGORY_IMAGE_ASSETS.music },
      { name: 'Guitar & Studio Gear', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.music },
    ],
  },
  {
    id: 'cat-food-grocery',
    name: 'Food & Grocery',
    imageUrl: CATEGORY_IMAGE_ASSETS.foodGrocery,
    imageLocked: false,
    sortOrder: 26,
    subcategories: [
      { name: 'Kitchen Seasoning Bags', accent: '#16A34A', imageUrl: CATEGORY_IMAGE_ASSETS.foodGrocery },
      { name: 'Tea & Coffee Accessories', accent: '#78350F', imageUrl: CATEGORY_IMAGE_ASSETS.foodGrocery },
    ],
  },
  {
    id: 'cat-furniture',
    name: 'Furniture',
    imageUrl: CATEGORY_IMAGE_ASSETS.furniture,
    imageLocked: false,
    sortOrder: 27,
    subcategories: [
      { name: 'Living Room Furniture', accent: '#D97706', imageUrl: CATEGORY_IMAGE_ASSETS.furniture },
      { name: 'Patio Furniture', accent: '#059669', imageUrl: CATEGORY_IMAGE_ASSETS.patio },
      { name: 'Bedroom Furniture', accent: '#4F46E5', imageUrl: CATEGORY_IMAGE_ASSETS.furniture },
      { name: 'Kitchen & Dining Furniture', accent: '#EA580C', imageUrl: CATEGORY_IMAGE_ASSETS.kitchenAppliances },
      { name: 'Home Office Furniture', accent: '#334155', imageUrl: CATEGORY_IMAGE_ASSETS.artsOffice },
      { name: "Kids' & Baby Furniture", accent: '#EC4899', imageUrl: CATEGORY_IMAGE_ASSETS.baby },
      { name: 'Bathroom Furniture', accent: '#06B6D4', imageUrl: CATEGORY_IMAGE_ASSETS.beauty },
    ],
  },
];

export const QUICK_FILTER_TABS = [
  { label: 'Recommended', tag: '' },
  { label: 'Best-Selling', tag: 'hot' },
  { label: 'Holiday Gift Deals', tag: 'gift' },
  { label: 'Free Shipping', tag: 'cod' },
  { label: 'Cyber Deals', tag: 'deal' },
  { label: 'Home & Kitchen', tag: '' },
  { label: 'Smart Home', tag: '' },
  { label: 'Appliances', tag: '' },
  { label: 'Furniture', tag: '' },
  { label: 'Cell Phones & Accessories', tag: '' },
  { label: 'Health & Household', tag: '' },
  { label: 'Tools & Home Improvement', tag: '' },
  { label: "Men's Shoes", tag: '' },
  { label: 'Sports & Outdoors', tag: '' },
];

export const PAKISTAN_CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Sialkot',
  'Gujranwala',
  'Hyderabad',
  'Bahawalpur',
  'Sargodha',
  'Abbottabad',
  'Other City (Pakistan)',
];

/**
 * Complete product listing extracted directly from the user's two screen recordings:
 * 1) Storefront categories, holiday deals, home & garden, lighting, and furniture video
 * 2) Product page & Explore your interests grid video
 */
export const INITIAL_SEED_PRODUCTS: Product[] = [
  {
    id: 'zm-shoe-wash-bag',
    title: 'Sturdy Washing Machine Bag for Shoes of Every Kind - Features a Zipper Closure And a Soft, Protective Interior, Perfect for Sneakers And Everyday Footwear',
    brand: 'JYNOR',
    category: 'Home & Kitchen',
    subcategory: 'Closet & Laundry Storage',
    description:
      'Protect your sneakers and washing machine drum simultaneously. Features 1,200+ internal plush chenille microfibers for 360-degree friction cleaning, heavy-duty anti-opening zipper lock, and hanging drying loop. Reusable and safe for mesh, canvas, and casual shoes.',
    pricePkr: 1746,
    originalPricePkr: 3005,
    discountPercent: 43,
    stock: 145,
    soldCount: 137520,
    rating: 4.9,
    reviewCount: 137520,
    imageUrl: './src/assets/images/product_shoe_washing_bag_1795872664971.jpg',
    gallery: [
      './src/assets/images/product_shoe_washing_bag_1795872664971.jpg',
      makeStudioSvgDataUri('#FEF9C3', '#FEF08A', '#EAB308', '1200+ INTERNAL FIBERS', 'shoe_bag'),
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#FB7701', 'FREE YOUR HANDS WASHING', 'wrench'),
      makeStudioSvgDataUri('#FFFBEB', '#FDE68A', '#D97706', '39CM X 19CM UNIVERSAL FIT', 'roller'),
    ],
    colors: ['Yellow', 'Cool Gray', 'Sky Blue'],
    specs: {
      Material: 'Polyester Chenille Microfiber',
      'Item Shape': 'Oval Cylinder',
      'Recommended Usage': 'Sneakers, Casual & Canvas Shoes',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '#2 Best-Selling Item in Closet & Laundry',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-makeup-organizer-360',
    title: '360° Rotating Makeup Organizer - 1pc Large Capacity Adjustable Skincare & Perfume Countertop Storage Rack',
    brand: 'LUXEVANITY',
    category: 'Health & Household',
    subcategory: 'Beauty & Organizers',
    description:
      'Quiet 360-degree swivel vanity organizer with adjustable shelf heights to fit tall serum bottles, perfumes, lipsticks, and makeup brushes cleanly on your dressing table or bathroom counter.',
    pricePkr: 2002,
    originalPricePkr: 3399,
    discountPercent: 41,
    stock: 92,
    soldCount: 37414,
    rating: 4.8,
    reviewCount: 1890,
    imageUrl: './src/assets/images/product_makeup_organizer_1795872666695.jpg',
    gallery: [
      './src/assets/images/product_makeup_organizer_1795872666695.jpg',
      makeStudioSvgDataUri('#FFFBEB', '#FEF3C7', '#D97706', '360° SMOOTH ROTATION', 'organizer'),
      makeStudioSvgDataUri('#FDF2F8', '#FCE7F3', '#DB2777', 'ADJUSTABLE TIERS', 'organizer'),
    ],
    colors: ['Cream Ivory', 'Clear Crystal', 'Matte Black'],
    specs: {
      Material: 'Thickened PET + ABS',
      Rotation: '360° Silent Bearing Base',
      Layers: 'Adjustable Multi-Tier',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Top Rated in Beauty Organizers',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-privacy-screen-3pcs',
    title: '3pcs Anti-Spy Privacy Screen Protector with Alignment Frame - 9H Tempered Glass Full Coverage',
    brand: 'SHIELDPRO',
    category: 'Cell Phones & Accessories',
    subcategory: 'Screen Protectors',
    description:
      '28-degree anti-peep privacy filter keeps your banking, WhatsApp chats, and screen content visible only to you. Includes auto-dust alignment installation frame for bubble-free application in 10 seconds.',
    pricePkr: 701,
    originalPricePkr: 1195,
    discountPercent: 41,
    stock: 320,
    soldCount: 96257,
    rating: 4.7,
    reviewCount: 3140,
    imageUrl: './src/assets/images/product_privacy_screen_kit_1795872667345.jpg',
    gallery: [
      './src/assets/images/product_privacy_screen_kit_1795872667345.jpg',
      makeStudioSvgDataUri('#F1F5F9', '#E2E8F0', '#0F172A', '28° ANTI-SPY PRIVACY', 'screen'),
    ],
    colors: ['iPhone 15/16 Pro', 'iPhone 13/14', 'Samsung S24/A55'],
    specs: {
      Hardness: '9H Tempered Glass',
      Pack: '3 Pieces + Alignment Tray',
      Coating: 'Oleophobic Anti-Fingerprint',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '#1 Best-Selling in Screen Protectors',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-retractable-duster',
    title: '1pc Retractable Microfiber Ceiling Fan & Gap Duster - Bendable Washable Telescopic Pole 250cm',
    brand: 'CLEANMAX',
    category: 'Home & Kitchen',
    subcategory: 'Cleaning Tools',
    description:
      'Reach high ceiling fans, AC vents, curtain rods, and under-sofa gaps effortlessly without a ladder. Electro-static microfiber head traps dust without scattering and detaches for easy washing.',
    pricePkr: 1874,
    originalPricePkr: 2896,
    discountPercent: 35,
    stock: 110,
    soldCount: 101099,
    rating: 4.8,
    reviewCount: 2450,
    imageUrl: './src/assets/images/product_retractable_duster_1795872667700.jpg',
    gallery: [
      './src/assets/images/product_retractable_duster_1795872667700.jpg',
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#0284C7', 'EXTENDS UP TO 250CM', 'duster'),
    ],
    colors: ['Steel Gray', 'Nordic Blue'],
    specs: {
      PoleMaterial: 'Stainless Steel Telescopic',
      MaxLength: '250 cm (98 inches)',
      Head: 'Bendable Washable Microfiber',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '100K+ Sold · Home & Kitchen',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-teeth-whitening-powder',
    title: '5D Teeth Whitening Powder with Soft Bamboo Toothbrush - Mint Flavor Fresh Breath Oral Care',
    brand: 'PEARLYPRO',
    category: 'Health & Household',
    subcategory: 'Oral Care Products',
    description:
      'Gentle daily polishing tooth powder formulated with mild mint extract to help lift coffee, tea, and everyday surface stains while freshening breath. Includes soft-bristle brush.',
    pricePkr: 1251,
    originalPricePkr: 2150,
    discountPercent: 42,
    stock: 195,
    soldCount: 91819,
    rating: 4.8,
    reviewCount: 3680,
    imageUrl: makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#0284C7', '5D TEETH WHITENING KIT', 'teeth'),
    gallery: [
      makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#0284C7', '5D TEETH WHITENING KIT', 'teeth'),
      makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#16A34A', 'FRESH MINT EXTRACT', 'teeth'),
    ],
    colors: ['Mint Whitening Set', '2-Pack Bundle'],
    specs: {
      Flavor: 'Cool Fresh Mint',
      Weight: '50g Jar + Soft Brush',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '91K+ Sold · Oral Care',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-lazy-bean-bag-sofa',
    title: '1pc Large Size Lazy Air Sofa Chair, PVC Bean Bag Sofa, Suitable for Indoor and Outdoor Seating',
    brand: 'COLORFUN',
    category: 'Furniture',
    subcategory: 'Living Room Furniture',
    description:
      'Ergonomic oversized lounge chair designed for full back and lumbar support. Soft skin-friendly flocking with heavy-duty waterproof PVC base and 160 lbs capacity for living rooms, dorms, or outdoor lounging.',
    pricePkr: 7729,
    originalPricePkr: 13592,
    discountPercent: 43,
    stock: 28,
    soldCount: 8740,
    rating: 4.6,
    reviewCount: 5312,
    imageUrl: './src/assets/images/product_bean_bag_sofa_1795872668054.jpg',
    gallery: [
      './src/assets/images/product_bean_bag_sofa_1795872668054.jpg',
      makeStudioSvgDataUri('#FEF2F2', '#FECACA', '#DC2626', 'WEIGHT CAPACITY: 160 LBS', 'sofa_navy'),
      makeStudioSvgDataUri('#FFF7ED', '#FED7AA', '#EA580C', 'EASY TO CARRY & STORE', 'sofa_camping'),
      makeStudioSvgDataUri('#EFF6FF', '#BFDBFE', '#2563EB', '95CM X 100CM COMFORT', 'sofa_pump'),
    ],
    colors: ['Warm Beige', 'Bright Red', 'Orange', 'Green', 'Brown', 'Blue'],
    specs: {
      Material: 'Polyvinyl Chloride + Flocking',
      Dimensions: '95cm x 100cm x 75cm',
      'Operation Instruction': 'Wipe With Dry Cloth',
      'Recommended Usage': 'Indoor & Outdoor Multipurpose',
    },
    badgeText: '#2 Top Rated in Living Room Furniture',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-mini-smart-projector',
    title: 'Mini Portable Projector, LED Micro Home Theater 1080P Supported Projector with HDMI, USB & Remote',
    brand: 'LUMINIS',
    category: 'Smart Home',
    subcategory: 'Mini Projectors',
    description:
      'Turn any bedroom wall into a 130-inch home cinema. Compact portable LED projector with built-in Hi-Fi speaker, low-noise cooling, keystone correction, and seamless HDMI/USB/phone mirroring compatibility.',
    pricePkr: 7556,
    originalPricePkr: 12990,
    discountPercent: 42,
    stock: 41,
    soldCount: 18420,
    rating: 4.8,
    reviewCount: 158,
    imageUrl: './src/assets/images/product_mini_projector_1795872667550.jpg',
    gallery: [
      './src/assets/images/product_mini_projector_1795872667550.jpg',
      makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#2563EB', '130" CINEMA PROJECTION', 'projector'),
    ],
    colors: ['Matte White', 'Graphite Black'],
    specs: {
      Resolution: '1080P Full HD Supported',
      ProjectionSize: '40 to 130 Inches',
      Ports: 'HDMI / USB / AV / 3.5mm Audio',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Home Entertainment',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-portable-juicer-blender',
    title: 'Picking Juicer Portable Small Charging Juicing Cup - 6 Blades USB Rechargeable Blender (400ml)',
    brand: 'VITAMIXPRO',
    category: 'Appliances',
    subcategory: 'Juicers & Food Processors',
    description:
      'Blend fresh mango shakes, protein smoothies, and iced coffee anywhere in 35 seconds. Features 6 high-torque stainless steel blades, food-grade BPA-free bottle, and USB-C rechargeable battery.',
    pricePkr: 2499,
    originalPricePkr: 4200,
    discountPercent: 40,
    stock: 85,
    soldCount: 32422,
    rating: 4.7,
    reviewCount: 1940,
    imageUrl: makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#FB7701', 'USB-C JUICER BLENDER', 'blender'),
    gallery: [
      makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#FB7701', 'USB-C JUICER BLENDER', 'blender'),
      makeStudioSvgDataUri('#ECFDF5', '#D1FAE5', '#10B981', '6-BLADE HIGH TORQUE', 'blender'),
    ],
    colors: ['Sunset Orange', 'Mint Green', 'Pearl Pink'],
    specs: {
      Capacity: '400ml BPA-Free',
      Blades: '6x 304 Stainless Steel',
      Battery: '2000mAh USB-C Rechargeable',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Appliance',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-aurora-night-lamp',
    title: '1pc Aurora Projection Lamp, Night Light with 16 RGB Colors & Wireless Remote for Bedroom Decor',
    brand: 'STARGLOW',
    category: 'Smart Home',
    subcategory: 'Smart Lighting',
    description:
      'Transform your room into a calming northern lights sanctuary. 16 vivid RGB aurora wave colors, adjustable brightness, timer function, and wireless remote control.',
    pricePkr: 2385,
    originalPricePkr: 3850,
    discountPercent: 38,
    stock: 74,
    soldCount: 7175,
    rating: 4.9,
    reviewCount: 830,
    imageUrl: makeStudioSvgDataUri('#EEF2FF', '#E0E7FF', '#6366F1', 'AURORA PROJECTION LAMP', 'lamp'),
    gallery: [
      makeStudioSvgDataUri('#EEF2FF', '#E0E7FF', '#6366F1', 'AURORA PROJECTION LAMP', 'lamp'),
    ],
    colors: ['16-Color RGB Cube', 'Ocean Wave'],
    specs: {
      Power: 'USB 5V Low Energy LED',
      Control: 'Touch + Wireless Remote',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '5-Star Gift',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-solar-wall-light',
    title: '1pc+ Multicolor Solar Dual Head Wall Light - Motion Sensor Waterproof IP65 Outdoor Security Lamp',
    brand: 'SUNGUARD',
    category: 'Tools & Home Improvement',
    subcategory: 'Outdoor Lighting',
    description:
      'Zero electricity bills! High-efficiency monocrystalline solar panel charges during the day and illuminates your gate, driveway, or lawn automatically when motion is detected at night.',
    pricePkr: 1827,
    originalPricePkr: 2950,
    discountPercent: 38,
    stock: 130,
    soldCount: 15890,
    rating: 4.8,
    reviewCount: 126,
    imageUrl: makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#EAB308', 'SOLAR MOTION WALL LIGHT', 'solar'),
    gallery: [
      makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#EAB308', 'SOLAR MOTION WALL LIGHT', 'solar'),
    ],
    colors: ['Warm White', 'Cool Daylight'],
    specs: {
      Waterproof: 'IP65 All-Weather',
      Sensor: '120° PIR Motion Detection',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'IP65 Waterproof',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-gan-65w-charging-hub',
    title: '12-Port 65W USB Fast Charging Station Hub - Desktop Power Strip for Phones, Tablets & Laptops',
    brand: 'VOLTCORE',
    category: 'Cell Phones & Accessories',
    subcategory: 'Chargers & GaN Hubs',
    description:
      'Charge laptops, tablets, iPhones, and Android devices simultaneously from a single compact 65W GaN desktop station with smart temperature protection and surge guard.',
    pricePkr: 1179,
    originalPricePkr: 2090,
    discountPercent: 43,
    stock: 64,
    soldCount: 100400,
    rating: 4.9,
    reviewCount: 14178,
    imageUrl: makeStudioSvgDataUri('#F0FDFA', '#CCFBF1', '#0D9488', '65W GAN FAST HUB', 'charger'),
    gallery: [
      makeStudioSvgDataUri('#F0FDFA', '#CCFBF1', '#0D9488', '65W GAN FAST HUB', 'charger'),
    ],
    colors: ['Graphite Gray', 'Matte Black'],
    specs: {
      Output: '65W PD 3.0 + QC 4.0',
      Ports: 'USB-C + USB-A Fast Ports',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Hubs & Adapters',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-neck-travel-pillow',
    title: 'Portable Inflatable U-Shaped Neck Support Pillow - Ergonomic Cervical Relief for Travel & Office',
    brand: 'COMFORTREST',
    category: 'Health & Household',
    subcategory: 'Neck & Sleep Comfort',
    description:
      'Ergonomic U-shaped support contours naturally to your neck to relieve stiffness during long drives, flights, or desk work. Soft washable velvet finish.',
    pricePkr: 830,
    originalPricePkr: 1495,
    discountPercent: 44,
    stock: 180,
    soldCount: 24310,
    rating: 4.7,
    reviewCount: 4000,
    imageUrl: makeStudioSvgDataUri('#F5F3FF', '#EDE9FE', '#7C3AED', 'ERGONOMIC NECK PILLOW', 'pillow'),
    gallery: [
      makeStudioSvgDataUri('#F5F3FF', '#EDE9FE', '#7C3AED', 'ERGONOMIC NECK PILLOW', 'pillow'),
    ],
    colors: ['Slate Gray', 'Navy Blue', 'Charcoal'],
    specs: {
      Core: 'Ergonomic Contoured Support',
      Cover: 'Soft Velvet Finish',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Bedding',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-foot-massage-roller',
    title: 'Foot Massage Roller Deep Tissue Acupressure Relief Wheel for Plantar Fasciitis & Heel Comfort',
    brand: 'RELAXHAB',
    category: 'Health & Household',
    subcategory: 'Foot Health & Rollers',
    description:
      'Targeted acupressure nubs stimulate blood circulation and relieve tired arches, heels, and calves after standing or walking all day.',
    pricePkr: 961,
    originalPricePkr: 1997,
    discountPercent: 51,
    stock: 115,
    soldCount: 5420,
    rating: 4.8,
    reviewCount: 25,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#FB7701', 'FOOT MASSAGE ROLLER', 'roller'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#FB7701', 'FOOT MASSAGE ROLLER', 'roller'),
    ],
    colors: ['Charcoal Gray', 'Teal'],
    specs: {
      Material: 'High-Density TPR + Bearing Core',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Foot Health',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-smartwatch-amoled',
    title: "Men's Luxurious Business Round Quartz Watch with Waterproof Leather Strap",
    brand: 'CHRONOFIT',
    category: 'Smart Home',
    subcategory: 'Smartwatch & Accessories',
    description:
      'Sleek stainless-steel executive watch with scratch-resistant mineral crystal glass, luminous hands, and comfortable breathable strap suitable for office and formal wear.',
    pricePkr: 1006,
    originalPricePkr: 1715,
    discountPercent: 41,
    stock: 52,
    soldCount: 67000,
    rating: 4.8,
    reviewCount: 4339,
    imageUrl: makeStudioSvgDataUri('#F1F5F9', '#E2E8F0', '#FB7701', 'LUXURY BUSINESS WATCH', 'watch'),
    gallery: [
      makeStudioSvgDataUri('#F1F5F9', '#E2E8F0', '#FB7701', 'LUXURY BUSINESS WATCH', 'watch'),
    ],
    colors: ['Obsidian Black', 'Silver Titanium', 'Starlight Gold'],
    specs: {
      Dial: '42mm Classic Round',
      WaterResistance: 'Daily Splash Resistant',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: "Best-Selling Item in Men's Watches",
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-multi-spline-wrench',
    title: 'Multi-Functional 48-in-1 Universal Spline Wrench - 360° Rotating Swivel Head Heavy-Duty Chrome Steel',
    brand: 'IRONGRIP',
    category: 'Tools & Home Improvement',
    subcategory: 'Hand Tools & Wrenches',
    description:
      'Replaces an entire toolbox! Fits spline bolts, 6-point, 12-point, Torx, square, and damaged nuts from 8mm to 19mm. Non-slip ergonomic rubber grip.',
    pricePkr: 436,
    originalPricePkr: 741,
    discountPercent: 41,
    stock: 95,
    soldCount: 18000,
    rating: 4.8,
    reviewCount: 1753,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#DC2626', '48-IN-1 SWIVEL WRENCH', 'wrench'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#DC2626', '48-IN-1 SWIVEL WRENCH', 'wrench'),
    ],
    colors: ['Red/Black Grip'],
    specs: {
      Material: 'Forged Chrome-Vanadium Steel',
      Sizes: '8mm to 19mm Metric & SAE',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Hand Tools',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-3d-sleep-mask',
    title: '1pc Sleep Mask, 3D Deep Contour Eye Mask - Total Light Blackout Memory Foam for Deep Rest',
    brand: 'SERENESLEEP',
    category: 'Health & Household',
    subcategory: 'Neck & Sleep Comfort',
    description:
      '100% total light-blocking 3D contoured eye cups leave zero pressure on eyelashes while you blink freely. Ultra-soft breathable ice-silk lining with adjustable strap.',
    pricePkr: 581,
    originalPricePkr: 990,
    discountPercent: 41,
    stock: 240,
    soldCount: 23000,
    rating: 4.9,
    reviewCount: 195,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#4F46E5', '3D BLACKOUT EYE MASK', 'sleep'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#4F46E5', '3D BLACKOUT EYE MASK', 'sleep'),
    ],
    colors: ['Midnight Black', 'Deep Navy'],
    specs: {
      Material: 'Slow-Rebound Foam + Ice Silk',
      LightBlocking: '100% Blackout Seal',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Health Care',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-shoe-cleaning-brush-kit',
    title: '1pc Shoe Washing Bag for Washing Machine - Heavy Duty Mesh Sneaker Wash Pouch & Care Bundle',
    brand: 'JYNOR',
    category: "Men's Shoes",
    subcategory: 'Shoe Care & Wash Bags',
    description:
      'Keep white sneakers looking showroom fresh. Includes protective mesh wash pouch, soft-bristle outsole brush, and cedar-scent shoe freshener capsules.',
    pricePkr: 1319,
    originalPricePkr: 2948,
    discountPercent: 55,
    stock: 112,
    soldCount: 8420,
    rating: 4.7,
    reviewCount: 823,
    imageUrl: './src/assets/images/product_shoe_washing_bag_1795872664971.jpg',
    gallery: [
      './src/assets/images/product_shoe_washing_bag_1795872664971.jpg',
    ],
    colors: ['Yellow Bundle'],
    specs: {
      Includes: 'Wash Bag + Brush + Freshener',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Bundle Deal · Star Seller',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  // --- Additional Products from Video 1 (Holiday Lighting, Decor & Bean Bag Sofas) ---
  {
    id: 'zm-snowflake-fairy-lights',
    title: '1 String of Christmas Snowflake Fairy Lights - 6m 40 LEDs Warm White Battery Decor Garland',
    brand: 'GLOWFEST',
    category: 'Tools & Home Improvement',
    subcategory: 'Holiday Lighting',
    description:
      'Delicate warm-white LED snowflake fairy string lights for bedrooms, balconies, weddings, and festive walls. Low-heat safe copper wire with steady and twinkle modes.',
    pricePkr: 1199,
    originalPricePkr: 1990,
    discountPercent: 40,
    stock: 160,
    soldCount: 13243,
    rating: 4.8,
    reviewCount: 1240,
    imageUrl: makeStudioSvgDataUri('#0F172A', '#1E293B', '#FDE047', 'SNOWFLAKE FAIRY LIGHTS', 'lights'),
    gallery: [
      makeStudioSvgDataUri('#0F172A', '#1E293B', '#FDE047', 'SNOWFLAKE FAIRY LIGHTS', 'lights'),
    ],
    colors: ['Warm White', 'Cool White', 'Multicolor'],
    specs: {
      Length: '6 Meters (40 LEDs)',
      Power: 'Battery / USB Dual Mode',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Holiday Gift Deals',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-10m-led-string-lights',
    title: '1pc, 10m/32.8ft 100 LEDs Indoor Outdoor Warm String Lights Waterproof Copper Wire',
    brand: 'GLOWFEST',
    category: 'Tools & Home Improvement',
    subcategory: 'Holiday Lighting',
    description:
      'Flexible 10-meter 100-LED waterproof fairy string light for patios, indoor curtains, Ramadan, Eid, and cozy bedroom accents.',
    pricePkr: 888,
    originalPricePkr: 1599,
    discountPercent: 44,
    stock: 210,
    soldCount: 91000,
    rating: 4.8,
    reviewCount: 2246,
    imageUrl: makeStudioSvgDataUri('#1E1B4B', '#312E81', '#FBBF24', '10M 100 LED STRING LIGHTS', 'lights'),
    gallery: [
      makeStudioSvgDataUri('#1E1B4B', '#312E81', '#FBBF24', '10M 100 LED STRING LIGHTS', 'lights'),
    ],
    colors: ['Warm Amber (10m)', 'Warm White (20m)'],
    specs: {
      Length: '10 Meters / 32.8 ft',
      Protection: 'IP65 Waterproof Wire',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '91K+ Sold · Cyber Deals',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-ceramic-coasters-6pcs',
    title: 'Festive Ceramic Absorbent Coasters 6pcs Set with Metal Holder for Coffee & Dining Table',
    brand: 'CRAFTNEST',
    category: 'Home & Kitchen',
    subcategory: 'Coffee & Tea Tools',
    description:
      'Set of 6 absorbent cork-backed ceramic drink coasters with iron rack holder. Protects wooden tables from hot tea mugs and cold condensation rings.',
    pricePkr: 760,
    originalPricePkr: 1290,
    discountPercent: 41,
    stock: 95,
    soldCount: 1290,
    rating: 4.7,
    reviewCount: 196,
    imageUrl: makeStudioSvgDataUri('#FFFBEB', '#FEF3C7', '#DC2626', 'CERAMIC COASTERS 6PCS', 'coaster'),
    gallery: [
      makeStudioSvgDataUri('#FFFBEB', '#FEF3C7', '#DC2626', 'CERAMIC COASTERS 6PCS', 'coaster'),
    ],
    colors: ['Botanical 6-Pack', 'Classic Gold Rim'],
    specs: {
      Pack: '6 Coasters + Metal Rack',
      Backing: 'Anti-Slip Natural Cork',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Tea & Tableware Deal',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-3d-dolphin-night-lamp',
    title: 'USB 3D Glowing Dolphin Creative Night Light Acrylic Warm LED Table Lamp Gift',
    brand: 'STARGLOW',
    category: 'Smart Home',
    subcategory: 'Smart Lighting',
    description:
      'Optical 3D engraved acrylic dolphin lamp sitting on a warm wood-grain USB LED base. Ideal bedside night light and gift item.',
    pricePkr: 1924,
    originalPricePkr: 3200,
    discountPercent: 40,
    stock: 72,
    soldCount: 8300,
    rating: 4.8,
    reviewCount: 1175,
    imageUrl: makeStudioSvgDataUri('#0F172A', '#1E293B', '#38BDF8', '3D DOLPHIN NIGHT LAMP', 'dolphin'),
    gallery: [
      makeStudioSvgDataUri('#0F172A', '#1E293B', '#38BDF8', '3D DOLPHIN NIGHT LAMP', 'dolphin'),
    ],
    colors: ['Warm LED Base', 'Tri-Color Touch'],
    specs: {
      Material: 'Optical Acrylic + ABS Base',
      Power: 'USB 5V Low Energy',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Top Gift Pick',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-navy-inflatable-beanbag',
    title: '1pc Extra Large Inflatable Lazy Flocking Bean Bag Sofa Chair (Royal Navy)',
    brand: 'COLORFUN',
    category: 'Furniture',
    subcategory: 'Bedroom Furniture',
    description:
      'Deep navy oversized flocked inflatable bean bag sofa for bedrooms, gaming setups, and lounging. Packs flat when deflated.',
    pricePkr: 6521,
    originalPricePkr: 11400,
    discountPercent: 43,
    stock: 34,
    soldCount: 3370,
    rating: 4.7,
    reviewCount: 337,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#1E3A8A', 'NAVY LAZY BEAN BAG', 'sofa_navy'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#1E3A8A', 'NAVY LAZY BEAN BAG', 'sofa_navy'),
      './src/assets/images/product_bean_bag_sofa_1795872668054.jpg',
    ],
    colors: ['Royal Navy', 'Charcoal Gray'],
    specs: {
      Material: 'Heavy PVC + Velvet Flocking',
      Capacity: '150 kg',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Living Room & Gaming',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-camping-contrasting-sofa',
    title: '1pc Black and Orange Contrasting Color Camping Inflatable Lounge Sofa Chair',
    brand: 'COLORFUN',
    category: 'Furniture',
    subcategory: 'Patio Furniture',
    description:
      'Rugged two-tone black and orange outdoor air lounger with built-in cup pocket and tear-resistant waterproof base for camping, lawn, and terrace seating.',
    pricePkr: 5326,
    originalPricePkr: 9140,
    discountPercent: 42,
    stock: 42,
    soldCount: 2500,
    rating: 4.6,
    reviewCount: 503,
    imageUrl: makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#EA580C', 'CAMPING AIR SOFA', 'sofa_camping'),
    gallery: [
      makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#EA580C', 'CAMPING AIR SOFA', 'sofa_camping'),
    ],
    colors: ['Black / Orange', 'Olive / Tan'],
    specs: {
      Usage: 'Patio, Lawn, Camping & Indoor',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Outdoor Lounge Deal',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-teardrop-beanbag-cover',
    title: 'Teardrop Polyester Bean Bag Cover Sofa (No Filler) Heavy-Duty Washable Fabric',
    brand: 'COLORFUN',
    category: 'Furniture',
    subcategory: 'Home Office Furniture',
    description:
      'Thick linen-textured polyester teardrop bean bag outer cover with hidden double zipper. Machine washable and stain-resistant.',
    pricePkr: 3373,
    originalPricePkr: 5800,
    discountPercent: 42,
    stock: 60,
    soldCount: 980,
    rating: 4.6,
    reviewCount: 90,
    imageUrl: makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#1D4ED8', 'TEARDROP BEAN COVER', 'bean_cover'),
    gallery: [
      makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#1D4ED8', 'TEARDROP BEAN COVER', 'bean_cover'),
    ],
    colors: ['Midnight Blue', 'Heather Gray', 'Camel Brown'],
    specs: {
      Note: 'Cover Only (Fill with Beads or Cushions)',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Washable Heavy Canvas',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-sofa-footstool-pump-set',
    title: 'Inflatable Leisure Sofa Chair & Footstool Ottoman Set with Electric Air Pump Included',
    brand: 'COLORFUN',
    category: 'Furniture',
    subcategory: 'Living Room Furniture',
    description:
      'Complete 2-piece inflatable sofa chair + matching footstool ottoman + electric fast-fill air pump. Inflates in under 3 minutes for instant comfort anywhere.',
    pricePkr: 12298,
    originalPricePkr: 22000,
    discountPercent: 44,
    stock: 22,
    soldCount: 4200,
    rating: 4.8,
    reviewCount: 1134,
    imageUrl: makeStudioSvgDataUri('#F5F5F4', '#E7E5E4', '#16A34A', 'SOFA + OTTOMAN + PUMP', 'sofa_pump'),
    gallery: [
      makeStudioSvgDataUri('#F5F5F4', '#E7E5E4', '#16A34A', 'SOFA + OTTOMAN + PUMP', 'sofa_pump'),
      './src/assets/images/product_bean_bag_sofa_1795872668054.jpg',
    ],
    colors: ['Cream + Ottoman + Pump', 'Charcoal + Ottoman + Pump'],
    specs: {
      Includes: 'Sofa Chair + Footstool + Electric Pump',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Complete 3-Piece Set',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  // --- Additional Products from Video 2 (Explore Your Interests Grid 00:32 - 00:55) ---
  {
    id: 'zm-aqua-shoe-wash-bag',
    title: '1pc of Shoe Washing Machine Bag (Aqua Edition) - Soft Cushion Mesh Bag for Sneakers',
    brand: 'JYNOR',
    category: 'Home & Kitchen',
    subcategory: 'Closet & Laundry Storage',
    description:
      'Compact aqua mesh sneaker wash bag that cushions trainers in top-load and front-load washing machines while allowing 360-degree soap flow.',
    pricePkr: 1137,
    originalPricePkr: 2200,
    discountPercent: 48,
    stock: 18,
    soldCount: 8200,
    rating: 4.7,
    reviewCount: 940,
    imageUrl: makeStudioSvgDataUri('#ECFEFF', '#CFFAFE', '#0891B2', 'AQUA SHOE WASH BAG', 'shoe_bag'),
    gallery: [
      makeStudioSvgDataUri('#ECFEFF', '#CFFAFE', '#0891B2', 'AQUA SHOE WASH BAG', 'shoe_bag'),
    ],
    colors: ['Aqua Blue', 'Soft Mint'],
    specs: {
      Material: 'Breathable Mesh + Foam Guard',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Only 8 Left · Flash Deal',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-water-repellent-spray',
    title: '50ml Water Repellent Spray - Rain Shield Anti-Fog Glass, Car Windshield & Mirror Coating',
    brand: 'AUTOCLEAR',
    category: 'Automotive',
    subcategory: 'Rain & Glass Repellent',
    description:
      'Hydrophobic nano-coating causes rainwater to bead and roll straight off car windshields, bike helmet visors, and side mirrors for crystal-clear rainy night driving.',
    pricePkr: 475,
    originalPricePkr: 890,
    discountPercent: 47,
    stock: 190,
    soldCount: 1100,
    rating: 4.6,
    reviewCount: 312,
    imageUrl: makeStudioSvgDataUri('#F0F9FF', '#E0F2FE', '#0284C7', 'RAIN SHIELD 50ML SPRAY', 'spray'),
    gallery: [
      makeStudioSvgDataUri('#F0F9FF', '#E0F2FE', '#0284C7', 'RAIN SHIELD 50ML SPRAY', 'spray'),
    ],
    colors: ['Rain Repellent 50ml', 'Anti-Fog + Rain 2-Pack'],
    specs: {
      Volume: '50ml Spray Bottle',
      SuitableFor: 'Car Windshields, Helmets, Bathroom Mirrors',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Oils & Fluids',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-eva-cloud-slippers',
    title: "Men's Upper Soft EVA Warm Interior Slippers - Light Thick-Sole Shock Absorption Home Slides",
    brand: 'MERIDIAN',
    category: "Men's Shoes",
    subcategory: 'EVA Cloud Slippers',
    description:
      'Ultra-lightweight 4cm thick EVA cloud slides featuring shock-absorbing rebound sole and plush warm interior lining for home and casual outdoor wear.',
    pricePkr: 2506,
    originalPricePkr: 4290,
    discountPercent: 42,
    stock: 76,
    soldCount: 2200,
    rating: 4.8,
    reviewCount: 61,
    imageUrl: makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#78350F', 'EVA CLOUD SLIPPERS', 'slippers'),
    gallery: [
      makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#78350F', 'EVA CLOUD SLIPPERS', 'slippers'),
    ],
    colors: ['Khaki Beige (40-41)', 'Olive Khaki (42-43)', 'Charcoal (44-45)'],
    specs: {
      Sole: '4cm Non-Slip EVA Rebound',
      Lining: 'Soft Removable Warm Fleece',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: "Top Rated in Men's Sandals",
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-multifunctional-onion-chopper',
    title: 'Multifunctional Onion & Vegetable Chopper Cutter Tool - Quick Dicing Kitchen Prep Gadget',
    brand: 'CHEFPRO',
    category: 'Home & Kitchen',
    subcategory: 'Kitchen Gadgets',
    description:
      'Slice and dice onions, tomatoes, garlic, ginger, and potatoes uniformly in seconds with rust-resistant 420 stainless steel press blades and container tray.',
    pricePkr: 643,
    originalPricePkr: 1090,
    discountPercent: 41,
    stock: 220,
    soldCount: 100000,
    rating: 4.8,
    reviewCount: 3570,
    imageUrl: makeStudioSvgDataUri('#FFF1F2', '#FFE4E6', '#E11D48', 'ONION & VEGGIE CHOPPER', 'chopper'),
    gallery: [
      makeStudioSvgDataUri('#FFF1F2', '#FFE4E6', '#E11D48', 'ONION & VEGGIE CHOPPER', 'chopper'),
    ],
    colors: ['Standard Kitchen Red', 'Emerald Green'],
    specs: {
      Blades: '420 Food-Grade Stainless Steel',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Kitchen Utensils',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-hair-dye-stick-comb',
    title: '1pc Three-Color Hair Dye Stick Comb - Instant Temporary Root Touch-Up Pen (Washable)',
    brand: 'GLAMHAIR',
    category: 'Beauty & Personal Care',
    subcategory: 'Hair Brushes & Dye Tools',
    description:
      'Built-in applicator comb covers gray roots instantly in 10 seconds without staining hands. Sweat-resistant plant pigment washes out cleanly with shampoo.',
    pricePkr: 766,
    originalPricePkr: 1350,
    discountPercent: 43,
    stock: 135,
    soldCount: 1800,
    rating: 4.7,
    reviewCount: 540,
    imageUrl: makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#7E22CE', 'HAIR DYE STICK COMB', 'comb'),
    gallery: [
      makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#7E22CE', 'HAIR DYE STICK COMB', 'comb'),
    ],
    colors: ['Natural Black', 'Dark Brown', 'Coffee Chestnut'],
    specs: {
      NetWeight: '20g Pocket Stick',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Hair Care',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-bed-sheet-clips-4pcs',
    title: '4pcs Universal Bed Sheet Grippers & Memo Holders Set - Non-Slip Elastic Fastener Clips',
    brand: 'HOMEHOLD',
    category: 'Home & Kitchen',
    subcategory: 'Bedding & Cushions',
    description:
      'Lock fitted bedsheets, sofa covers, and mattress toppers tight at all 4 corners with heavy-duty stainless steel teeth and soft protective plastic pads.',
    pricePkr: 618,
    originalPricePkr: 1050,
    discountPercent: 41,
    stock: 155,
    soldCount: 1900,
    rating: 4.8,
    reviewCount: 410,
    imageUrl: makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#16A34A', '4PCS SHEET GRIPPER CLIPS', 'clips'),
    gallery: [
      makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#16A34A', '4PCS SHEET GRIPPER CLIPS', 'clips'),
    ],
    colors: ['White 4-Pack', 'Black 4-Pack'],
    specs: {
      Quantity: '4 Adjustable Clips',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '1.9K+ Sold',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-faucet-filter-45pcs',
    title: '45pcs Faucet Splash Filter Nozzle Set (45pp Filter Cartridges + Splash Aerator Head)',
    brand: 'PUREFLOW',
    category: 'Tools & Home Improvement',
    subcategory: 'Bath Fixtures',
    description:
      'Universal 360-degree rotating sink tap aerator with 45 micron PP sediment filter cartridges that trap rust, sand, and tap impurities.',
    pricePkr: 545,
    originalPricePkr: 990,
    discountPercent: 45,
    stock: 140,
    soldCount: 880,
    rating: 4.7,
    reviewCount: 98,
    imageUrl: makeStudioSvgDataUri('#ECFEFF', '#CFFAFE', '#0284C7', '45PCS FAUCET FILTER KIT', 'faucet'),
    gallery: [
      makeStudioSvgDataUri('#ECFEFF', '#CFFAFE', '#0284C7', '45PCS FAUCET FILTER KIT', 'faucet'),
    ],
    colors: ['45-Piece Full Kit'],
    specs: {
      Pack: '1x Swivel Tap Head + 45x PP Filters',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Bath Fixtures',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-winter-beanie-set',
    title: 'Winter Thermal Fleece Beanie Hat & Neck Scarf Warmer Set (2pcs) for Men & Women',
    brand: 'NORDICKNIT',
    category: "Men's Clothing",
    subcategory: 'Winter Beanies & Caps',
    description:
      'Double-layer thick plush fleece lined knit skull cap and neck gaiter set built for freezing winter mornings, bike rides, and northern trips.',
    pricePkr: 763,
    originalPricePkr: 1390,
    discountPercent: 45,
    stock: 165,
    soldCount: 25000,
    rating: 4.9,
    reviewCount: 1297,
    imageUrl: makeStudioSvgDataUri('#F1F5F9', '#E2E8F0', '#FB7701', 'THERMAL BEANIE + SCARF', 'beanie'),
    gallery: [
      makeStudioSvgDataUri('#F1F5F9', '#E2E8F0', '#FB7701', 'THERMAL BEANIE + SCARF', 'beanie'),
    ],
    colors: ['Jet Black', 'Charcoal Gray', 'Navy Blue'],
    specs: {
      Material: 'Acrylic Knit + Plush Fleece Lining',
      Size: 'Free Stretch Fit',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Sports & Outdoors',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-shoe-deodorizer-patches-30pcs',
    title: '30pcs Fresh Scented Self-Adhesive Shoe Deodorizer Patches - Odor Absorbing Insoles',
    brand: 'FRESHSTEP',
    category: "Men's Shoes",
    subcategory: 'Shoe Care & Wash Bags',
    description:
      'Thin botanical-scented adhesive patches stick seamlessly inside sneakers, joggers, or dress shoes to neutralize foot odor and moisture all day.',
    pricePkr: 433,
    originalPricePkr: 790,
    discountPercent: 45,
    stock: 250,
    soldCount: 4400,
    rating: 4.8,
    reviewCount: 44,
    imageUrl: makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#16A34A', '30PCS SHOE DEODORIZER', 'patches'),
    gallery: [
      makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#16A34A', '30PCS SHOE DEODORIZER', 'patches'),
    ],
    colors: ['Lemon Mint (30pcs)'],
    specs: {
      Quantity: '30 Adhesive Patches',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Foot Health',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-seasoning-ball-infuser',
    title: '1-Pack Stainless Steel Seasoning Bag & Loose Leaf Tea Strainer Ball with Chain Hook',
    brand: 'CHEFPRO',
    category: 'Food & Grocery',
    subcategory: 'Kitchen Seasoning Bags',
    description:
      '304 food-grade stainless steel ultra-fine mesh infuser locks whole spices for biryani, nihari, soup stocks, or loose tea leaves cleanly.',
    pricePkr: 581,
    originalPricePkr: 1050,
    discountPercent: 45,
    stock: 280,
    soldCount: 100000,
    rating: 4.9,
    reviewCount: 5006,
    imageUrl: makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#15803D', 'STEEL SEASONING INFUSER', 'infuser'),
    gallery: [
      makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#15803D', 'STEEL SEASONING INFUSER', 'infuser'),
    ],
    colors: ['Medium 7cm Ball', 'Large 9cm Spice Ball'],
    specs: {
      Material: '304 Stainless Steel',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling Item in Coffee & Tea',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-lavender-cleaning-tablets-30pcs',
    title: '1 Bag (30pcs) Lavender Scented Toilet Bowl & Sink Effervescent Cleaning Tablets',
    brand: 'CLEANMAX',
    category: 'Health & Household',
    subcategory: 'Household & Cleaning',
    description:
      'Drop 1 fizzing lavender descaler tablet into your toilet tank or sink to dissolve limescale, yellow stains, and odors effortlessly.',
    pricePkr: 964,
    originalPricePkr: 1750,
    discountPercent: 45,
    stock: 170,
    soldCount: 15000,
    rating: 4.7,
    reviewCount: 246,
    imageUrl: makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#7C3AED', '30PCS LAVENDER TABLETS', 'tablets'),
    gallery: [
      makeStudioSvgDataUri('#FAF5FF', '#F3E8FF', '#7C3AED', '30PCS LAVENDER TABLETS', 'tablets'),
    ],
    colors: ['Lavender Bag (30pcs)'],
    specs: {
      Pack: '30 Individual Wrapped Tablets',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '15K+ Sold · Cleaning Supplies',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-night-vision-glasses',
    title: "Ultra-Light Night Vision Driving Polarized Anti-Glare Sunglasses Men's & Women's",
    brand: 'OPTICPRO',
    category: 'Jewelry & Accessories',
    subcategory: 'Night Vision & Sunglasses',
    description:
      'Yellow-tinted HD polarized lenses reduce harsh oncoming headlight glare during night drives and foggy highway travel while brightening road contrast.',
    pricePkr: 757,
    originalPricePkr: 1390,
    discountPercent: 45,
    stock: 140,
    soldCount: 10000,
    rating: 4.8,
    reviewCount: 2624,
    imageUrl: makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#CA8A04', 'NIGHT VISION GLASSES', 'glasses'),
    gallery: [
      makeStudioSvgDataUri('#FEFCE8', '#FEF08A', '#CA8A04', 'NIGHT VISION GLASSES', 'glasses'),
    ],
    colors: ['Black Frame / Yellow Lens', 'Silver Frame / Yellow Lens'],
    specs: {
      Lens: 'HD Polarized UV400 Anti-Glare',
      Weight: '18g Ultra-Light Alloy',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: "Best-Selling in Men's Eyewear",
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-gray-cylindrical-shoe-bag',
    title: '1pc Gray Washing Machine Bag for Shoes - Thickened Cylindrical Mesh Sneaker Wash Bag',
    brand: 'JYNOR',
    category: 'Bags & Luggage',
    subcategory: 'Shoe Storage Bags',
    description:
      'Dual-compartment thickened honeycomb mesh shoe washing & travel storage bag with padded end caps and lockable zipper.',
    pricePkr: 1246,
    originalPricePkr: 2290,
    discountPercent: 45,
    stock: 88,
    soldCount: 61000,
    rating: 4.8,
    reviewCount: 1720,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#475569', 'GRAY MESH SHOE BAG', 'shoe_bag'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#475569', 'GRAY MESH SHOE BAG', 'shoe_bag'),
    ],
    colors: ['Slate Gray', 'Pure White'],
    specs: {
      Material: '3-Layer Honeycomb Mesh',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '61K+ Sold · Storage Bag',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-super-shoe-repair-glue',
    title: '1pc Super Strong Shoe Repair Glue - Waterproof Instant Soft Sole & Leather Footwear Adhesive',
    brand: 'BONDMATE',
    category: 'Tools & Home Improvement',
    subcategory: 'Hardware & Adhesives',
    description:
      'Flexible transparent resin adhesive bonds separated sneaker soles, leather heels, and rubber toes permanently without turning white or stiff.',
    pricePkr: 671,
    originalPricePkr: 1180,
    discountPercent: 43,
    stock: 230,
    soldCount: 48000,
    rating: 4.8,
    reviewCount: 2851,
    imageUrl: makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#16A34A', 'SUPER SHOE REPAIR GLUE', 'glue'),
    gallery: [
      makeStudioSvgDataUri('#EFF6FF', '#DBEAFE', '#16A34A', 'SUPER SHOE REPAIR GLUE', 'glue'),
    ],
    colors: ['60ml Needle Tip Bottle'],
    specs: {
      Finish: 'Clear Flexible Waterproof',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Adhesives & Sealers',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-planet-moon-projector-lamp',
    title: '1pc Planet Moon Projector Lamp with USB LED Sunset & Galaxy Background Wall Light',
    brand: 'STARGLOW',
    category: 'Smart Home',
    subcategory: 'Home Entertainment',
    description:
      'Compact USB LED projector casts a crisp glowing moon or warm sunset orb across bedroom walls for photography, videos, and relaxing ambient lighting.',
    pricePkr: 1307,
    originalPricePkr: 2200,
    discountPercent: 41,
    stock: 94,
    soldCount: 28000,
    rating: 4.9,
    reviewCount: 5694,
    imageUrl: makeStudioSvgDataUri('#0F172A', '#1E293B', '#FB7701', 'PLANET MOON PROJECTOR', 'moon'),
    gallery: [
      makeStudioSvgDataUri('#0F172A', '#1E293B', '#FB7701', 'PLANET MOON PROJECTOR', 'moon'),
    ],
    colors: ['Full Moon Disc', 'Earth + Moon Dual'],
    specs: {
      Power: 'USB 5V Plug & Play',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '5,694+ Reviews · Star Seller',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-eyeglass-screwdriver-keychain',
    title: '1pc Upgraded Multi-Functional Mini Precision Eyeglass & Watch Repair Screwdriver Keychain',
    brand: 'IRONGRIP',
    category: 'Office & School Supplies',
    subcategory: 'Office & School Supplies',
    description:
      '3-in-1 pocket stainless steel keychain tool featuring Flathead, Phillips, and Hex nut drivers for eyeglasses, sunglasses, watches, and electronics.',
    pricePkr: 184,
    originalPricePkr: 390,
    discountPercent: 53,
    stock: 340,
    soldCount: 4500,
    rating: 4.8,
    reviewCount: 520,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#0284C7', '3-IN-1 TOOL KEYCHAIN', 'screwdriver'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#0284C7', '3-IN-1 TOOL KEYCHAIN', 'screwdriver'),
    ],
    colors: ['Stainless Silver (1pc)', '2-Pack Value'],
    specs: {
      Tips: 'Cross / Slotted / Hex Socket',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Vision Care',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-mens-mid-calf-socks-3pairs',
    title: "3 Pairs Men's Mid-Calf Socks Breathable Combed Cotton Casual Crew Socks (Black/Gray/Navy)",
    brand: 'KINETICWEAR',
    category: "Men's Clothing",
    subcategory: 'Thermal Socks',
    description:
      'Soft breathable combed cotton blend crew socks with reinforced heel and non-slip ribbed cuff. Ideal for sneakers, office shoes, and daily wear.',
    pricePkr: 690,
    originalPricePkr: 1290,
    discountPercent: 47,
    stock: 210,
    soldCount: 16000,
    rating: 4.8,
    reviewCount: 980,
    imageUrl: makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#1E293B', '3 PAIRS COTTON SOCKS', 'socks'),
    gallery: [
      makeStudioSvgDataUri('#F8FAFC', '#E2E8F0', '#1E293B', '3 PAIRS COTTON SOCKS', 'socks'),
    ],
    colors: ['Black / Gray / Navy 3-Pack'],
    specs: {
      Pack: '3 Pairs (One Size EU 39-44)',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '16K+ Sold',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-facial-cleansing-pad',
    title: 'Soft Silicone Facial Cleansing Brush Blackhead Pore Exfoliator Massage Pad with Suction Grip',
    brand: 'GLOWSKIN',
    category: 'Beauty & Personal Care',
    subcategory: 'Facial Cleansing',
    description:
      'Hundreds of ultra-soft food-grade silicone bristles gently foam face wash, unclog nose pores, and massage skin without irritation.',
    pricePkr: 355,
    originalPricePkr: 650,
    discountPercent: 45,
    stock: 260,
    soldCount: 37000,
    rating: 4.8,
    reviewCount: 1140,
    imageUrl: makeStudioSvgDataUri('#FDF2F8', '#FCE7F3', '#DB2777', 'SILICONE FACIAL PAD', 'brush_face'),
    gallery: [
      makeStudioSvgDataUri('#FDF2F8', '#FCE7F3', '#DB2777', 'SILICONE FACIAL PAD', 'brush_face'),
    ],
    colors: ['Rose Pink', 'Mint Green', 'Charcoal'],
    specs: {
      Material: 'Food-Grade Soft Silicone',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: 'Best-Selling in Beauty Tools',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-knee-brace-compression',
    title: '1pc High Stretch Breathable Knee Brace Compression Sleeve with Dual Adjustment Straps',
    brand: 'FITPULSE',
    category: 'Sports & Outdoors',
    subcategory: 'Fitness & Compression',
    description:
      '3D woven ergonomic knee stabilizer sleeve relieves joint strain during gym squats, cricket, running, or daily walking while staying cool and slip-free.',
    pricePkr: 1087,
    originalPricePkr: 1980,
    discountPercent: 45,
    stock: 145,
    soldCount: 100000,
    rating: 4.9,
    reviewCount: 15509,
    imageUrl: makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#16A34A', 'KNEE COMPRESSION BRACE', 'knee'),
    gallery: [
      makeStudioSvgDataUri('#F0FDF4', '#DCFCE7', '#16A34A', 'KNEE COMPRESSION BRACE', 'knee'),
    ],
    colors: ['Black / Lime', 'Black / Orange'],
    specs: {
      Material: '3D Breathable Nylon + Spandex',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '15,509+ Reviews · Star Seller',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
  {
    id: 'zm-car-pry-tool-kit-12pcs',
    title: '12pcs/Set Multifunctional Car Audio & Door Panel Trim Removal Pry Tool Kit',
    brand: 'AUTOCLEAR',
    category: 'Automotive',
    subcategory: 'Interior Organizers',
    description:
      'Non-scratch nylon trim removal levers and fastener pliers let you install car Android stereos, dashcams, or door speakers cleanly without denting dashboard plastics.',
    pricePkr: 381,
    originalPricePkr: 668,
    discountPercent: 43,
    stock: 120,
    soldCount: 6700,
    rating: 4.8,
    reviewCount: 155,
    imageUrl: makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#DC2626', '12PCS CAR TRIM PRY KIT', 'pry_kit'),
    gallery: [
      makeStudioSvgDataUri('#FFF7ED', '#FFEDD5', '#DC2626', '12PCS CAR TRIM PRY KIT', 'pry_kit'),
    ],
    colors: ['Orange / Blue Nylon Kit'],
    specs: {
      Pieces: '12 Non-Marring Trim Tools',
      Payment: 'Cash on Delivery Nationwide',
    },
    badgeText: '6.7K+ Sold · Car Maintenance',
    isActive: true,
    imageLocked: true,
    createdBy: 'seed',
    isSeedFallback: true,
  },
];
