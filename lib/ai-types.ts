export interface ReferencedProjectCard {
  id: string;
  slug: string;
  name: string;
  location: string;
  city: string;
  minPrice: number | null;
  maxPrice: number | null;
  bhkSummary: string;
  reraStatus: string | null;
  possessionDate: string | null;
  litigation: boolean;
  builderName: string;
}
