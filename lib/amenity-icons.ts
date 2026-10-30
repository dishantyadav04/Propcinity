import {
  Activity,
  Armchair,
  Baby,
  Bath,
  BedDouble,
  Bike,
  BookOpen,
  Brush,
  Building2,
  Car,
  Coffee,
  Cpu,
  DoorOpen,
  Droplets,
  Dumbbell,
  Fence,
  Flag,
  Flame,
  Flower2,
  Footprints,
  Gamepad2,
  Home,
  KeyRound,
  Landmark,
  MoveVertical,
  Music,
  PawPrint,
  Presentation,
  Shield,
  ShowerHead,
  Snowflake,
  Sparkles,
  Store,
  Sun,
  Theater,
  Trees,
  Trash2,
  Trophy,
  Tv,
  Utensils,
  Video,
  Volleyball,
  Waves,
  Wifi,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * Amenities used to be stored as `emoji::Name`. The prefix is legacy data —
 * we keep reading it so existing projects keep rendering, but icons are now
 * derived from the amenity name instead of stored glyphs.
 */
export function getAmenityName(item: string): string {
  const separator = item.indexOf('::');
  const name = separator === -1 ? item : item.slice(separator + 2);
  return name.trim();
}

export const AMENITY_ICONS = {
  activity: Activity,
  armchair: Armchair,
  baby: Baby,
  bath: Bath,
  bed: BedDouble,
  bike: Bike,
  book: BookOpen,
  brush: Brush,
  building: Building2,
  car: Car,
  coffee: Coffee,
  cpu: Cpu,
  door: DoorOpen,
  droplets: Droplets,
  dumbbell: Dumbbell,
  fence: Fence,
  flag: Flag,
  flame: Flame,
  flower: Flower2,
  footprints: Footprints,
  gamepad: Gamepad2,
  home: Home,
  key: KeyRound,
  landmark: Landmark,
  lift: MoveVertical,
  music: Music,
  paw: PawPrint,
  presentation: Presentation,
  shield: Shield,
  shower: ShowerHead,
  snowflake: Snowflake,
  sparkles: Sparkles,
  store: Store,
  sun: Sun,
  theater: Theater,
  trees: Trees,
  trash: Trash2,
  trophy: Trophy,
  tv: Tv,
  utensils: Utensils,
  video: Video,
  volleyball: Volleyball,
  waves: Waves,
  wifi: Wifi,
  wind: Wind,
  zap: Zap,
} as const satisfies Record<string, LucideIcon>;

export type AmenityIconKey = keyof typeof AMENITY_ICONS;

// Most specific matches first: "swimming pool" must beat "pool" and "home
// automation" must beat "home".
const AMENITY_ICON_RULES: { match: string[]; icon: AmenityIconKey }[] = [
  { match: ['home auto', 'automation', 'smart home'], icon: 'cpu' },
  { match: ['swimming', 'pool', 'water body', 'waterfall', 'fountain'], icon: 'waves' },
  { match: ['gym', 'fitness', 'workout', 'weight'], icon: 'dumbbell' },
  { match: ['yoga', 'meditation', 'zen'], icon: 'flower' },
  { match: ['spa', 'jacuzzi', 'sauna', 'steam'], icon: 'bath' },
  { match: ['shower'], icon: 'shower' },
  { match: ['clubhouse', 'club house', 'community hall', 'banquet', 'party hall'], icon: 'building' },
  { match: ['security', 'guard', 'cctv', 'surveillance'], icon: 'shield' },
  { match: ['power', 'generator', 'backup', 'inverter'], icon: 'zap' },
  { match: ['parking', 'garage', 'car park'], icon: 'car' },
  { match: ['garden', 'landscap', 'green', 'lawn', 'park'], icon: 'trees' },
  { match: ['kids', 'children', 'toddler', 'creche'], icon: 'baby' },
  { match: ['tennis', 'basketball', 'badminton', 'volleyball', 'squash'], icon: 'volleyball' },
  { match: ['cricket', 'football', 'sport', 'play field', 'court'], icon: 'trophy' },
  { match: ['jogging', 'running', 'walking', 'track'], icon: 'footprints' },
  { match: ['cycl', 'bicycle'], icon: 'bike' },
  { match: ['skating'], icon: 'activity' },
  { match: ['video door', 'intercom', 'door phone', 'video'], icon: 'video' },
  { match: ['door'], icon: 'door' },
  { match: ['motion', 'sensor', 'radar'], icon: 'activity' },
  { match: ['lock', 'key'], icon: 'key' },
  { match: ['wifi', 'internet', 'broadband'], icon: 'wifi' },
  { match: ['lift', 'elevator'], icon: 'lift' },
  { match: ['shop', 'retail', 'mart', 'supermarket'], icon: 'store' },
  { match: ['restaurant', 'dining', 'canteen', 'food court'], icon: 'utensils' },
  { match: ['cafe', 'coffee'], icon: 'coffee' },
  { match: ['library', 'reading', 'study'], icon: 'book' },
  { match: ['theatre', 'theater', 'amphitheatre', 'amphitheater', 'auditorium'], icon: 'theater' },
  { match: ['music', 'karaoke'], icon: 'music' },
  { match: ['indoor game', 'game', 'gaming', 'billiard', 'pool table', 'table tennis'], icon: 'gamepad' },
  { match: ['temple', 'worship', 'prayer'], icon: 'landmark' },
  { match: ['golf', 'putting'], icon: 'flag' },
  { match: ['conference', 'business centre', 'business center', 'coworking'], icon: 'presentation' },
  { match: ['pet'], icon: 'paw' },
  { match: ['waste', 'garbage', 'segregation'], icon: 'trash' },
  { match: ['clean', 'housekeeping'], icon: 'brush' },
  { match: ['solar', 'sun'], icon: 'sun' },
  { match: ['snow', 'ice'], icon: 'snowflake' },
  { match: ['ventilation', 'air', 'wind'], icon: 'wind' },
  { match: ['rain water', 'rainwater', 'water harvesting', 'water'], icon: 'droplets' },
  { match: ['furnish', 'sofa', 'lounge', 'seating'], icon: 'armchair' },
  { match: ['bedroom', 'bed'], icon: 'bed' },
  { match: ['television', 'tv'], icon: 'tv' },
  { match: ['fire', 'barbecue', 'bbq'], icon: 'flame' },
  { match: ['fence', 'boundary', 'compound'], icon: 'fence' },
  { match: ['home', 'residence', 'apartment'], icon: 'home' },
];

/**
 * Returns a stable key so components can render `AMENITY_ICONS[key]` without
 * creating a component during render.
 */
export function getAmenityIconKey(name: string): AmenityIconKey {
  const lower = getAmenityName(name).toLowerCase();
  for (const rule of AMENITY_ICON_RULES) {
    if (rule.match.some((keyword) => lower.includes(keyword))) return rule.icon;
  }
  return 'sparkles';
}

export function getAmenityIcon(name: string): LucideIcon {
  return AMENITY_ICONS[getAmenityIconKey(name)];
}
