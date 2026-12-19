import type {
  BuildingCostRow,
  BuildingProgress,
  BuildingUnitRow,
  ComplaintRow,
  EncumbranceRow,
  FloorSummaryRow,
  LitigationRow,
  ParkingRow,
  ProfessionalRow,
  ProjectDossier,
  ProjectStatus,
  SalesBreakdownRow,
  SroMembershipRow,
  StatutoryDocumentRow,
} from "@/lib/rera/types";

export interface DomField {
  tab?: string;
  section?: string;
  label: string;
  value: string;
}

export interface DomTable {
  tab?: string;
  section?: string;
  headers: string[];
  rows: string[][];
}

export interface DomLink {
  tab?: string;
  section?: string;
  text: string;
  href: string;
}

export interface DomSnapshot {
  capturedAt?: string;
  url?: string;
  title?: string;
  tabsVisited?: string[];
  fields?: DomField[];
  tables?: DomTable[];
  links?: DomLink[];
  textLines?: string[];
}

const RERA_ID_RE = /\b(P\d{11}|P[RCMP]\d{13})\b/i;

function cleanText(value: unknown): string {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLabel(label: string): string {
  return cleanText(label)
    .toLowerCase()
    .replace(/[*:\-–—()[\]/.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNumberLoose(value: unknown): number {
  const s = cleanText(value)
    .replace(/[₹,%]/g, "")
    .replace(/sq\.?\s*m(?:ts?|trs?|eters?)?/gi, "")
    .replace(/,/g, "")
    .trim();
  const match = s.match(/-?\d+(?:\.\d+)?/);
  if (!match) return 0;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : 0;
}

export function normalizeDateString(value: unknown): string {
  const s = cleanText(value);
  if (!s || s === "-" || s === "—" || /^n\/?a$/i.test(s)) return "";

  // ISO YYYY-MM-DD
  const iso = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (Indian portal standard)
  const dmy = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD MMM YYYY (e.g. 31 Dec 2027)
  const named = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})[,\s]+(\d{4})\b/);
  if (named) {
    const parsed = Date.parse(`${named[1]} ${named[2]} ${named[3]} UTC`);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  }

  const fallbackMs = Date.parse(s);
  if (Number.isFinite(fallbackMs)) {
    return new Date(fallbackMs).toISOString().slice(0, 10);
  }

  return "";
}

export function mapProjectStatus(rawStatus: string | undefined | null): ProjectStatus {
  const s = cleanText(rawStatus).toLowerCase();
  if (!s) return "Active";
  if (/abeyance/.test(s)) return "Under Abeyance";
  if (/revok/.test(s)) return "Revoked";
  if (/de-?register|deregister|withdrawn/.test(s)) return "De-Registered";
  if (/laps/.test(s)) return "Lapsed";
  if (/complet|occupancy\s*cert|oc\s*receiv/.test(s)) return "Completed";
  return "Active";
}

function isMeaningfulValue(v: string): boolean {
  const s = cleanText(v);
  if (!s) return false;
  if (/^[-–—.]+$/.test(s)) return false;
  if (/^(na|n\/a|nil|none|null|undefined|not\s*applicable|not\s*available|select)$/i.test(s)) {
    return false;
  }
  return true;
}

function findField(
  fields: DomField[],
  patterns: RegExp[],
  sectionPatterns?: RegExp[]
): string {
  const candidates = sectionPatterns
    ? fields.filter((f) => {
        const ctx = `${f.tab || ""} ${f.section || ""}`;
        return sectionPatterns.some((re) => re.test(ctx));
      })
    : fields;

  for (const pool of sectionPatterns ? [candidates, fields] : [fields]) {
    for (const pattern of patterns) {
      for (const field of pool) {
        const norm = normalizeLabel(field.label);
        if (pattern.test(norm) && isMeaningfulValue(field.value)) {
          return cleanText(field.value);
        }
      }
    }
  }
  return "";
}

function colIndex(headers: string[], patterns: RegExp[]): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(normalizeLabel(h)));
    if (idx !== -1) return idx;
  }
  return -1;
}

function inferDocCategory(
  sectionText: string,
  docName: string
): StatutoryDocumentRow["category"] {
  const combined = `${sectionText} ${docName}`.toLowerCase();
  if (/migrat/.test(combined)) return "Migrated";
  if (/financ|form\s*3|ca\s*cert|balance\s*sheet|encumbrance|cersai|bank/.test(combined)) {
    return "Financial";
  }
  if (/legal|title|litigation|agreement|allotment|proforma|declaration|form\s*b/.test(combined)) {
    return "Legal";
  }
  if (
    /approv|commencement|cc\b|i\.?o\.?d|sanction|noc|na\s*order|registration\s*cert|extension\s*cert|layout/.test(
      combined
    )
  ) {
    return "Approvals";
  }
  return "Technical";
}

function inferProfessionalRole(
  sectionText: string,
  rowText: string
): ProfessionalRow["role"] | null {
  const combined = `${sectionText} ${rowText}`.toLowerCase();
  if (/architect|coa\b/.test(combined)) return "Architect";
  if (/chartered\s*accountant|\bca\b|icai/.test(combined)) return "Chartered Accountant";
  if (/agent|broker|channel\s*partner/.test(combined)) return "Real Estate Agent";
  if (/engineer|structural|rcc/.test(combined)) return "Engineer";
  return null;
}

export interface DomExtractedData {
  reraId?: string;
  name?: string;
  status?: ProjectStatus;
  mahareraCurrentStatus?: string;
  projectType?: string;
  acknowledgementNo?: string;
  registrationDate?: string;
  originalCompletionDate?: string;
  revisedCompletionDate?: string;
  promoterRawName?: string;
  promoterOrgType?: string;
  promoterAddress?: string;
  land: Partial<ProjectDossier["land"]>;
  address: Partial<ProjectDossier["address"]>;
  boundaries: Partial<ProjectDossier["boundaries"]>;
  geo: Partial<ProjectDossier["geo"]>;
  totalUnits?: number;
  soldUnits?: number;
  buildings: BuildingUnitRow[];
  floorSummary: FloorSummaryRow[];
  parking: ParkingRow[];
  sales: SalesBreakdownRow[];
  constructionProgress: BuildingProgress[];
  financials: {
    engineerName?: string;
    engineerLicenseNo?: string;
    buildingCosts: BuildingCostRow[];
    developmentCost?: ProjectDossier["financials"]["developmentCost"];
    designatedBank?: Partial<ProjectDossier["financials"]["designatedBank"]>;
    encumbrances: EncumbranceRow[];
  };
  litigations: LitigationRow[];
  documents: StatutoryDocumentRow[];
  professionals: ProfessionalRow[];
  sroMemberships: SroMembershipRow[];
  complaints: ComplaintRow[];
  stats: {
    fieldCount: number;
    tableCount: number;
    tabsVisited: string[];
  };
}

/**
 * Extracts structured PropLedger dossier fields and disclosure tables from a
 * DOM snapshot captured off the rendered MahaRERA / MahaCRITI project page.
 *
 * Used both as a fallback when portal XHR payloads are encrypted or renamed,
 * and as enrichment when individual API calls were missed.
 */
export function extractFromDomSnapshot(snapshot: DomSnapshot | undefined | null): DomExtractedData {
  const empty: DomExtractedData = {
    land: {},
    address: {},
    boundaries: {},
    geo: {},
    buildings: [],
    floorSummary: [],
    parking: [],
    sales: [],
    constructionProgress: [],
    financials: {
      buildingCosts: [],
      encumbrances: [],
    },
    litigations: [],
    documents: [],
    professionals: [],
    sroMemberships: [],
    complaints: [],
    stats: { fieldCount: 0, tableCount: 0, tabsVisited: [] },
  };

  if (!snapshot || typeof snapshot !== "object") return empty;

  const fields = Array.isArray(snapshot.fields) ? snapshot.fields : [];
  const tables = Array.isArray(snapshot.tables) ? snapshot.tables : [];
  const links = Array.isArray(snapshot.links) ? snapshot.links : [];
  const textLines = Array.isArray(snapshot.textLines) ? snapshot.textLines : [];

  empty.stats = {
    fieldCount: fields.length,
    tableCount: tables.length,
    tabsVisited: Array.isArray(snapshot.tabsVisited) ? snapshot.tabsVisited : [],
  };

  // ── Core identity & dates ────────────────────────────────────────────────
  const fieldReraId = findField(fields, [
    /^(maha\s*)?rera\s*registration\s*(no|number|id)$/,
    /^project\s*registration\s*(no|number)$/,
    /^registration\s*(no|number)$/,
    /^rera\s*(id|no|number)$/,
  ]);
  const textReraId =
    fieldReraId.match(RERA_ID_RE)?.[1] ||
    textLines.map((l) => l.match(RERA_ID_RE)?.[1]).find(Boolean) ||
    "";
  if (textReraId) empty.reraId = textReraId.toUpperCase();

  const projectName = findField(fields, [
    /^project\s*name$/,
    /^name\s*of\s*(the\s*)?project$/,
    /^project\s*title$/,
  ]);
  if (projectName) {
    empty.name = projectName;
  } else if (
    snapshot.title &&
    !/maharera|project\s*details|project\s*search|mahacriti/i.test(snapshot.title)
  ) {
    empty.name = cleanText(snapshot.title);
  }

  const rawStatus = findField(fields, [
    /^project\s*(current\s*)?status$/,
    /^current\s*status$/,
    /^registration\s*status$/,
    /^status$/,
  ]);
  if (rawStatus) {
    empty.mahareraCurrentStatus = rawStatus;
    empty.status = mapProjectStatus(rawStatus);
  }

  const projectType = findField(fields, [
    /^project\s*type$/,
    /^type\s*of\s*project$/,
    /^project\s*category$/,
  ]);
  if (projectType) empty.projectType = projectType;

  const ackNo = findField(fields, [
    /^acknowledg(e)?ment\s*(no|number)$/,
    /^application\s*(no|number)$/,
    /^ack\s*(no|number)$/,
  ]);
  if (ackNo) empty.acknowledgementNo = ackNo;

  const regDate = normalizeDateString(
    findField(fields, [
      /^(rera\s*)?registration\s*date$/,
      /^date\s*of\s*registration$/,
      /^project\s*registration\s*date$/,
      /^certificate\s*issue\s*date$/,
    ])
  );
  if (regDate) empty.registrationDate = regDate;

  const origComp = normalizeDateString(
    findField(fields, [
      /^original\s*(project\s*)?propos(ed|e)\s*(date\s*of\s*)?completion/,
      /^propos(ed|e)\s*date\s*of\s*completion$/,
      /^propos(ed|e)\s*completion\s*date$/,
      /^completion\s*date$/,
    ])
  );
  const revComp = normalizeDateString(
    findField(fields, [
      /^revised\s*(propos(ed|e)\s*)?(date\s*of\s*)?completion/,
      /^extended\s*(propos(ed|e)\s*)?(date\s*of\s*)?completion/,
      /^revised\s*completion\s*date$/,
    ])
  );
  if (origComp) empty.originalCompletionDate = origComp;
  if (revComp) empty.revisedCompletionDate = revComp;
  else if (origComp) empty.revisedCompletionDate = origComp;

  // ── Promoter ─────────────────────────────────────────────────────────────
  const promoterName = findField(
    fields,
    [
      /^promoter\s*name$/,
      /^name\s*of\s*(the\s*)?promoter$/,
      /^organization\s*name$/,
      /^name\s*of\s*organization$/,
      /^developer\s*name$/,
      /^company\s*name$/,
      /^entity\s*name$/,
    ],
    [/promoter|organization|developer/i]
  );
  if (promoterName) empty.promoterRawName = promoterName;

  const orgType = findField(
    fields,
    [/^organization\s*type$/, /^promoter\s*type$/, /^type\s*of\s*organization$/, /^entity\s*type$/],
    [/promoter|organization/i]
  );
  if (orgType) empty.promoterOrgType = orgType;

  const promoterAddr = findField(
    fields,
    [/^promoter\s*address$/, /^registered\s*office\s*address$/, /^office\s*address$/],
    [/promoter|organization/i]
  );
  if (promoterAddr) empty.promoterAddress = promoterAddr;

  // ── Land & FSI ───────────────────────────────────────────────────────────
  const ulb = findField(fields, [
    /^ulb\s*type/,
    /^planning\s*authority/,
    /^local\s*authority/,
    /^competent\s*authority/,
    /^municipal/,
  ]);
  if (ulb) empty.land.ulbType = ulb;

  const landArea = parseNumberLoose(
    findField(fields, [
      /^total\s*area\s*of\s*land/,
      /^total\s*land\s*area/,
      /^land\s*area/,
      /^area\s*in\s*sq\s*m/,
    ])
  );
  if (landArea > 0) empty.land.landAreaSqm = landArea;

  const proposedLand = parseNumberLoose(
    findField(fields, [/^proposed\s*land\s*area/, /^net\s*plot\s*area/, /^proposed\s*area/])
  );
  if (proposedLand > 0) empty.land.proposedLandAreaSqm = proposedLand;

  const plotNo = findField(fields, [
    /^plot\s*(bearing\s*)?(no|number)/,
    /^cts\s*(no|number)/,
    /^survey\s*(no|number)/,
    /^gat\s*(no|number)/,
    /^final\s*plot/,
  ]);
  if (plotNo) empty.land.plotNumber = plotNo;

  const aggArea = parseNumberLoose(
    findField(fields, [/^aggregate\s*area/, /^recreational\s*open\s*space/])
  );
  if (aggArea > 0) empty.land.aggregateAreaSqm = aggArea;

  const permFsi = parseNumberLoose(
    findField(fields, [
      /^total\s*permissible\s*(plot\s*)?fsi/,
      /^permissible\s*fsi/,
      /^sanctioned\s*fsi/,
      /^built\s*up\s*area\s*as\s*per\s*approved\s*fsi/,
    ])
  );
  if (permFsi > 0) empty.land.totalPermissibleFsiSqm = permFsi;

  const propBua = parseNumberLoose(
    findField(fields, [
      /^proposed\s*built\s*up\s*area/,
      /^total\s*summarized\s*fsi/,
      /^proposed\s*fsi/,
      /^total\s*built\s*up\s*area/,
    ])
  );
  if (propBua > 0) empty.land.proposedBuiltUpAreaSqm = propBua;

  // ── Address, Boundaries, Geo ─────────────────────────────────────────────
  const addrLine = findField(
    fields,
    [/^project\s*address$/, /^site\s*address$/, /^address\s*line/, /^address$/],
    [/address|location|site|land/i]
  );
  if (addrLine) empty.address.addressLine = addrLine;

  const street = findField(fields, [/^street(\s*name)?$/, /^road(\s*name)?$/]);
  if (street) empty.address.street = street;

  const locality = findField(fields, [/^locality$/, /^location$/, /^area\s*name$/]);
  if (locality) empty.address.locality = locality;

  const village = findField(fields, [/^village(\s*name)?$/]);
  if (village) empty.address.village = village;

  const taluka = findField(fields, [/^taluka(\s*name)?$/, /^tehsil$/]);
  if (taluka) empty.address.taluka = taluka;

  const district = findField(fields, [/^district(\s*name)?$/]);
  if (district) empty.address.district = district;

  const state = findField(fields, [/^state(\s*name)?$/]);
  if (state) empty.address.state = state;

  const pincode = findField(fields, [/^pin\s*code$/, /^pincode$/, /^postal\s*code$/]);
  const pinDigits = pincode.match(/\b(\d{6})\b/)?.[1];
  if (pinDigits) empty.address.pincode = pinDigits;

  const bEast = findField(fields, [/^(boundaries\s*)?east(\s*boundary)?$/]);
  const bWest = findField(fields, [/^(boundaries\s*)?west(\s*boundary)?$/]);
  const bNorth = findField(fields, [/^(boundaries\s*)?north(\s*boundary)?$/]);
  const bSouth = findField(fields, [/^(boundaries\s*)?south(\s*boundary)?$/]);
  if (bEast) empty.boundaries.east = bEast;
  if (bWest) empty.boundaries.west = bWest;
  if (bNorth) empty.boundaries.north = bNorth;
  if (bSouth) empty.boundaries.south = bSouth;

  const lat = parseNumberLoose(findField(fields, [/^latitude$/]));
  const lng = parseNumberLoose(findField(fields, [/^longitude$/]));
  if (lat > 15 && lat < 23 && lng > 72 && lng < 81) {
    empty.geo = { latitude: lat, longitude: lng, isValid: true };
  }

  // ── Bank & Engineer scalar fields ────────────────────────────────────────
  const bankName = findField(fields, [/^bank\s*(full\s*)?name$/, /^name\s*of\s*bank$/]);
  const branchName = findField(fields, [/^branch\s*(full\s*)?name$/, /^bank\s*branch$/]);
  const bankAddress = findField(fields, [/^bank\s*address$/, /^branch\s*address$/]);
  if (bankName || branchName || bankAddress) {
    empty.financials.designatedBank = {
      ...(bankName ? { bankName } : {}),
      ...(branchName ? { branchName } : {}),
      ...(bankAddress ? { bankAddress } : {}),
    };
  }

  const engName = findField(fields, [/^engineer\s*name$/, /^name\s*of\s*engineer$/]);
  const engLic = findField(fields, [/^engineer\s*license/, /^license\s*(no|number)$/]);
  if (engName) empty.financials.engineerName = engName;
  if (engLic) empty.financials.engineerLicenseNo = engLic;

  // ── Tables classification ────────────────────────────────────────────────
  const seenDocs = new Set<string>();
  const seenProfs = new Set<string>();

  for (const table of tables) {
    const headers = (table.headers || []).map(cleanText);
    const rows = (table.rows || [])
      .map((r) => r.map(cleanText))
      .filter((r) => r.some((cell) => isMeaningfulValue(cell)));
    if (headers.length === 0 || rows.length === 0) continue;

    const section = `${table.tab || ""} ${table.section || ""}`.trim();
    const headerJoined = headers.map(normalizeLabel).join(" | ");

    // 1. Building / Wing Unit Summary
    if (
      /building|tower|wing/.test(headerJoined) &&
      (/floor|sanction|habitable|proposed/.test(headerJoined) ||
        /residential|non\s*residential|total\s*unit/.test(headerJoined)) &&
      !/sold|booked|unsold|mortgage|estimated\s*cost|parking/.test(headerJoined)
    ) {
      const iBldg = colIndex(headers, [/building|tower/]);
      const iWing = colIndex(headers, [/wing/]);
      const iProp = colIndex(headers, [/proposed.*floor|floor.*proposed/]);
      const iSanc = colIndex(headers, [/sanction.*floor|floor.*sanction|no.*of.*floor/]);
      const iHab = colIndex(headers, [/habitable/]);
      const iRes = colIndex(headers, [/residential/]);
      const iNonRes = colIndex(headers, [/non\s*residential|commercial/]);
      const iTot = colIndex(headers, [/total.*unit|no.*of.*unit|apartment/]);

      for (const row of rows) {
        const buildingName = (iBldg >= 0 ? row[iBldg] : row[0]) || "Building";
        if (/^total$/i.test(buildingName)) continue;
        const residentialUnits = iRes >= 0 ? parseNumberLoose(row[iRes]) : 0;
        const nonResidentialUnits = iNonRes >= 0 ? parseNumberLoose(row[iNonRes]) : 0;
        const totalUnits =
          iTot >= 0 ? parseNumberLoose(row[iTot]) : residentialUnits + nonResidentialUnits;
        empty.buildings.push({
          buildingName,
          wingName: (iWing >= 0 && row[iWing]) || "NA",
          floorsProposed: iProp >= 0 ? parseNumberLoose(row[iProp]) : 0,
          floorsSanctioned: iSanc >= 0 ? parseNumberLoose(row[iSanc]) : 0,
          floorsHabitable: iHab >= 0 ? parseNumberLoose(row[iHab]) : 0,
          residentialUnits,
          nonResidentialUnits,
          totalUnits,
        });
      }
      continue;
    }

    // 2. Floor Summary & Sales / Inventory breakdown
    if (
      /sold|booked|unsold|allotted|inventory|apartment\s*type|floor\s*type/.test(headerJoined) &&
      /unit|apartment|total|sold|booked/.test(headerJoined) &&
      !/parking/.test(headerJoined)
    ) {
      const iBldg = colIndex(headers, [/building|tower/]);
      const iWing = colIndex(headers, [/wing/]);
      const iType = colIndex(headers, [/floor\s*type|apartment\s*type|unit\s*type|type/]);
      const iTotal = colIndex(headers, [/total.*unit|no.*of.*apartment|no.*of.*unit|^total$/]);
      const iSold = colIndex(headers, [/\bsold\b|allotted|agreement/]);
      const iBooked = colIndex(headers, [/\bbooked\b/]);
      const iUnsold = colIndex(headers, [/unsold|un\s*sold|available/]);
      const iMort = colIndex(headers, [/mortgage/]);
      const iOwnerSale = colIndex(headers, [/owner.*for\s*sale|landowner.*sale/]);
      const iOwnerNot = colIndex(headers, [/owner.*not\s*for\s*sale/]);
      const iRehab = colIndex(headers, [/rehab/]);

      for (const row of rows) {
        const bName = (iBldg >= 0 && row[iBldg]) || (iType >= 0 && row[iType]) || row[0] || "Building";
        if (/^total$/i.test(bName)) continue;
        const total = iTotal >= 0 ? parseNumberLoose(row[iTotal]) : 0;
        const sold = iSold >= 0 ? parseNumberLoose(row[iSold]) : 0;
        const booked = iBooked >= 0 ? parseNumberLoose(row[iBooked]) : 0;
        const unsold =
          iUnsold >= 0 ? parseNumberLoose(row[iUnsold]) : Math.max(0, total - sold - booked);
        const mortgaged = iMort >= 0 ? parseNumberLoose(row[iMort]) : 0;

        if (total === 0 && sold === 0 && booked === 0 && unsold === 0) continue;

        empty.floorSummary.push({
          buildingName: bName,
          wingName: (iWing >= 0 && row[iWing]) || "NA",
          floorType: (iType >= 0 && row[iType]) || "Habitable Floor",
          total,
          sold,
          unsold,
          booked,
          mortgaged,
        });

        empty.sales.push({
          buildingName: bName,
          total,
          sold,
          unsold,
          booked,
          mortgaged,
          ownerForSale: iOwnerSale >= 0 ? parseNumberLoose(row[iOwnerSale]) : 0,
          ownerNotForSale: iOwnerNot >= 0 ? parseNumberLoose(row[iOwnerNot]) : 0,
          rehab: iRehab >= 0 ? parseNumberLoose(row[iRehab]) : 0,
        });
      }
      continue;
    }

    // 3. Parking
    if (/parking/.test(headerJoined) || /parking/i.test(section)) {
      const iBldg = colIndex(headers, [/building|tower/]);
      const iWing = colIndex(headers, [/wing/]);
      const iType = colIndex(headers, [/parking\s*type|type/]);
      const iTwo = colIndex(headers, [/2\s*wheel|two\s*wheel/]);
      const iFour = colIndex(headers, [/4\s*wheel|four\s*wheel|covered|open|car/]);
      const iVis = colIndex(headers, [/visitor/]);
      const iTot = colIndex(headers, [/total|proposed|no.*of/]);

      for (const row of rows) {
        const twoWheelerTotal = iTwo >= 0 ? parseNumberLoose(row[iTwo]) : 0;
        const fourWheelerTotal = iFour >= 0 ? parseNumberLoose(row[iFour]) : 0;
        const visitorParking = iVis >= 0 ? parseNumberLoose(row[iVis]) : 0;
        const totalParking =
          iTot >= 0
            ? parseNumberLoose(row[iTot])
            : twoWheelerTotal + fourWheelerTotal + visitorParking;
        if (totalParking === 0 && twoWheelerTotal === 0 && fourWheelerTotal === 0) continue;
        empty.parking.push({
          buildingName: (iBldg >= 0 && row[iBldg]) || "Project",
          wingName: (iWing >= 0 && row[iWing]) || "NA",
          parkingType: (iType >= 0 && row[iType]) || "Declared Parking",
          twoWheelerTotal,
          fourWheelerTotal,
          visitorParking,
          totalParking,
        });
      }
      continue;
    }

    // 4. Construction Progress / Form 1 Milestones
    if (
      (/task|activity|particulars|milestone|work\s*item/.test(headerJoined) &&
        /percent|%|progress|work\s*done|complet/.test(headerJoined)) ||
      /construction\s*progress|building\s*task|development\s*work/i.test(section)
    ) {
      const iTask = colIndex(headers, [/task|activity|particulars|milestone|work|description/]);
      const iPct = colIndex(headers, [/percent|%|work\s*done|progress|complet/]);
      const iDate = colIndex(headers, [/date|updated/]);
      if (iTask >= 0 && iPct >= 0) {
        const isCommon = /common|facilit|infrastructure|development\s*work/i.test(section);
        const activities = rows
          .filter((r) => isMeaningfulValue(r[iTask]))
          .map((r) => ({
            activityName: r[iTask],
            section: (isCommon ? "common_facilities" : "building") as
              | "building"
              | "common_facilities",
            percentComplete: Math.min(100, Math.max(0, parseNumberLoose(r[iPct]))),
            lastUpdated:
              (iDate >= 0 ? normalizeDateString(r[iDate]) : "") ||
              new Date().toISOString().slice(0, 10),
          }));

        if (activities.length > 0) {
          const avg = Math.round(
            activities.reduce((sum, a) => sum + a.percentComplete, 0) / activities.length
          );
          const bLabel =
            cleanText(table.section || "") ||
            (isCommon ? "Common Facilities & Infrastructure" : `Building ${empty.constructionProgress.length + 1}`);
          empty.constructionProgress.push({
            buildingName: bLabel,
            wingName: "NA",
            overallMilestonePct: avg,
            architectName: "Reported on MahaRERA",
            architectCoaNo: "—",
            activities,
          });
        }
      }
      continue;
    }

    // 5. Financial / Cost Estimation tables
    if (/estimated\s*cost|cost\s*incurred|balance\s*cost/.test(headerJoined)) {
      const iBldg = colIndex(headers, [/building|tower|particulars|head|name/]);
      const iEst = colIndex(headers, [/estimated\s*cost/]);
      const iInc = colIndex(headers, [/cost\s*incurred|incurred/]);
      const iPct = colIndex(headers, [/work\s*done|percent|%/]);
      const iBal = colIndex(headers, [/balance/]);

      for (const row of rows) {
        const name = (iBldg >= 0 && row[iBldg]) || `Item ${empty.financials.buildingCosts.length + 1}`;
        const estimatedCostInr = iEst >= 0 ? parseNumberLoose(row[iEst]) : 0;
        const costIncurredInr = iInc >= 0 ? parseNumberLoose(row[iInc]) : 0;
        const balanceCostInr =
          iBal >= 0 ? parseNumberLoose(row[iBal]) : Math.max(0, estimatedCostInr - costIncurredInr);
        const workDonePct =
          iPct >= 0
            ? parseNumberLoose(row[iPct])
            : estimatedCostInr > 0
              ? Math.round((costIncurredInr / estimatedCostInr) * 100)
              : 0;
        if (estimatedCostInr === 0 && costIncurredInr === 0) continue;

        if (/development|common|infrastructure|land\s*cost/i.test(name)) {
          empty.financials.developmentCost = {
            estimatedCostInr,
            costIncurredInr,
            workDonePct,
            balanceCostInr,
          };
        } else {
          empty.financials.buildingCosts.push({
            buildingName: name,
            estimatedCostInr,
            costIncurredInr,
            workDonePct,
            balanceCostInr,
          });
        }
      }
      continue;
    }

    // 6. Bank table
    if (/bank\s*name|branch\s*name|ifsc/.test(headerJoined)) {
      const iBank = colIndex(headers, [/bank\s*name|bank/]);
      const iBranch = colIndex(headers, [/branch/]);
      const iAddr = colIndex(headers, [/address/]);
      const first = rows[0];
      if (first) {
        empty.financials.designatedBank = {
          bankName: (iBank >= 0 && first[iBank]) || empty.financials.designatedBank?.bankName,
          branchName: (iBranch >= 0 && first[iBranch]) || empty.financials.designatedBank?.branchName,
          bankAddress: (iAddr >= 0 && first[iAddr]) || empty.financials.designatedBank?.bankAddress,
        };
      }
      continue;
    }

    // 7. Encumbrances / CERSAI
    if (/lender|encumbrance|cersai|mortgagee|trustee/.test(headerJoined) || /encumbrance/i.test(section)) {
      const iLender = colIndex(headers, [/lender|bank|institution|creditor/]);
      const iTrustee = colIndex(headers, [/trustee/]);
      const iAsset = colIndex(headers, [/asset|property|security|details/]);
      const iCersai = colIndex(headers, [/cersai/]);
      const iDate = colIndex(headers, [/date|upload/]);

      for (const row of rows) {
        const lenderName = (iLender >= 0 && row[iLender]) || row[0];
        if (!isMeaningfulValue(lenderName)) continue;
        empty.financials.encumbrances.push({
          lenderName,
          trusteeName: (iTrustee >= 0 && row[iTrustee]) || "—",
          assetDetails: (iAsset >= 0 && row[iAsset]) || "—",
          cersaiDeclared: iCersai >= 0 ? /yes|true|declared|registered/i.test(row[iCersai]) : false,
          uploadDate: iDate >= 0 ? normalizeDateString(row[iDate]) : "",
        });
      }
      continue;
    }

    // 8. Litigation
    if (/court|case\s*no|case\s*number|litigation|injunction/.test(headerJoined) || /litigation/i.test(section)) {
      const iCourt = colIndex(headers, [/court/]);
      const iBench = colIndex(headers, [/bench|division/]);
      const iCity = colIndex(headers, [/city|place|district/]);
      const iCase = colIndex(headers, [/case\s*(no|number)/]);
      const iYear = colIndex(headers, [/year/]);
      const iType = colIndex(headers, [/case\s*type|type|nature/]);
      const iInj = colIndex(headers, [/injunction|interim|order/]);

      for (const row of rows) {
        const courtName = (iCourt >= 0 && row[iCourt]) || "";
        const caseNumber = (iCase >= 0 && row[iCase]) || "";
        if (!isMeaningfulValue(courtName) && !isMeaningfulValue(caseNumber)) continue;
        empty.litigations.push({
          id: `dom-lit-${empty.litigations.length}`,
          courtName: courtName || "Court",
          divisionBench: (iBench >= 0 && row[iBench]) || "—",
          city: (iCity >= 0 && row[iCity]) || "—",
          caseNumber: caseNumber || "—",
          year: iYear >= 0 ? parseNumberLoose(row[iYear]) : 0,
          caseType: (iType >= 0 && row[iType]) || "Legal Proceeding",
          injunctionPassed: iInj >= 0 ? /yes|true|passed|granted/i.test(row[iInj]) : false,
        });
      }
      continue;
    }

    // 9. Complaints
    if (/complaint\s*(no|number|id)|complainant|respondent/.test(headerJoined) || /complaint/i.test(section)) {
      const iNo = colIndex(headers, [/complaint\s*(no|number|id)|reg\s*no/]);
      const iType = colIndex(headers, [/type/]);
      const iResp = colIndex(headers, [/respondent|promoter/]);
      const iDate = colIndex(headers, [/date|filing/]);
      const iStat = colIndex(headers, [/status|stage/]);
      const iOrder = colIndex(headers, [/order|document|file/]);

      for (const row of rows) {
        const complaintNo = (iNo >= 0 && row[iNo]) || row[0];
        if (!isMeaningfulValue(complaintNo)) continue;
        const status = (iStat >= 0 && row[iStat]) || "Recorded";
        empty.complaints.push({
          id: `dom-cmp-${empty.complaints.length}`,
          complaintNo,
          complaintType: /non-?compliance/i.test(iType >= 0 ? row[iType] : status)
            ? "Non-Compliance"
            : /execution/i.test(iType >= 0 ? row[iType] : status)
              ? "Execution"
              : "Regular",
          complainantRole: "Buyer",
          complainantLabel: "Allottee (Redacted)",
          respondentLabel: (iResp >= 0 && row[iResp]) || empty.promoterRawName || "Promoter",
          filingDate: iDate >= 0 ? normalizeDateString(row[iDate]) : "",
          status,
          isEscalated: /non-compliance|warrant|execution|recovery/i.test(status),
          orderFileName: iOrder >= 0 && isMeaningfulValue(row[iOrder]) ? row[iOrder] : undefined,
        });
      }
      continue;
    }

    // 10. SRO Memberships
    if (/\bsro\b|self\s*regulatory|membership\s*(no|number)/.test(headerJoined) || /\bsro\b/i.test(section)) {
      const iBody = colIndex(headers, [/sro|organization|body|name/]);
      const iMem = colIndex(headers, [/membership\s*(no|number)|member\s*no/]);
      const iLife = colIndex(headers, [/lifetime|validity/]);
      const iFile = colIndex(headers, [/certificate|file|document/]);
      for (const row of rows) {
        const sroBody = (iBody >= 0 && row[iBody]) || row[0];
        if (!isMeaningfulValue(sroBody)) continue;
        empty.sroMemberships.push({
          sroBody,
          membershipNo: (iMem >= 0 && row[iMem]) || "—",
          lifetime: iLife >= 0 ? /yes|life|true/i.test(row[iLife]) : false,
          certificateFile: (iFile >= 0 && row[iFile]) || "",
        });
      }
      continue;
    }

    // 11. Professionals & Agents
    if (
      /architect|engineer|chartered\s*accountant|agent|professional|coa\b|icai|license\s*no|rera\s*reg/.test(
        headerJoined
      ) ||
      /professional|architect|engineer|agent|member|past\s*experience/i.test(section)
    ) {
      const iRole = colIndex(headers, [/role|type|designation|category/]);
      const iName = colIndex(headers, [/^name$|professional\s*name|agent\s*name|officer|person/]);
      const iEntity = colIndex(headers, [/entity|organization|company|firm/]);
      const iReg = colIndex(headers, [/coa|license|icai|reg|registration|certificate\s*no/]);

      for (const row of rows) {
        const role = inferProfessionalRole(section, `${iRole >= 0 ? row[iRole] : ""} ${row.join(" ")}`);
        if (!role) continue;
        const name = (iName >= 0 && row[iName]) || (iEntity >= 0 && row[iEntity]) || row[0];
        if (!isMeaningfulValue(name)) continue;
        const regNo = (iReg >= 0 && row[iReg]) || "—";
        const key = `${role}|${name.toLowerCase()}|${regNo.toLowerCase()}`;
        if (seenProfs.has(key)) continue;
        seenProfs.add(key);

        empty.professionals.push({
          role,
          name,
          entityName: (iEntity >= 0 && row[iEntity]) || name,
          registrationNo: regNo,
          designation: iRole >= 0 && isMeaningfulValue(row[iRole]) ? row[iRole] : undefined,
        });
      }
      continue;
    }

    // 12. Statutory Documents
    if (
      /document|certificate|file\s*name|upload|udin|view\s*doc/.test(headerJoined) ||
      /document|upload|certificate|approval/i.test(section)
    ) {
      const iName = colIndex(headers, [/document\s*name|document\s*type|document|particulars|title/]);
      const iDesc = colIndex(headers, [/description|details|remarks/]);
      const iFile = colIndex(headers, [/file\s*name|attachment|view|download/]);
      const iUpload = colIndex(headers, [/upload\s*date|uploaded|created/]);
      const iCert = colIndex(headers, [/certificate\s*date|issue\s*date/]);
      const iUdin = colIndex(headers, [/udin/]);

      for (const row of rows) {
        const docName = (iName >= 0 && row[iName]) || row[0];
        if (!isMeaningfulValue(docName)) continue;
        const category = inferDocCategory(section, docName);
        const fileName = (iFile >= 0 && isMeaningfulValue(row[iFile]) && row[iFile]) || `${docName.slice(0, 40)}.pdf`;
        const key = `${category}|${docName.toLowerCase()}|${fileName.toLowerCase()}`;
        if (seenDocs.has(key)) continue;
        seenDocs.add(key);

        empty.documents.push({
          id: `dom-doc-${empty.documents.length}`,
          category,
          documentName: docName,
          description: (iDesc >= 0 && row[iDesc]) || section || category,
          fileName,
          uploadDate: iUpload >= 0 ? normalizeDateString(row[iUpload]) : "",
          certificateDate: iCert >= 0 ? normalizeDateString(row[iCert]) || undefined : undefined,
          udinNumber: iUdin >= 0 && isMeaningfulValue(row[iUdin]) ? row[iUdin] : undefined,
          dmsRefNo: "dom-captured",
        });
      }
    }
  }

  // Also collect PDF links that weren't in a document table
  for (const link of links) {
    const label = cleanText(link.text || link.href.split("/").pop() || "");
    if (!label) continue;
    const category = inferDocCategory(link.section || link.tab || "", label);
    const key = `${category}|${label.toLowerCase()}`;
    if (seenDocs.has(key)) continue;
    if (empty.documents.some((d) => d.documentName.toLowerCase() === label.toLowerCase())) continue;
    seenDocs.add(key);
    empty.documents.push({
      id: `dom-link-${empty.documents.length}`,
      category,
      documentName: label,
      description: link.section || link.tab || "Captured from MahaRERA project page",
      fileName: label.toLowerCase().endsWith(".pdf") ? label : `${label}.pdf`,
      uploadDate: "",
      dmsRefNo: link.href.slice(0, 200),
    });
  }

  // Compute totals from buildings / sales if not directly present
  const unitsFromFields = parseNumberLoose(
    findField(fields, [/^total\s*(no\.?\s*of\s*)?(units|apartments|tenements)/])
  );
  const soldFromFields = parseNumberLoose(
    findField(fields, [/^total\s*(no\.?\s*of\s*)?(sold|booked)\s*(units|apartments)/])
  );

  const unitsFromTables =
    empty.buildings.reduce((s, b) => s + b.totalUnits, 0) ||
    empty.sales.reduce((s, r) => s + r.total, 0);
  const soldFromTables = empty.sales.reduce((s, r) => s + r.sold, 0);

  if (unitsFromFields > 0 || unitsFromTables > 0) {
    empty.totalUnits = unitsFromFields || unitsFromTables;
  }
  if (soldFromFields > 0 || soldFromTables > 0) {
    empty.soldUnits = soldFromFields || soldFromTables;
  }

  return empty;
}
