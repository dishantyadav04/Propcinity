import type {
  ChangelogEvent,
  ParkingRow,
  ProfessionalRow,
  ProjectDossier,
  StatutoryDocumentRow,
} from "@/lib/rera/types";
import {
  type DomSnapshot,
  extractFromDomSnapshot,
  mapProjectStatus,
  normalizeDateString,
} from "@/lib/rera/dom-normalizer";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

function unwrap<T = AnyRecord>(entry: unknown): T | undefined {
  if (!entry || typeof entry !== "object") return undefined;
  const obj = entry as AnyRecord;
  if ("responseObject" in obj && obj.responseObject != null) return obj.responseObject as T;
  if ("data" in obj && obj.data != null && typeof obj.data === "object") return obj.data as T;
  if ("result" in obj && obj.result != null && typeof obj.result === "object") return obj.result as T;
  return obj as T;
}

function findEndpoint(
  raw: AnyRecord,
  exactKeys: string[],
  fuzzyPatterns: RegExp[] = []
): unknown {
  for (const key of exactKeys) {
    if (key in raw && raw[key] != null) return raw[key];
  }

  const rawKeys = Object.keys(raw).filter((k) => !k.startsWith("__"));
  const lowerMap = new Map(rawKeys.map((k) => [k.toLowerCase(), k]));

  for (const key of exactKeys) {
    const found = lowerMap.get(key.toLowerCase());
    if (found && raw[found] != null) return raw[found];
  }

  for (const re of fuzzyPatterns) {
    const match = rawKeys.find((k) => re.test(k));
    if (match && raw[match] != null) return raw[match];
  }
  return undefined;
}

function asArray(entry: unknown): AnyRecord[] {
  const val = unwrap(entry);
  if (Array.isArray(val)) return val as AnyRecord[];
  if (val && typeof val === "object") {
    for (const v of Object.values(val as AnyRecord)) {
      if (Array.isArray(v)) return v as AnyRecord[];
    }
  }
  return [];
}

function pickStr(...values: unknown[]): string {
  for (const v of values) {
    const s = String(v ?? "").trim();
    if (s && s !== "—" && s !== "-" && s.toLowerCase() !== "null" && s.toLowerCase() !== "undefined") {
      return s;
    }
  }
  return "";
}

function pickNum(...values: unknown[]): number {
  for (const v of values) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function inferDocCategoryFromObj(d: AnyRecord, fallback: StatutoryDocumentRow["category"]): StatutoryDocumentRow["category"] {
  const txt = `${d.documentCategory || d.category || d.moduleName || d.documentName || ""}`.toLowerCase();
  if (/migrat/.test(txt)) return "Migrated";
  if (/financ|form\s*3|ca\s*cert|encumbrance|bank/.test(txt)) return "Financial";
  if (/legal|title|litigation|agreement|allotment|declaration/.test(txt)) return "Legal";
  if (/approv|commencement|sanction|noc|registration\s*cert|extension|layout/.test(txt)) return "Approvals";
  if (/tech|form\s*1|architect|engineer/.test(txt)) return "Technical";
  return fallback;
}

function inferProfRoleFromObj(p: AnyRecord): ProfessionalRow["role"] {
  const txt = `${p.professionalType || p.role || p.executiveOfficerDesignation || ""}`.toLowerCase();
  if (p.architectCoARegistrationNo || /architect/.test(txt)) return "Architect";
  if (p.caIcaiMembershipNo || /chartered|\bca\b|icai/.test(txt)) return "Chartered Accountant";
  if (p.realEstateAgentReraRegNo || /agent|broker/.test(txt)) return "Real Estate Agent";
  return "Engineer";
}

/**
 * Normalizes a structured MahaCRITI-format payload (from the human-in-the-loop
 * Playwright capture, an authorized MahaRERA feed, licensed B2B RERA data vendor,
 * or manual official export) into PropLedger's ProjectDossier.
 *
 * Automatically merges structured API JSON with any `__domSnapshot` captured from
 * the rendered MahaRERA project page so fields remain populated even when specific
 * XHR endpoints are encrypted, renamed, or server-rendered.
 */
export function normalizeMahaCritiPayload(
  raw: AnyRecord,
  fallback?: Partial<ProjectDossier>
): ProjectDossier {
  const dom = extractFromDomSnapshot(raw.__domSnapshot as DomSnapshot | undefined);

  const gen = unwrap<AnyRecord>(
    findEndpoint(
      raw,
      ["getProjectGeneralDetailsByProjectId", "getProjectGeneralDetails", "projectGeneralDetails"],
      [/general.*detail/i]
    )
  ) || {};
  const land = unwrap<AnyRecord>(
    findEndpoint(raw, ["getProjectLandHeaderDetails", "getProjectLandDetails"], [/land.*header|land.*detail/i])
  ) || {};
  const addr = unwrap<AnyRecord>(
    findEndpoint(raw, ["getProjectLandAddressDetails", "getProjectAddressDetails"], [/land.*address|project.*address/i])
  ) || {};
  const geo = unwrap<AnyRecord>(
    findEndpoint(
      raw,
      ["getProjectLegalGeoTaggingDetailByProjectId", "getProjectGeoTaggingDetails"],
      [/geo.*tag/i]
    )
  ) || {};
  const plan = unwrap<AnyRecord>(
    findEndpoint(raw, ["getProjectGeneralPlanSummary", "getProjectPlanSummary"], [/plan.*summary|fsi/i])
  ) || {};

  const litEntry = unwrap<AnyRecord>(
    findEndpoint(raw, ["getProjectLitigationDetails", "getLitigationDetails"], [/litigation/i])
  );
  const lit: AnyRecord[] = Array.isArray(litEntry)
    ? litEntry
    : Array.isArray(litEntry?.projectLitigationDtlsResponse)
      ? litEntry.projectLitigationDtlsResponse
      : asArray(litEntry);

  const wings = asArray(
    findEndpoint(raw, ["getBuildingWingUnitSummary", "getBuildingUnitSummary"], [/wing.*unit.*summary|building.*unit/i])
  );
  const floors = asArray(
    findEndpoint(
      raw,
      ["getBuildingFloorSummaryByFloorType", "getBuildingFloorSummary"],
      [/floor.*summary/i]
    )
  );
  const parkingRaw = asArray(
    findEndpoint(
      raw,
      [
        "getBlankBuildingWingsParkingDetails",
        "getBuildingWingParkingSummary",
        "getProjectParkingDetails",
        "getParkingDetails",
      ],
      [/parking/i]
    )
  );

  const actsObj =
    unwrap<AnyRecord>(
      findEndpoint(
        raw,
        ["getBuildingWingsActivityDetails", "getProjectActivityDetails"],
        [/activity.*detail|construction.*progress/i]
      )
    ) || {};
  const actList: AnyRecord[] = Array.isArray(actsObj.projectActivityDetails)
    ? actsObj.projectActivityDetails
    : Array.isArray(actsObj)
      ? actsObj
      : [];

  const costObj =
    unwrap<AnyRecord>(
      findEndpoint(
        raw,
        ["getBuildingWingsCostEstimation", "getProjectCostEstimation"],
        [/cost.*estimat/i]
      )
    ) || {};
  const costWings: AnyRecord[] = Array.isArray(costObj.projectBuildingWingsCostDetails)
    ? costObj.projectBuildingWingsCostDetails
    : Array.isArray(costObj)
      ? costObj
      : [];

  const banks = asArray(
    findEndpoint(raw, ["getProjectPromoterBankDetails", "getPromoterBankDetails"], [/bank.*detail/i])
  );

  const encObj =
    unwrap<AnyRecord>(
      findEndpoint(
        raw,
        ["fetchProjectEncumbranceDeclarationDetails", "getProjectEncumbranceDetails"],
        [/encumbrance/i]
      )
    ) || {};
  const encList: AnyRecord[] = Array.isArray(encObj.projectFinancialEncumberance)
    ? encObj.projectFinancialEncumberance
    : Array.isArray(encObj.projectFinancialEncumbrance)
      ? encObj.projectFinancialEncumbrance
      : Array.isArray(encObj)
        ? encObj
        : [];

  const sros = asArray(findEndpoint(raw, ["getProjectSroDetails", "getSroDetails"], [/sro.*detail/i]));

  const cmpRaw = findEndpoint(
    raw,
    ["getComplaintByProjectId", "complaints", "getComplaintDetailsByProjectId", "getProjectComplaints"],
    [/complaint/i]
  );
  const cmpUnwrapped = unwrap<AnyRecord>(cmpRaw);
  const cmps: AnyRecord[] = Array.isArray(cmpUnwrapped)
    ? cmpUnwrapped
    : Array.isArray(cmpUnwrapped?.complaintDetails)
      ? cmpUnwrapped.complaintDetails
      : [];

  const reraId = pickStr(
    gen.projectRegistartionNo,
    gen.projectRegistrationNo,
    dom.reraId,
    fallback?.reraId,
    "UNKNOWN"
  ).toUpperCase();

  const apiBuildings = wings.map((w) => ({
    buildingName: String(w.buildingNameNumber || w.buildingName || "Building"),
    wingName: String(w.buildingWingsNameNumber || w.wingName || "NA"),
    floorsProposed: Number(w.noOfBuildingWingFloorProposed || 0),
    floorsSanctioned: Number(w.noOfBuildingWingFloorSanctioned || 0),
    floorsHabitable: Number(w.noOfBuildingWingFloorHabitable || 0),
    residentialUnits: Number(w.residentialUnitCount || 0),
    nonResidentialUnits: Number(w.nonResidentialUnitCount || 0),
    totalUnits: Number(w.totalUnitCount || 0),
  }));
  const buildings = apiBuildings.length > 0 ? apiBuildings : dom.buildings;

  const apiFloorSummary = floors.map((f) => ({
    buildingName: String(f.buildingNameNumber || f.buildingName || "Building"),
    wingName: String(f.buildingWingsNameNumber || f.wingName || "NA"),
    floorType: String(f.floorTypeName || "Habitable Floor"),
    total: Number(f.noOfTotalUnits || 0),
    sold: Number(f.noOfUnitsSold || 0),
    unsold: Number(f.noOfUnitsUnSold || 0),
    booked: Number(f.noOfUnitsBooked || 0),
    mortgaged: Number(f.noOfUnitsMortgage || 0),
  }));
  const floorSummary = apiFloorSummary.length > 0 ? apiFloorSummary : dom.floorSummary;

  const apiParking: ParkingRow[] = [];
  for (const p of parkingRaw) {
    if (Array.isArray(p.buildingWingsDetails)) {
      const bName = String(p.buildingNameNumber || p.buildingName || "Project");
      for (const wing of p.buildingWingsDetails as AnyRecord[]) {
        const wName = String(wing.buildingWingsNameNumber || "NA");
        const details = Array.isArray(wing.projectBuildingWingsParkingDetails)
          ? (wing.projectBuildingWingsParkingDetails as AnyRecord[])
          : [];
        for (const item of details) {
          const two = Number(item.totalNoofParking2Wheelers || 0);
          const four = Number(item.totalNoofParking4Wheelers || 0);
          const vis = Number(item.totalNoofParkingVisitors || 0);
          const total = Number(item.totalNoofParking || two + four + vis);
          if (total === 0 && two === 0 && four === 0 && vis === 0) continue;
          apiParking.push({
            buildingName: bName,
            wingName: wName,
            parkingType: String(item.projectActivityParticularTypeName || "Declared Parking"),
            twoWheelerTotal: two,
            fourWheelerTotal: four,
            visitorParking: vis,
            totalParking: total,
          });
        }
      }
      continue;
    }

    const two = Number(p.twoWheelerTotal || p.noOfTwoWheelerParking || p.totalNoofParking2Wheelers || 0);
    const four = Number(
      p.fourWheelerTotal || p.noOfFourWheelerParking || p.totalNoofParking4Wheelers || p.coveredParkingCount || 0
    );
    const vis = Number(p.visitorParking || p.noOfVisitorParking || p.totalNoofParkingVisitors || 0);
    apiParking.push({
      buildingName: String(p.buildingNameNumber || p.buildingName || "Project"),
      wingName: String(p.buildingWingsNameNumber || p.wingName || "NA"),
      parkingType: String(
        p.projectActivityParticularTypeName || p.parkingTypeName || p.parkingType || "Declared Parking"
      ),
      twoWheelerTotal: two,
      fourWheelerTotal: four,
      visitorParking: vis,
      totalParking: Number(p.totalParking || p.totalParkingCount || p.totalNoofParking || two + four + vis),
    });
  }
  const parking = apiParking.length > 0 ? apiParking : dom.parking;

  const apiSales = floors.map((f) => ({
    buildingName: String(f.buildingNameNumber || f.buildingName || "Building"),
    total: Number(f.noOfTotalUnits || 0),
    sold: Number(f.noOfUnitsSold || 0),
    unsold: Number(f.noOfUnitsUnSold || 0),
    booked: Number(f.noOfUnitsBooked || 0),
    mortgaged: Number(f.noOfUnitsMortgage || 0),
    ownerForSale: Number(f.noOfUnitsOwnerInvestorShareForSale || 0),
    ownerNotForSale: Number(f.noOfUnitsOwnerInvestorShareNotForSale || 0),
    rehab: Number(f.noOfUnitsRehab || 0),
  }));
  const sales = apiSales.length > 0 ? apiSales : dom.sales;

  const totalUnits = pickNum(
    gen.totalNumberOfUnits,
    buildings.reduce((s, w) => s + Number(w.totalUnits || 0), 0),
    sales.reduce((s, r) => s + Number(r.total || 0), 0),
    dom.totalUnits
  );
  const soldUnits = pickNum(
    gen.totalNumberOfSoldUnits,
    sales.reduce((s, f) => s + Number(f.sold || 0), 0),
    dom.soldUnits
  );

  const apiLat = Number(geo.latitude);
  const apiLng = Number(geo.longitude);
  const apiGeoValid =
    Number.isFinite(apiLat) && Number.isFinite(apiLng) && apiLat > 15 && apiLat < 23 && apiLng > 72 && apiLng < 81;
  const geoResolved = apiGeoValid
    ? { latitude: apiLat, longitude: apiLng, isValid: true }
    : dom.geo.isValid
      ? { latitude: dom.geo.latitude ?? null, longitude: dom.geo.longitude ?? null, isValid: true }
      : { latitude: null, longitude: null, isValid: false };

  const apiProgress = actList.map((b) => {
    const rawActs = Array.isArray(b.activities) ? (b.activities as AnyRecord[]) : [];
    const activities = rawActs
      // MahaRERA encodes "isProposed" inconsistently across projects (0/1 with isProposedText
      // Yes/No, or vice-versa), so prefer the human-readable flag when it is present.
      .filter((a) => {
        const proposedText = String(a.isProposedText ?? "").trim().toLowerCase();
        if (proposedText) return proposedText !== "no";
        return Number(a.isProposed) !== 0;
      })
      .map((a, idx) => ({
        activityName: String(
          a.projectActivityParticularTypeName ||
            a.activityParticularOtherName ||
            a.activityParticularName ||
            a.activityName ||
            `Milestone ${idx + 1}`
        ),
        section: "building" as const,
        percentComplete: Number(
          a.completionPercentage ?? a.percentageOfWork ?? a.percentComplete ?? 0
        ),
        lastUpdated:
          normalizeDateString(a.completionDate || a.updatedDate) ||
          new Date().toISOString().slice(0, 10),
      }));
    const avg =
      activities.length > 0
        ? Math.round(activities.reduce((s, a) => s + a.percentComplete, 0) / activities.length)
        : 0;
    return {
      buildingName: String(b.buildingNameNumber || b.buildingName || "Building"),
      wingName: String(b.buildingWingsNameNumber || b.wingName || "NA"),
      overallMilestonePct: avg,
      architectName: String(actsObj.architectName || "Not reported"),
      architectCoaNo: String(actsObj.architectCoARegistrationNo || "—"),
      activities,
    };
  });
  const constructionProgress =
    apiProgress.length > 0 ? apiProgress : dom.constructionProgress;

  const apiBuildingCosts = costWings.map((c) => ({
    buildingName: String(c.buildingNameNumber || c.buildingName || "Building"),
    estimatedCostInr: Number(c.totalEstimatedCostAsOnRegDate || 0),
    costIncurredInr: Number(c.costIncurredAsOnCertificateDate || 0),
    workDonePct: Number(c.workDonePercentageAsPerCostEstimated || 0),
    balanceCostInr: Number(c.balanceCostToBeIncurred || 0),
  }));
  const buildingCosts =
    apiBuildingCosts.length > 0 ? apiBuildingCosts : dom.financials.buildingCosts;

  const bank0 = banks[0] || {};
  const assocPromoter = unwrap<AnyRecord>(
    findEndpoint(raw, ["getProjectAndAssociatedPromoterDetails"], [/associated.*promoter/i])
  );
  const promoterGen = unwrap<AnyRecord>(
    findEndpoint(raw, ["fetchPromoterGeneralDetails", "getPromoterGeneralDetails"], [/promoter.*general/i])
  );
  const promoterAddrObj = unwrap<AnyRecord>(
    findEndpoint(raw, ["getPromoterAddressDetails"], [/promoter.*address/i])
  );
  const formattedPromoterAddr = promoterAddrObj
    ? [
        promoterAddrObj.unitNumber,
        promoterAddrObj.buildingName,
        promoterAddrObj.streetName,
        promoterAddrObj.locality,
        promoterAddrObj.talukaName,
        promoterAddrObj.districtName,
        promoterAddrObj.stateName,
        promoterAddrObj.pinCode,
      ]
        .filter((v) => v && String(v).trim() && String(v).trim() !== "-")
        .join(", ")
    : "";

  const promoterRaw =
    pickStr(
      assocPromoter?.promoterDetails?.promoterName,
      promoterGen?.promoterName,
      promoterGen?.organizationName,
      gen.promoterName,
      dom.promoterRawName,
      fallback?.promoterRawName
    ) || "Registered Promoter";

  const collectDocs = (
    key: string,
    category: StatutoryDocumentRow["category"]
  ): StatutoryDocumentRow[] => {
    const arr = asArray(raw[key]);
    return arr.map((d, i) => ({
      id: `${key}-${i}`,
      category: inferDocCategoryFromObj(d, category),
      documentName: String(d.documentName || d.documentFileName || "Statutory Document"),
      description: String(d.documentDescription || d.documentDetails || category),
      fileName: String(d.documentFileName || "document.pdf"),
      uploadDate: normalizeDateString(d.uploadDate || d.createdDate),
      certificateDate: normalizeDateString(d.certificateDate) || undefined,
      udinNumber: d.udinNumber ? String(d.udinNumber) : undefined,
      dmsRefNo: String(d.documentDmsRefNo || d.userDocumentDMSRefNo || ""),
    }));
  };

  const apiDocs: StatutoryDocumentRow[] = [
    ...collectDocs("getUploadedDocuments_Project_Technical", "Technical"),
    ...collectDocs("getUploadedDocuments_Project_Legal", "Legal"),
    ...collectDocs("getUploadedDocuments_Project_Approvals", "Approvals"),
    ...collectDocs("getUploadedDocuments_Project_Financial", "Financial"),
    ...collectDocs("getMigratedDocuments", "Migrated"),
  ];
  // Also include uncategorized getUploadedDocuments if specialized buckets weren't filled
  if (apiDocs.length === 0 && raw.getUploadedDocuments) {
    apiDocs.push(...collectDocs("getUploadedDocuments", "Technical"));
  }
  const documents = apiDocs.length > 0 ? apiDocs : dom.documents;

  const collectProf = (key: string, role: ProfessionalRow["role"]): ProfessionalRow[] => {
    const arr = asArray(raw[key]);
    return arr.map((p) => ({
      role,
      name:
        [p.executiveOfficerFirstName || p.firstName, p.executiveOfficerLastName || p.lastName]
          .filter(Boolean)
          .join(" ") ||
        String(p.name || p.professionalName || "Not reported"),
      entityName: String(p.entityCompanyName || p.organizationName || p.firstName || "Not reported"),
      registrationNo: String(
        p.architectCoARegistrationNo ||
          p.engineerLicenseNo ||
          p.caIcaiMembershipNo ||
          p.realEstateAgentReraRegNo ||
          "—"
      ),
      designation: p.executiveOfficerDesignation ? String(p.executiveOfficerDesignation) : undefined,
    }));
  };

  const apiProfessionals: ProfessionalRow[] = [
    ...collectProf("getProjectProfessionalByType_Architect", "Architect"),
    ...collectProf("getProjectProfessionalByType_Engineer", "Engineer"),
    ...collectProf("getProjectProfessionalByType_CA", "Chartered Accountant"),
    ...collectProf("getAgentByProjectId", "Real Estate Agent"),
  ];
  if (apiProfessionals.length === 0 && raw.getProjectProfessionalByType) {
    const genericProfs = asArray(raw.getProjectProfessionalByType);
    for (const p of genericProfs) {
      apiProfessionals.push({
        role: inferProfRoleFromObj(p),
        name:
          [p.executiveOfficerFirstName || p.firstName, p.executiveOfficerLastName || p.lastName]
            .filter(Boolean)
            .join(" ") || "Not reported",
        entityName: String(p.entityCompanyName || p.firstName || "Not reported"),
        registrationNo: String(
          p.architectCoARegistrationNo ||
            p.engineerLicenseNo ||
            p.caIcaiMembershipNo ||
            p.realEstateAgentReraRegNo ||
            "—"
        ),
        designation: p.executiveOfficerDesignation ? String(p.executiveOfficerDesignation) : undefined,
      });
    }
  }
  const professionals = apiProfessionals.length > 0 ? apiProfessionals : dom.professionals;

  const apiLitigations = lit.map((l: AnyRecord, i: number) => ({
    id: `lit-${i}`,
    courtName: String(l.courtName || "Court"),
    divisionBench: String(l.divisionBenchId || "—"),
    city: String(l.cityId || "—"),
    caseNumber: String(l.caseNumber || "—"),
    year: Number(l.litigationYear || 0),
    caseType: String(l.caseTypeIfOther || "Legal Proceeding"),
    injunctionPassed: Boolean(l.preventiveInjunctionInterimOrderIsPassed),
  }));
  const litigations = apiLitigations.length > 0 ? apiLitigations : dom.litigations;

  const apiSros = sros.map((s) => ({
    sroBody: String(s.sroMembershipTypeName || "SRO"),
    membershipNo: String(s.promoterProjectmemberNo || "—"),
    lifetime: Boolean(s.isLifeTimeMembership),
    certificateFile: String(s.sroCertificateDmsFileName || ""),
  }));
  const sroMemberships = apiSros.length > 0 ? apiSros : dom.sroMemberships;

  const apiComplaints = cmps.map((c, i) => ({
    id: `cmp-${i}`,
    complaintNo: String(c.complaintRegistrationNo || `C-${i + 1}`),
    complaintType: (String(c.complaintTypeName || "Regular") as "Regular"),
    complainantRole: "Buyer" as const,
    complainantLabel: "Allottee (Redacted)",
    respondentLabel: String(c.profileNameRespondent || c.respondentName || promoterRaw),
    filingDate: normalizeDateString(c.complaintRegistrationDate || c.complaintFilingDate),
    status: String(c.complaintStatus || "Recorded"),
    isEscalated: /non-compliance|warrant|execution/i.test(String(c.complaintStatus || "")),
    orderFileName: c.orderFileName ? String(c.orderFileName) : undefined,
  }));
  const complaints = apiComplaints.length > 0 ? apiComplaints : dom.complaints;

  const apiEncumbrances = encList.map((e) => ({
    lenderName: String(e.nameOfTheLender || "Declared Lender"),
    trusteeName: String(e.nameOfTheTrustee || "—"),
    assetDetails: String(e.assetDetailsId || "—"),
    cersaiDeclared: Boolean(encObj.isCersariDeclared ?? encObj.isCersaiDeclared),
    uploadDate: normalizeDateString(encObj.uploadDate),
  }));
  const encumbrances =
    apiEncumbrances.length > 0 ? apiEncumbrances : dom.financials.encumbrances;

  const rawStatusText = pickStr(
    gen.projectCurrentStatus,
    gen.projectStatus,
    dom.mahareraCurrentStatus
  );
  const resolvedStatus = rawStatusText
    ? mapProjectStatus(rawStatusText)
    : dom.status || fallback?.status || "Active";

  const regDate =
    normalizeDateString(gen.reraRegistrationDate) ||
    dom.registrationDate ||
    fallback?.registrationDate ||
    "";
  const origCompDate =
    normalizeDateString(gen.originalProjectProposeCompletionDate) ||
    dom.originalCompletionDate ||
    fallback?.originalCompletionDate ||
    "";
  const revCompDate =
    normalizeDateString(gen.projectProposeComplitionDate || gen.projectProposeCompletionDate) ||
    dom.revisedCompletionDate ||
    origCompDate ||
    fallback?.revisedCompletionDate ||
    "";

  const apiDevRow: AnyRecord =
    Array.isArray(costObj.projectDevelopmentCostDetails) && costObj.projectDevelopmentCostDetails[0]
      ? costObj.projectDevelopmentCostDetails[0]
      : {};
  const devCost = dom.financials.developmentCost || {
    estimatedCostInr: Number(
      apiDevRow.totalEstimatedCostAsOnRegDate || costObj.totalEstimatedDevelopmentCost || 0
    ),
    costIncurredInr: Number(
      apiDevRow.costIncurredAsOnCertificateDate || costObj.developmentCostIncurred || 0
    ),
    workDonePct: Number(
      apiDevRow.workDonePercentageAsPerCostEstimated || costObj.developmentWorkDonePercentage || 0
    ),
    balanceCostInr: Number(
      apiDevRow.balanceCostToBeIncurred || costObj.balanceDevelopmentCost || 0
    ),
  };

  // ── Filing Activity & Statutory Timeline ─────────────────────────────────
  const generatedEvents: ChangelogEvent[] = [];

  // 1. Initial registration filing
  if (regDate) {
    generatedEvents.push({
      id: `filing-reg-${reraId}-${regDate}`,
      date: regDate,
      detectedAt: `${regDate}T00:00:00.000Z`,
      category: "STATUS",
      severity: "info",
      summary: `Initial MahaRERA registration granted (${reraId})`,
      newValue: origCompDate ? `Original target: ${origCompDate}` : rawStatusText || "Registered",
      details: [
        { label: "Registration No", value: reraId },
        ...(origCompDate ? [{ label: "Original Completion", value: origCompDate }] : []),
        ...(pickStr(gen.acknowledgementNumber)
          ? [{ label: "Acknowledgement No", value: String(gen.acknowledgementNumber) }]
          : []),
      ],
    });
  }

  // 2. Previous project extension filings (getProjectPreviousExtensionDetails)
  const extensions = asArray(
    findEndpoint(raw, ["getProjectPreviousExtensionDetails"], [/extension.*detail/i])
  )
    .map((ext) => ({
      id: ext.projectExtensionId ?? ext.projectExtensionApplicationNo,
      appNo: pickStr(ext.projectExtensionApplicationNo, "Extension"),
      revisedDate: normalizeDateString(ext.projectProposeRevisedCompletionDate),
      origDate: normalizeDateString(
        ext.originalProjectProposeCompletionDate || ext.projectOriginalCompletionDate
      ),
      reason: pickStr(ext.projectDelayReason),
      certFile: pickStr(ext.extensionCertificateFileName),
    }))
    .filter((ext) => ext.revisedDate)
    .sort((a, b) => (a.revisedDate < b.revisedDate ? -1 : 1));

  let prevTarget = origCompDate;
  for (let i = 0; i < extensions.length; i += 1) {
    const ext = extensions[i];
    const reasonClean = ext.reason && !/^n\/?a$/i.test(ext.reason) ? ext.reason : "";
    const isLatest = i === extensions.length - 1;
    generatedEvents.push({
      id: `filing-ext-${reraId}-${ext.id || i}`,
      date: ext.revisedDate,
      detectedAt: `${ext.revisedDate}T00:00:00.000Z`,
      category: "TIMELINE",
      severity: isLatest && extensions.length >= 2 ? "critical" : "warning",
      summary: `Extension ${ext.appNo}: completion revised to ${ext.revisedDate}`,
      previousValue: prevTarget || ext.origDate || undefined,
      newValue: ext.revisedDate,
      details: [
        { label: "Extension App No", value: ext.appNo },
        ...(reasonClean ? [{ label: "Declared Delay Reason", value: reasonClean.slice(0, 260) }] : []),
        ...(ext.certFile ? [{ label: "Certificate File", value: ext.certFile }] : []),
      ],
    });
    prevTarget = ext.revisedDate;
  }

  // 3. Commencement Certificate (CC) filings
  const ccList = asArray(
    findEndpoint(raw, ["getProjectLandCCDetailsResponse"], [/land.*cc.*detail/i])
  );
  ccList.forEach((cc, idx) => {
    const ccDate = normalizeDateString(cc.ccIssuedDate || cc.uploadDate);
    if (!ccDate) return;
    const fileName = pickStr(cc.ccDocumentFileName, "Commencement Certificate");
    generatedEvents.push({
      id: `filing-cc-${reraId}-${cc.projectLandCCDetailsId || idx}`,
      date: ccDate,
      detectedAt: `${ccDate}T00:00:00.000Z`,
      category: "CONSTRUCTION",
      severity: "info",
      summary: `Commencement Certificate filed (${fileName})`,
      newValue: fileName,
      details: [
        { label: "Document", value: fileName },
        ...(pickStr(cc.ccIssuedEntityName)
          ? [{ label: "Issued By", value: String(cc.ccIssuedEntityName) }]
          : []),
      ],
    });
  });

  // 4. Complaints filed on MahaRERA
  complaints.forEach((cmp, idx) => {
    if (!cmp.filingDate) return;
    generatedEvents.push({
      id: `filing-cmp-${reraId}-${cmp.complaintNo || idx}`,
      date: cmp.filingDate,
      detectedAt: `${cmp.filingDate}T00:00:00.000Z`,
      category: "LEGAL",
      severity: cmp.isEscalated ? "critical" : "warning",
      summary: `Complaint ${cmp.complaintNo} filed (${cmp.status})`,
      newValue: cmp.status,
      details: [
        { label: "Complaint No", value: cmp.complaintNo },
        { label: "Type", value: cmp.complaintType },
        { label: "Status", value: cmp.status },
      ],
    });
  });

  // 5. Declared court litigations
  litigations.forEach((l, idx) => {
    const yearStr = l.year >= 1990 && l.year <= 2100 ? `${l.year}-01-01` : regDate || "";
    if (!yearStr) return;
    generatedEvents.push({
      id: `filing-lit-${reraId}-${l.caseNumber || idx}`,
      date: yearStr,
      detectedAt: `${yearStr}T00:00:00.000Z`,
      category: "LEGAL",
      severity: l.injunctionPassed ? "critical" : "warning",
      summary: `Declared litigation: ${l.caseType} (${l.caseNumber})`,
      newValue: l.injunctionPassed ? "Interim injunction passed" : l.courtName,
      details: [
        { label: "Court", value: l.courtName },
        { label: "Case Number", value: l.caseNumber },
        ...(l.year ? [{ label: "Year", value: String(l.year) }] : []),
      ],
    });
  });

  // 6. Financial encumbrance / CERSAI filing
  const encDate = normalizeDateString(encObj.uploadDate);
  if (encDate) {
    generatedEvents.push({
      id: `filing-enc-${reraId}-${encDate}`,
      date: encDate,
      detectedAt: `${encDate}T00:00:00.000Z`,
      category: "STATUS",
      severity: encumbrances.length > 0 ? "warning" : "info",
      summary:
        encumbrances.length > 0
          ? `Financial encumbrance / CERSAI declaration filed (${encumbrances.length} lender(s))`
          : "CERSAI / financial encumbrance declaration uploaded",
      newValue: encObj.isCersariDeclared || encObj.isCersaiDeclared ? "CERSAI Declared" : "Filed",
    });
  }

  // 7. Statutory document upload batches (grouped by uploadDate, deduped by file/dmsRef)
  const docsByDate = new Map<string, StatutoryDocumentRow[]>();
  const seenDocUpload = new Set<string>();
  for (const doc of documents) {
    if (!doc.uploadDate) continue;
    const dedupeKey = `${doc.uploadDate}|${(doc.dmsRefNo || doc.fileName || doc.documentName).toLowerCase()}`;
    if (seenDocUpload.has(dedupeKey)) continue;
    seenDocUpload.add(dedupeKey);
    const list = docsByDate.get(doc.uploadDate) ?? [];
    list.push(doc);
    docsByDate.set(doc.uploadDate, list);
  }
  for (const [uploadDate, batch] of docsByDate.entries()) {
    const categories = [...new Set(batch.map((d) => d.category))];
    generatedEvents.push({
      id: `filing-docs-${reraId}-${uploadDate}`,
      date: uploadDate,
      detectedAt: `${uploadDate}T00:00:00.000Z`,
      category: "DOCUMENTS",
      severity: "info",
      summary:
        batch.length === 1
          ? `Statutory filing uploaded: ${batch[0].documentName}`
          : `${batch.length} statutory documents uploaded (${categories.join(", ")})`,
      newValue: `${batch.length} file${batch.length === 1 ? "" : "s"}`,
      details: batch.slice(0, 8).map((d) => ({
        label: d.category,
        value: d.documentName !== d.fileName ? `${d.documentName} (${d.fileName})` : d.fileName,
      })),
    });
  }

  // Combine fallback changelog with generated statutory filing timeline, newest first
  const seenEventIds = new Set<string>();
  const combinedChangelog = [...(fallback?.changelog || []), ...generatedEvents]
    .filter((ev) => {
      if (seenEventIds.has(ev.id)) return false;
      seenEventIds.add(ev.id);
      return true;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    reraId,
    mahareraViewId: Number(gen.projectId || fallback?.mahareraViewId || 0),
    name: pickStr(gen.projectName, dom.name, fallback?.name, reraId),
    status: resolvedStatus,
    mahareraCurrentStatus: rawStatusText || "Certificate Signed",
    projectType: pickStr(gen.projectTypeName, dom.projectType, fallback?.projectType, "Registered Project"),
    acknowledgementNo: pickStr(gen.acknowledgementNumber, dom.acknowledgementNo, "—"),
    registrationDate: regDate,
    originalCompletionDate: origCompDate,
    revisedCompletionDate: revCompDate,

    trackingTier: fallback?.trackingTier ?? "daily",
    lastSyncedAt: fallback?.lastSyncedAt ?? new Date().toISOString(),
    trackingSince: fallback?.trackingSince ?? new Date().toISOString(),
    subscriberCount: fallback?.subscriberCount || 0,
    sourceLabel:
      fallback?.sourceLabel || "Normalized Official MahaCRITI Structured Payload",
    officialMahaReraUrl:
      fallback?.officialMahaReraUrl ||
      (gen.projectId
        ? `https://maharerait.maharashtra.gov.in/public/project/view/${gen.projectId}`
        : "https://www.maharera.maharashtra.gov.in/projects-search-result"),
    isSampleData: false,

    builderBrand: promoterRaw,
    builderSlug: promoterRaw.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    promoterRawName: promoterRaw,
    promoterOrgType: pickStr(
      promoterGen?.organizationType,
      dom.promoterOrgType,
      "Registered Promoter"
    ),
    promoterAddress: pickStr(
      formattedPromoterAddr,
      promoterGen?.promoterAddress,
      dom.promoterAddress,
      fallback?.promoterAddress,
      "Maharashtra"
    ),

    land: {
      ulbType: pickStr(land.ulbOtherTypeName, land.ulbTypeName, dom.land.ulbType, "Not reported"),
      landAreaSqm: pickNum(land.landAreaSqmts, dom.land.landAreaSqm),
      proposedLandAreaSqm: pickNum(land.proposedLandAreaSqmts, dom.land.proposedLandAreaSqm),
      plotNumber: pickStr(land.finalPlotBearingNumber, land.plotNumber, dom.land.plotNumber, "—"),
      aggregateAreaSqm: pickNum(land.aggregateAreaSqmts, land.aggregateArea, dom.land.aggregateAreaSqm),
      totalPermissibleFsiSqm: pickNum(
        plan.totalPermissiblePlotFsi,
        land.totalPermissiblePlotFsi,
        dom.land.totalPermissibleFsiSqm
      ),
      proposedBuiltUpAreaSqm: pickNum(
        plan.totalSummarizedFsi,
        land.projectProposedNotSanctionedBuildUpArea,
        dom.land.proposedBuiltUpAreaSqm
      ),
    },
    address: {
      addressLine: pickStr(addr.addressLine, dom.address.addressLine, fallback?.address?.addressLine, "—"),
      street: pickStr(addr.street, dom.address.street, "—"),
      locality: pickStr(addr.locality, dom.address.locality, fallback?.address?.locality, "—"),
      village: pickStr(addr.villageName, dom.address.village, fallback?.address?.village, "—"),
      taluka: pickStr(addr.talukaName, dom.address.taluka, fallback?.address?.taluka, "—"),
      district: pickStr(addr.districtName, dom.address.district, fallback?.address?.district, "Maharashtra"),
      state: pickStr(addr.stateName, dom.address.state, "MAHARASHTRA"),
      pincode: pickStr(addr.pinCode, addr.pincode, dom.address.pincode, fallback?.address?.pincode, "—"),
    },
    boundaries: {
      east: pickStr(addr.boundariesEast, land.boundariesEast, dom.boundaries.east, "—"),
      west: pickStr(addr.boundariesWest, land.boundariesWest, dom.boundaries.west, "—"),
      north: pickStr(addr.boundariesNorth, land.boundariesNorth, dom.boundaries.north, "—"),
      south: pickStr(addr.boundariesSouth, land.boundariesSouth, dom.boundaries.south, "—"),
    },
    geo: geoResolved,

    totalBuildings: buildings.length,
    totalUnits,
    soldUnits,

    constructionProgress,
    changelog: combinedChangelog,
    buildings,
    floorSummary,
    parking,
    sales,
    financials: {
      engineerName: pickStr(costObj.engineerName, dom.financials.engineerName, "Not reported"),
      engineerLicenseNo: pickStr(costObj.engineerLicenseNo, dom.financials.engineerLicenseNo, "—"),
      buildingCosts,
      developmentCost: devCost,
      designatedBank: {
        bankName: pickStr(bank0.bankFullName, dom.financials.designatedBank?.bankName, "Not reported"),
        branchName: pickStr(bank0.branchFullName, dom.financials.designatedBank?.branchName, "—"),
        bankAddress: pickStr(bank0.bankAddress, dom.financials.designatedBank?.bankAddress, "—"),
        accountStatusNote: "Account number masked per privacy & security policy",
      },
      encumbrances,
    },
    litigations,
    documents,
    professionals,
    sroMemberships,
    complaints,
  };
}
