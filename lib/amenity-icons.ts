import {
  Accessibility,
  Activity,
  Armchair,
  ArrowUpDown,
  Baby,
  Banknote,
  Bath,
  BedDouble,
  Bike,
  Briefcase,
  BrushCleaning,
  Building2,
  Car,
  Cctv,
  Clapperboard,
  Coffee,
  Compass,
  ConciergeBell,
  CookingPot,
  Dices,
  Drama,
  Droplet,
  Droplets,
  Dumbbell,
  FerrisWheel,
  FireExtinguisher,
  Flag,
  Flame,
  Flower2,
  Footprints,
  Gamepad2,
  HeartHandshake,
  House,
  KeyRound,
  Laptop,
  Layers,
  Library,
  Lock,
  PartyPopper,
  PawPrint,
  Phone,
  PlugZap,
  Recycle,
  School,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  Snowflake,
  Sparkles,
  Sprout,
  Stethoscope,
  Store,
  Sun,
  Target,
  Tent,
  TrainFront,
  Trees,
  Trophy,
  Users,
  Utensils,
  Video,
  Waves,
  Wifi,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/** Stored format: "<prefix>::<Name>". Prefix is a key from AMENITY_ICONS (new) or an emoji (legacy). */
export const AMENITY_ICONS = {
  accessibility: Accessibility,
  activity: Activity,
  armchair: Armchair,
  'arrow-up-down': ArrowUpDown,
  baby: Baby,
  banknote: Banknote,
  bath: Bath,
  'bed-double': BedDouble,
  bike: Bike,
  briefcase: Briefcase,
  'brush-cleaning': BrushCleaning,
  building2: Building2,
  car: Car,
  cctv: Cctv,
  clapperboard: Clapperboard,
  coffee: Coffee,
  compass: Compass,
  'concierge-bell': ConciergeBell,
  'cooking-pot': CookingPot,
  dices: Dices,
  drama: Drama,
  droplet: Droplet,
  droplets: Droplets,
  dumbbell: Dumbbell,
  'ferris-wheel': FerrisWheel,
  'fire-extinguisher': FireExtinguisher,
  flag: Flag,
  flame: Flame,
  flower2: Flower2,
  footprints: Footprints,
  gamepad2: Gamepad2,
  'heart-handshake': HeartHandshake,
  house: House,
  'key-round': KeyRound,
  laptop: Laptop,
  layers: Layers,
  library: Library,
  lock: Lock,
  'party-popper': PartyPopper,
  'paw-print': PawPrint,
  phone: Phone,
  'plug-zap': PlugZap,
  recycle: Recycle,
  school: School,
  'shield-alert': ShieldAlert,
  'shield-check': ShieldCheck,
  shirt: Shirt,
  snowflake: Snowflake,
  sparkles: Sparkles,
  sprout: Sprout,
  stethoscope: Stethoscope,
  store: Store,
  sun: Sun,
  target: Target,
  tent: Tent,
  'train-front': TrainFront,
  trees: Trees,
  trophy: Trophy,
  users: Users,
  utensils: Utensils,
  video: Video,
  waves: Waves,
  wifi: Wifi,
  wind: Wind,
  zap: Zap,
} as const satisfies Record<string, LucideIcon>;

export type AmenityIconKey = keyof typeof AMENITY_ICONS;

/** The 43 emoji the old admin picker could store. '✨' (the default) means "no icon was chosen". */
export const LEGACY_EMOJI_ICON: Record<string, AmenityIconKey> = {
  '💪': 'dumbbell',
  '🏋️': 'dumbbell',
  '🏊': 'waves',
  '🌊': 'waves',
  '🏠': 'house',
  '🛡️': 'shield-check',
  '⚡': 'zap',
  '🚗': 'car',
  '🌳': 'trees',
  '🌿': 'sprout',
  '👶': 'baby',
  '🧒': 'baby',
  '🛁': 'bath',
  '🧘': 'flower2',
  '🎾': 'trophy',
  '🏏': 'trophy',
  '🏀': 'trophy',
  '🏸': 'trophy',
  '🏑': 'trophy',
  '⛳': 'flag',
  '🚴': 'bike',
  '📹': 'video',
  '🔒': 'lock',
  '🛹': 'activity',
  '🎪': 'tent',
  '🎭': 'drama',
  '🎡': 'ferris-wheel',
  '🔥': 'flame',
  '💧': 'droplets',
  '🎯': 'target',
  '🎲': 'dices',
  '🛗': 'arrow-up-down',
  '🏪': 'store',
  '🍽️': 'utensils',
  '☕': 'coffee',
  '🎬': 'clapperboard',
  '📚': 'library',
  '🧹': 'brush-cleaning',
  '🌞': 'sun',
  '❄️': 'snowflake',
  '🌀': 'wind',
  '🔑': 'key-round',
};

/** Ordered specific → generic. Word boundaries stop "Indoor"/"Outdoor" matching "door". */
const NAME_RULES: [RegExp, AmenityIconKey][] = [
  [/\bev\b|ev charging|charging (point|station)/, 'plug-zap'],
  [/\bcovered parking|\bparking|car park/, 'car'],
  [/video door|door panel|video phone/, 'video'],
  [/intercom|door phone/, 'phone'],
  [/it park|tech park|office|business park/, 'briefcase'],
  [/digital lock|smart lock|biometric|access control/, 'key-round'],
  [/cctv|surveillance|camera/, 'cctv'],
  [/fire\s*(fight|safety|exit|alarm|sprinkler)|sprinkler/, 'fire-extinguisher'],
  [/24\s*[x/]\s*7\s*security|security|gated|guard/, 'shield-check'],
  [/concierge/, 'concierge-bell'],
  [/power backup|\bdg\b|generator|inverter|electric/, 'zap'],
  [/rain\s*water|water harvest/, 'droplets'],
  [/solar/, 'sun'],
  [/sewage|stp\b|waste|garbage|recycl|compost/, 'recycle'],
  [/water supply|borewell|water softener|water treatment|\bro\b/, 'droplet'],
  [/piped gas|gas pipeline|lpg/, 'flame'],
  [/wi-?fi|internet|broadband|fibre|fiber/, 'wifi'],
  [/home automation|home auto|smart home|automation/, 'house'],
  [/lift|elevator/, 'arrow-up-down'],
  [/swimming|\bpool\b(?! table)|olympic pool|lap pool|kids pool/, 'waves'],
  [/jacuzzi|spa\b|sauna|steam|hot tub/, 'bath'],
  [/pool table|billiard|snooker/, 'dices'],
  [/gym|fitness|workout|crossfit/, 'dumbbell'],
  [/yoga|meditat|zen/, 'flower2'],
  [/zumba|aerobic/, 'activity'],
  [/cycling|cycle track|bicycle/, 'bike'],
  [/jogging|walking track|running track|\btrack\b/, 'footprints'],
  [/skating|roller|skate/, 'activity'],
  [/tennis|squash|badminton|pickleball|table tennis|cricket|basketball|volleyball|football|turf|sports|arena|court|golf|putting/, 'trophy'],
  [/kids|children|child|play\s*area|play\s*zone|creche|daycare|toddler/, 'baby'],
  [/senior|elder/, 'heart-handshake'],
  [/pet\b|pets|dog/, 'paw-print'],
  [/amphitheat|open air theat|stage/, 'drama'],
  [/theat|cinema|screening|movie/, 'clapperboard'],
  [/library|reading|book/, 'library'],
  [/co-?working|business centre|business center|work\s*zone|study room/, 'laptop'],
  [/club\s*house|clubhouse|\bclub\b/, 'users'],
  [/community hall|multipurpose|multi-purpose|banquet|party|function hall/, 'party-popper'],
  [/lounge|sky deck|rooftop|terrace|deck|sit-?out|seating/, 'armchair'],
  [/cafe|cafeteria|coffee|food court/, 'coffee'],
  [/barbecue|bbq/, 'cooking-pot'],
  [/gaming|game room|indoor games|arcade|video game/, 'gamepad2'],
  [/organic farm|farm|herb|kitchen garden|nursery/, 'sprout'],
  [/garden|park\b|lawn|landscap|green|trees|riverwalk|river|walkway|promenade/, 'trees'],
  [/convenience|retail|shop|store|supermarket|mini mart/, 'store'],
  [/atm|bank/, 'banknote'],
  [/pharmacy|medical|clinic|first aid|health/, 'stethoscope'],
  [/laundry|dry clean|washing/, 'shirt'],
  [/guest room|guest suite|service apartment/, 'bed-double'],
  [/wheelchair|accessib|ramp|barrier-free|handicap/, 'accessibility'],
  [/vaastu|vastu|east facing|facing/, 'compass'],
  [/earthquake|seismic|lightning/, 'shield-alert'],
  [/vitrified|tiles|flooring|marble|modular kitchen|wardrobe|false ceiling/, 'layers'],
  [/metro|transit|bus stop|railway/, 'train-front'],
  [/school/, 'school'],
  [/low floor|high floor|corner unit/, 'building2'],
];

export function iconFromName(name: string): AmenityIconKey | null {
  const lower = name.toLowerCase();
  for (const [pattern, key] of NAME_RULES) {
    if (pattern.test(lower)) return key;
  }
  return null;
}

/**
 * Resolves a stored amenity string to an icon key plus its display name.
 *
 * Returns a stable key (not a component) so callers can render
 * `AMENITY_ICONS[key]` without creating a component during render.
 */
export function resolveAmenityIcon(raw: string): { key: AmenityIconKey; name: string } {
  const separator = raw.indexOf('::');
  const prefix = separator === -1 ? '' : raw.slice(0, separator).trim();
  const name = (separator === -1 ? raw : raw.slice(separator + 2)).trim();

  // 1. New format: an icon key chosen in the admin is always respected.
  if (prefix && Object.hasOwn(AMENITY_ICONS, prefix)) {
    return { key: prefix as AmenityIconKey, name };
  }

  // 2. Legacy emoji prefix (or none): most were auto-guessed from the name, so
  //    trust the name first. This also corrects old wrong guesses.
  const fromName = iconFromName(name);
  if (fromName) return { key: fromName, name };

  // 3. Fall back to the stored emoji, then to the generic icon.
  const legacy = LEGACY_EMOJI_ICON[prefix];
  if (legacy) return { key: legacy, name };

  return { key: 'sparkles', name };
}

/** Display helper for surfaces that only need the name (Compare labels, AI text). */
export function stripAmenityPrefix(raw: string): string {
  return resolveAmenityIcon(raw).name;
}

/** Human-readable label for an icon key, used by the admin picker. */
export function amenityIconLabel(key: string): string {
  return key
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
