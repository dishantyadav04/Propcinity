import {
  GraduationCap,
  HeartPulse,
  ShoppingBag,
  ShoppingCart,
  TrainFront,
  Briefcase,
  Trees,
  UtensilsCrossed,
  Landmark,
  Pill,
  MapPin,
  type LucideIcon,
} from 'lucide-react';
import type { ManualNearbyLocation } from '@/types/project';

export type NearbyCategory = ManualNearbyLocation['category'];

export const NEARBY_CATEGORY_ICONS: Record<NearbyCategory, LucideIcon> = {
  school: GraduationCap,
  hospital: HeartPulse,
  mall: ShoppingBag,
  supermarket: ShoppingCart,
  metro: TrainFront,
  it_park: Briefcase,
  park: Trees,
  restaurant: UtensilsCrossed,
  bank: Landmark,
  pharmacy: Pill,
  other: MapPin,
};

export const NEARBY_CATEGORY_LABELS: Record<NearbyCategory, string> = {
  school: 'School',
  hospital: 'Hospital',
  mall: 'Mall',
  supermarket: 'Supermarket',
  metro: 'Metro / Transit',
  it_park: 'IT Park',
  park: 'Park',
  restaurant: 'Restaurant',
  bank: 'Bank',
  pharmacy: 'Pharmacy',
  other: 'Nearby',
};
