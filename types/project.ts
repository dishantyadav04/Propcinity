export interface UnitConfig {
  id: string
  type: string            // "2BHK", "3BHK", "3.5BHK" etc.
  area: number            // carpet area in sqft
  price: number           // raw numeric price
  priceIsPlus: boolean    // whether to append "+"
  pricePerSqFt: number    // auto-calculated, read-only
  facing?: string[]
  floorPlan?: string      // URL to floor plan image
  images?: string[]       // per-unit gallery images
  highlights?: string[]
  minDownpayment?: number // formerly maintenance_per_month
  parking?: number        // number of parking spots for this config
}

export interface BuilderProject {
  name: string
  location: string
}

export interface PaymentPlan {
  name: string            // "CLP", "Flexi Plan", "Subvention"
  description: string
}

export interface BankApproval {
  bankName: string
  logoUrl?: string
}

export interface ManualNearbyLocation {
  id: string
  name: string
  category: 'school' | 'hospital' | 'mall' | 'supermarket' | 'metro' | 'it_park' | 'park' | 'restaurant' | 'bank' | 'pharmacy' | 'other'
  distance: string   // e.g. "700 m", "1.2 km"
  /** Present when generated from (or overridden from) a master Landmark record. */
  landmarkId?: string
  /** 'catalog' entries are auto-calculated from master landmarks; 'manual' entries are preserved on recalculate. */
  source?: 'catalog' | 'manual'
  distanceMeters?: number
  durationMinutes?: number
  distanceMethod?: 'osrm' | 'haversine' | 'manual'
  lat?: number
  lng?: number
}

export interface ReraRegistration {
  id: string
  reraId: string          // e.g. "P52100047931"
  reraLink?: string       // link to maharera.mahaonline.gov.in
  description?: string    // e.g. "Tower 1-2", "Phase 1"
}

export interface ReraDossierSummary {
  reraId: string
  status: string | null
  registrationDate?: string | null
  originalCompletionDate?: string | null
  revisedCompletionDate?: string | null
  extensionMonths: number
  totalUnits: number | null
  soldUnits: number | null
  salesPct: number | null
  constructionPct: number | null
  complaintsCount: number
  escalatedComplaintsCount: number
  litigationsCount: number
  hasInjunction: boolean
  encumbranceCount: number
  costIncurredRatio: number | null
  financialWorkDonePct: number | null
  statutoryDocCategories: number
  criticalChangelogCount: number
  fieldCompleteness: 'full' | 'partial'
  lastSyncedAt?: string | null
}

export interface Project {
  id: string
  slug: string
  name: string
  builder_id?: string
  builderName: string
  builderLogo?: string
  builderYearsExperience?: number
  builderCompletedProjects?: number
  builderCities?: string[]
  builderTopProjects?: BuilderProject[]
  builderDescription?: string
  location: string
  city: string
  lat: number
  lng: number
  tagline: string
  description: string

  // RERA
  reraStatus: 'registered' | 'expired' | 'pending' | 'not_registered' | null
  reraId: string
  reraExpiry?: string
  reraLink?: string
  reraSummary?: ReraDossierSummary | null

  // Dates
  possessionDate: string        // Target possession
  reraPossessionDate?: string   // RERA possession
  updatedAt?: string | null

  // Project specs
  landParcelAcres?: number      // e.g. 7.5
  totalTowers?: number          // e.g. 6
  floorsPerTower?: string       // e.g. "G+33"

  // Config summary (derived from unitConfigs)
  unitConfigs: UnitConfig[]

  // Content
  pros: string[]
  cons: string[]
  amenities: string[]
  internalAmenities?: string[]
  externalAmenities?: string[]
  nearbyLocations?: ManualNearbyLocation[]
  masterPlanImages?: string[]          // project-level master layout images
  floorPlanImages?: string[]           // project-level floor plan images
  reraRegistrations?: ReraRegistration[]  // multiple RERA numbers
  images: string[]

  // Status
  constructionStatus: 'pre_launch' | 'new_launch' | 'under_construction' | 'ready_to_move'
  constructionPercent: number | null

  // Legal
  litigation: boolean           // true = has litigation
  litigationDetails?: string
  commencementCertificate?: boolean
  occupancyCertificate?: boolean
  legalNotes?: string

  // Financial
  paymentPlans?: PaymentPlan[]
  bankApprovals?: BankApproval[]

  // Recurring / one-off buyer costs (nullable until an admin fills them in)
  maintenancePerSqft?: number   // INR per sq ft per month
  parkingCharge?: number        // INR per parking slot

  // Media
  brochureUrl?: string

  isPublished: boolean
  publishAt?: string | null
}

export type ProjectDailyViews = {
  day: string
  views: number
}

export type ProjectAnalytics = {
  daily: ProjectDailyViews[]
  totalViews: number
  leads: {
    total: number
    byStatus: Record<string, number>
  }
}
