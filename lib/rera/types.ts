export type ReraProjectStatus =
  | 'Active'
  | 'Completed'
  | 'Lapsed'
  | 'Under Abeyance'
  | 'Revoked'
  | 'De-Registered'

export type ProjectStatus = ReraProjectStatus

export type TrackingTier = 'daily' | 'weekly' | 'indexed'

export interface ConstructionActivity {
  activityName: string
  section: 'building' | 'common_facilities'
  percentComplete: number
  lastUpdated: string
}

export interface BuildingProgress {
  buildingName: string
  wingName: string
  overallMilestonePct: number
  architectName: string
  architectCoaNo: string
  activities: ConstructionActivity[]
}

export interface ChangelogEvent {
  id: string
  date: string // YYYY-MM-DD
  detectedAt: string // ISO
  category: 'LEGAL' | 'CONSTRUCTION' | 'DOCUMENTS' | 'TIMELINE' | 'INVENTORY' | 'STATUS'
  severity: 'info' | 'warning' | 'critical'
  summary: string
  previousValue?: string
  newValue?: string
  details?: Array<{ label: string; value: string }>
}

export interface BuildingUnitRow {
  buildingName: string
  wingName: string
  floorsProposed: number
  floorsSanctioned: number
  floorsHabitable: number
  residentialUnits: number
  nonResidentialUnits: number
  totalUnits: number
}

export interface FloorSummaryRow {
  buildingName: string
  wingName: string
  floorType: string
  total: number
  sold: number
  unsold: number
  booked: number
  mortgaged: number
}

export interface ParkingRow {
  buildingName: string
  wingName: string
  parkingType: string
  twoWheelerTotal: number
  fourWheelerTotal: number
  visitorParking: number
  totalParking: number
}

export interface SalesBreakdownRow {
  buildingName: string
  total: number
  sold: number
  unsold: number
  booked: number
  mortgaged: number
  ownerForSale: number
  ownerNotForSale: number
  rehab: number
}

export interface BuildingCostRow {
  buildingName: string
  estimatedCostInr: number
  costIncurredInr: number
  workDonePct: number
  balanceCostInr: number
}

export interface EncumbranceRow {
  lenderName: string
  trusteeName: string
  assetDetails: string
  cersaiDeclared: boolean
  uploadDate: string
}

export interface LitigationRow {
  id: string
  courtName: string
  divisionBench: string
  city: string
  caseNumber: string
  year: number
  caseType: string
  injunctionPassed: boolean
}

export interface StatutoryDocumentRow {
  id: string
  category: 'Technical' | 'Legal' | 'Approvals' | 'Financial' | 'Migrated'
  documentName: string
  description: string
  fileName: string
  uploadDate: string
  certificateDate?: string
  udinNumber?: string
  dmsRefNo: string
}

export interface ProfessionalRow {
  role: 'Architect' | 'Engineer' | 'Chartered Accountant' | 'Real Estate Agent'
  name: string
  entityName: string
  registrationNo: string
  designation?: string
}

export interface SroMembershipRow {
  sroBody: string
  membershipNo: string
  lifetime: boolean
  certificateFile: string
}

export interface ComplaintRow {
  id: string
  complaintNo: string
  complaintType: 'Regular' | 'Non-Compliance' | 'Execution'
  complainantRole: 'Buyer' | 'Promoter' | 'Association'
  complainantLabel: string
  respondentLabel: string
  filingDate: string
  status: string
  isEscalated: boolean
  orderFileName?: string
}

export interface ProjectDossier {
  reraId: string
  mahareraViewId: number
  name: string
  status: ProjectStatus
  mahareraCurrentStatus: string
  projectType: string
  acknowledgementNo: string
  registrationDate: string
  originalCompletionDate: string
  revisedCompletionDate: string

  // Tracking & Provenance
  trackingTier: TrackingTier
  lastSyncedAt: string | null
  trackingSince: string | null
  subscriberCount: number
  sourceLabel: string
  officialMahaReraUrl: string
  isSampleData: boolean
  fieldCompleteness?: 'full' | 'partial'

  // Builder / Promoter
  builderBrand: string
  builderSlug: string
  promoterRawName: string
  promoterOrgType: string
  promoterAddress: string

  // Land, Address, Boundaries, Geo
  land: {
    ulbType: string
    landAreaSqm: number
    proposedLandAreaSqm: number
    plotNumber: string
    aggregateAreaSqm: number
    totalPermissibleFsiSqm: number
    proposedBuiltUpAreaSqm: number
  }
  address: {
    addressLine: string
    street: string
    locality: string
    village: string
    taluka: string
    district: string
    state: string
    pincode: string
  }
  boundaries: {
    east: string
    west: string
    north: string
    south: string
  }
  geo: {
    latitude: number | null
    longitude: number | null
    isValid: boolean
  }

  // Summary Metrics
  totalBuildings: number
  totalUnits: number
  soldUnits: number

  // Progress & Changelog
  constructionProgress: BuildingProgress[]
  changelog: ChangelogEvent[]

  // Tab Data
  buildings: BuildingUnitRow[]
  floorSummary: FloorSummaryRow[]
  parking: ParkingRow[]
  sales: SalesBreakdownRow[]
  financials: {
    engineerName: string
    engineerLicenseNo: string
    buildingCosts: BuildingCostRow[]
    developmentCost: {
      estimatedCostInr: number
      costIncurredInr: number
      workDonePct: number
      balanceCostInr: number
    }
    designatedBank: {
      bankName: string
      branchName: string
      bankAddress: string
      accountStatusNote: string
    }
    encumbrances: EncumbranceRow[]
  }
  litigations: LitigationRow[]
  documents: StatutoryDocumentRow[]
  professionals: ProfessionalRow[]
  sroMemberships: SroMembershipRow[]
  complaints: ComplaintRow[]
}

export type ReraProjectDossier = ProjectDossier
