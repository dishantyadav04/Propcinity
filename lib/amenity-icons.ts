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

// Most specific matches first: "swimming pool" must beat "pool" and "home
// automation" must beat "home".
const AMENITY_ICON_RULES: { match: string[]; icon: LucideIcon }[] = [
  { match: ['home auto', 'automation', 'smart home'], icon: Cpu },
  { match: ['swimming', 'pool', 'water body', 'waterfall', 'fountain'], icon: Waves },
  { match: ['gym', 'fitness', 'workout', 'weight'], icon: Dumbbell },
  { match: ['yoga', 'meditation', 'zen'], icon: Flower2 },
  { match: ['spa', 'jacuzzi', 'sauna', 'steam'], icon: Bath },
  { match: ['shower'], icon: ShowerHead },
  { match: ['clubhouse', 'club house', 'community hall', 'banquet', 'party hall'], icon: Building2 },
  { match: ['security', 'guard', 'cctv', 'surveillance'], icon: Shield },
  { match: ['power', 'generator', 'backup', 'inverter'], icon: Zap },
  { match: ['parking', 'garage', 'car park'], icon: Car },
  { match: ['garden', 'landscap', 'green', 'lawn', 'park'], icon: Trees },
  { match: ['kids', 'children', 'toddler', 'creche'], icon: Baby },
  { match: ['tennis', 'basketball', 'badminton', 'volleyball', 'squash'], icon: Volleyball },
  { match: ['cricket', 'football', 'sport', 'play field', 'court'], icon: Trophy },
  { match: ['jogging', 'running', 'walking', 'track'], icon: Footprints },
  { match: ['cycl', 'bicycle'], icon: Bike },
  { match: ['skating'], icon: Activity },
  { match: ['video door', 'intercom', 'door phone', 'video'], icon: Video },
  { match: ['door'], icon: DoorOpen },
  { match: ['motion', 'sensor', 'radar'], icon: Activity },
  { match: ['lock', 'key'], icon: KeyRound },
  { match: ['wifi', 'internet', 'broadband'], icon: Wifi },
  { match: ['lift', 'elevator'], icon: MoveVertical },
  { match: ['shop', 'retail', 'mart', 'supermarket'], icon: Store },
  { match: ['restaurant', 'dining', 'canteen', 'food court'], icon: Utensils },
  { match: ['cafe', 'coffee'], icon: Coffee },
  { match: ['library', 'reading', 'study'], icon: BookOpen },
  { match: ['theatre', 'theater', 'amphitheatre', 'amphitheater', 'auditorium'], icon: Theater },
  { match: ['music', 'karaoke'], icon: Music },
  { match: ['indoor game', 'game', 'gaming', 'billiard', 'pool table', 'table tennis'], icon: Gamepad2 },
  { match: ['temple', 'worship', 'prayer'], icon: Landmark },
  { match: ['golf', 'putting'], icon: Flag },
  { match: ['conference', 'business centre', 'business center', 'coworking'], icon: Presentation },
  { match: ['pet'], icon: PawPrint },
  { match: ['waste', 'garbage', 'segregation'], icon: Trash2 },
  { match: ['clean', 'housekeeping'], icon: Brush },
  { match: ['solar', 'sun'], icon: Sun },
  { match: ['snow', 'ice'], icon: Snowflake },
  { match: ['ventilation', 'air', 'wind'], icon: Wind },
  { match: ['rain water', 'rainwater', 'water harvesting', 'water'], icon: Droplets },
  { match: ['furnish', 'sofa', 'lounge', 'seating'], icon: Armchair },
  { match: ['bedroom', 'bed'], icon: BedDouble },
  { match: ['television', 'tv'], icon: Tv },
  { match: ['fire', 'barbecue', 'bbq'], icon: Flame },
  { match: ['fence', 'boundary', 'compound'], icon: Fence },
  { match: ['home', 'residence', 'apartment'], icon: Home },
];

export function getAmenityIcon(name: string): LucideIcon {
  const lower = getAmenityName(name).toLowerCase();
  for (const rule of AMENITY_ICON_RULES) {
    if (rule.match.some((keyword) => lower.includes(keyword))) return rule.icon;
  }
  return Sparkles;
}
