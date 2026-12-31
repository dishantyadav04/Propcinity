import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import type { CallOptions, CallResult } from "api-anything";
import {
  type CaptureEnvelope,
  captureToDossier,
  normalizeReraId,
} from "@/lib/rera/capture-format";
import type { ProjectDossier } from "@/lib/rera/types";
import { logger } from '@/lib/logger'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

/**
 * MahaRERA public project-view API client.
 *
 * The public project view page (https://maharerait.maharashtra.gov.in/public/project/view/<id>)
 * gates its UI behind a client-side canvas CAPTCHA. The data behind it comes from MahaRERA's own
 * public backend endpoints, which the page itself calls after signing in with the public view
 * account embedded in its frontend bundle. We call those same endpoints directly (no browser, no
 * CAPTCHA solving) through `api-anything`, which owns the generated site spec, pacing, request
 * templating and response handling.
 */

const MAHARERA_ORIGIN = "https://maharerait.maharashtra.gov.in";
const LOGIN_URL = `${MAHARERA_ORIGIN}/api/maha-rera-login-service/login/authenticatePublic`;

const BASES = {
  public: `${MAHARERA_ORIGIN}/api/maha-rera-public-view-project-registration-service/public/projectregistartion`,
  complaint: `${MAHARERA_ORIGIN}/api/maha-rera-complaint-management-service/complaint`,
  appeal: `${MAHARERA_ORIGIN}/api/maha-rera-appeal-service/reatappeal`,
  promoter: `${MAHARERA_ORIGIN}/api/maha-rera-promoter-management-service/promoter`,
  profile: `${MAHARERA_ORIGIN}/api/maha-rera-user-profile-service/userprofile`,
} as const;

type ApiBase = keyof typeof BASES;

const SITE_NAME = "maharera";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// The public-view account shipped in MahaRERA's own project microfrontend.
const PUBLIC_VIEW_USER = "@maharera_public_view";
const PUBLIC_VIEW_PASSWORD = "Maharera!@$1";
const PUBLIC_VIEW_AES_KEY = Buffer.from("sdjhfsdkjgkls74385385", "utf8");

// Keep api-anything's state inside the app and stop it from contacting its registry.
// Serverless deployments mount the repo read-only, so fall back to a writable temp dir there.
function resolveApiAnythingHome(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "propcinity-api-anything");
  }
  return path.join(process.cwd(), ".api-anything");
}
process.env.API_ANYTHING_HOME ??= resolveApiAnythingHome();
process.env.API_ANYTHING_LOCAL_ONLY ??= "1";

/* ------------------------------------------------------------------ TLS */

let tlsConfigured = false;

/**
 * MahaRERA's API host (maharerait.maharashtra.gov.in) serves its leaf certificate without the
 * GlobalSign intermediate, so minimal Linux/serverless trust stores fail with
 * UNABLE_TO_VERIFY_LEAF_SIGNATURE. Bundle the public intermediate explicitly and keep full
 * certificate verification enabled.
 */
const MAHARERA_INTERMEDIATE_CA = `-----BEGIN CERTIFICATE-----
MIIFfDCCA2SgAwIBAgIRAIRDWJCDb2c5QYLLnJpdyZ8wDQYJKoZIhvcNAQELBQAwRjELMAkGA1UE
BhMCQkUxGTAXBgNVBAoTEEdsb2JhbFNpZ24gbnYtc2ExHDAaBgNVBAMTE0dsb2JhbFNpZ24gUm9v
dCBSNDYwHhcNMjUwOTE3MDI1NTU2WhcNMjkwNjIzMDAwMDAwWjBUMQswCQYDVQQGEwJCRTEZMBcG
A1UEChMQR2xvYmFsU2lnbiBudi1zYTEqMCgGA1UEAxMhR2xvYmFsU2lnbiBHQ0MgUjQ2IE9WIFRM
UyBDQSAyMDI1MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1JyrGiv+210Lw4LTp9qx
x9WCo6w8HnxcTKr5XwR6WwtKidGXriLqGXtBINGTi4HUZ1Vl3FUIvscLwNcq2DRLwjWscYFNClVn
uSw4CtwAcfa7Iltz+0FmFeh/KOWv5BfgCxAo9FaeXRG725b2eedo/7fb0zBc6M/XcfQREVteZ6Go
vnLE96+T8RzRImvX38Y8vZoulp/XWv3p09C1pgp/53+1itDl7xbrM4sglGNkeJ5LBN2dOR1sqWCM
Z/V4a4cPQwopBtZis1vVh7/k4S6Ysgk0CTi5vei0RSEIhxoFk48BHSXzTA4FJxqjfauYCZ4M5tmZ
/R5VgXOZ4Ck/PifnXQIDAQABo4IBVTCCAVEwDgYDVR0PAQH/BAQDAgGGMBMGA1UdJQQMMAoGCCsG
AQUFBwMBMBIGA1UdEwEB/wQIMAYBAf8CAQAwHQYDVR0OBBYEFGl0Pq/DWwGVSe4UQVqT+rEwmNqi
MB8GA1UdIwQYMBaAFANcq3OBh6jMsKbVlOI2lkn/BZksMHsGCCsGAQUFBwEBBG8wbTAuBggrBgEF
BQcwAYYiaHR0cDovL29jc3AuZ2xvYmFsc2lnbi5jb20vcm9vdHI0NjA7BggrBgEFBQcwAoYvaHR0
cDovL3NlY3VyZS5nbG9iYWxzaWduLmNvbS9jYWNlcnQvcm9vdHI0Ni5jcnQwNgYDVR0fBC8wLTAr
oCmgJ4YlaHR0cDovL2NybC5nbG9iYWxzaWduLmNvbS9yb290cjQ2LmNybDAhBgNVHSAEGjAYMAgG
BmeBDAECAjAMBgorBgEEAaAyCgECMA0GCSqGSIb3DQEBCwUAA4ICAQBEUTiKxe5jEintARUvLBm9
qWZtGiOSV9E+3bntbFFBDBAroqwB6Cj53Zp/W08HwgxaPXdkVaRNYHB/eAatEtSm1ldtoorfPc+m
VlzbwCwfbpIs2uqW5rF78ne37qy2o+iVnJptq9AzPnlC03+zhhB9JwmjUXVtPuqQZ96tFl0fAT77
xGSLzCO8yfEDrxCqdWz2wneShSbCCsC15JB07OgOStE+MsVBkwe5+PNzAlAr8NZ6f8mzeY/FzaBz
lhYw5+c1yyzXJqp+gjRXWrLpD3HohGOvIXIvCBnyVrYI/HPe6DR5w7oteui9Rt0xfUUudaTkt0iz
7fc23eGboZ+bpvgTgbd/kYK6JOrxawMyfBYxrR5zDHIJX0Mws99DNgACKBUfFadKAfwFw0+0airY
5WAIXs8yhCb5XGwyzVpcB30BrQbWtqdI0PoE9usNvNbH3YFGfuS8oRmAJEgUUQnwOoGKjMWtHacw
0n8QESdRM274LJvLd9nwawYU4svJpf06FtKPqGH3nXefL741NO9KzDAGPM11YScyJVfYdBDXFM86
HU1fBGTKlkLcG/qMJxOqppY4wydRI3koSH6A78nO2QaJyqjTOQyCNHaSlmGjdiOvhJ8y1PiazHnu
vWBx6z+7JJF2ukqqfjlSARwyfkfnRUIYla7ZYEqcc56eoPAiElhvrg==
-----END CERTIFICATE-----`.trim();

/**
 * Node's bundled CA store does not always include the intermediate behind MahaRERA's certificate
 * (UNABLE_TO_VERIFY_LEAF_SIGNATURE), and serverless systems may have no useful system store.
 * Trust the bundled CAs, system CAs when present, and MahaRERA's intermediate process-wide,
 * instead of disabling certificate verification.
 */
function configureTls(): void {
  if (tlsConfigured) return;
  tlsConfigured = true;
  try {
    const extended = tls as typeof tls & {
      getCACertificates?: (type: "default" | "system" | "bundled") => string[];
      setDefaultCACertificates?: (certificates: string[]) => void;
    };
    if (!extended.getCACertificates || !extended.setDefaultCACertificates) return;
    const bundled = extended.getCACertificates("default") ?? extended.getCACertificates("bundled") ?? [];
    let system: string[] = [];
    try {
      system = extended.getCACertificates("system") ?? [];
    } catch {
      // Serverless runtimes may not expose a system trust store.
    }
    const certificates = new Set<string>([...bundled, ...system]);
    certificates.add(MAHARERA_INTERMEDIATE_CA);
    extended.setDefaultCACertificates([...certificates]);
  } catch {
    // Older Node runtimes: fall back to the default trust store.
  }
}

/* ------------------------------------------------------- login / token */

/** OpenSSL "Salted__" + MD5 EVP_BytesToKey (CryptoJS-compatible AES-256-CBC passphrase encryption). */
function evpBytesToKey(passphrase: Buffer, salt: Buffer, keyLen: number, ivLen: number) {
  const chunks: Buffer[] = [];
  let previous = Buffer.alloc(0);
  let total = 0;
  while (total < keyLen + ivLen) {
    const hash = crypto.createHash("md5");
    hash.update(previous);
    hash.update(passphrase);
    hash.update(salt);
    previous = hash.digest();
    chunks.push(previous);
    total += previous.length;
  }
  const material = Buffer.concat(chunks);
  return {
    key: material.subarray(0, keyLen),
    iv: material.subarray(keyLen, keyLen + ivLen),
  };
}

function encryptCredential(plain: string): string {
  const salt = crypto.randomBytes(8);
  const { key, iv } = evpBytesToKey(PUBLIC_VIEW_AES_KEY, salt, 32, 16);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from("Salted__", "utf8"), salt, encrypted]).toString("base64");
}

interface TokenState {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: TokenState | null = null;
let loginInFlight: Promise<TokenState> | null = null;

function decodeJwtExpiry(token: string): number {
  try {
    const payload = token.split(".")[1];
    if (!payload) return 0;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(Buffer.from(normalized, "base64").toString("utf8")) as AnyRecord;
    return typeof json.exp === "number" ? json.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

async function loginToPublicView(): Promise<TokenState> {
  configureTls();
  const res = await fetch(LOGIN_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/plain, */*",
      origin: MAHARERA_ORIGIN,
      referer: `${MAHARERA_ORIGIN}/`,
      "user-agent": BROWSER_UA,
    },
    body: JSON.stringify({
      userName: encryptCredential(PUBLIC_VIEW_USER),
      password: encryptCredential(PUBLIC_VIEW_PASSWORD),
    }),
    signal: AbortSignal.timeout(20000),
  });

  const json = (await res.json().catch(() => null)) as AnyRecord | null;
  const token = json?.responseObject?.accessToken;
  if (!res.ok || typeof token !== "string" || token.length === 0) {
    const detail = typeof json?.message === "string" ? `: ${json.message}` : "";
    throw new Error(`MahaRERA public-view login failed (HTTP ${res.status}${detail})`);
  }

  const expiresAt = decodeJwtExpiry(token);
  return {
    accessToken: token,
    // If a token carries no readable exp, refresh after four minutes.
    expiresAt: expiresAt || Date.now() + 4 * 60_000,
  };
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) tokenCache = null;
  if (tokenCache && tokenCache.expiresAt - Date.now() > 60_000) {
    return tokenCache.accessToken;
  }
  if (!loginInFlight) {
    loginInFlight = loginToPublicView()
      .then((state) => {
        tokenCache = state;
        return state;
      })
      .finally(() => {
        loginInFlight = null;
      });
  }
  const state = await loginInFlight;
  return state.accessToken;
}

function withMahaHeaders(init: HeadersInit | undefined, token: string): Headers {
  const headers = new Headers(init);
  headers.set("authorization", `Bearer ${token}`);
  if (!headers.has("accept")) headers.set("accept", "application/json, text/plain, */*");
  if (!headers.has("origin")) headers.set("origin", MAHARERA_ORIGIN);
  if (!headers.has("referer")) headers.set("referer", `${MAHARERA_ORIGIN}/`);
  if (!headers.has("user-agent")) headers.set("user-agent", BROWSER_UA);
  return headers;
}

/** fetch used by api-anything: adds the Bearer token and refreshes it once on 401/403. */
const authedFetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  configureTls();
  const token = await getAccessToken();
  let res = await fetch(input, { ...init, headers: withMahaHeaders(init?.headers, token) });
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel().catch(() => undefined);
    const freshToken = await getAccessToken(true);
    res = await fetch(input, { ...init, headers: withMahaHeaders(init?.headers, freshToken) });
  }
  return res;
}) as typeof fetch;

/* --------------------------------------------------------- site spec */

type ParamType = "string" | "number";

interface ParamMarker {
  readonly __mahareraParam: true;
  name: string;
  type: ParamType;
}

function P(name: string, type: ParamType = "string"): ParamMarker {
  return { __mahareraParam: true, name, type };
}

function isParamMarker(value: unknown): value is ParamMarker {
  return !!value && typeof value === "object" && "__mahareraParam" in (value as AnyRecord);
}

function escapeJsonPointer(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

interface SlotDef {
  param: string;
  at: string[];
}

interface ParamDef {
  name: string;
  type: ParamType;
  required: boolean;
}

/**
 * Replaces ParamMarker placeholders in a request body template with slot placeholders and returns
 * the matching slots/params for the api-anything operation.
 */
function materializeBody(
  value: unknown,
  pointer: string,
  slots: SlotDef[],
  params: ParamDef[]
): unknown {
  if (isParamMarker(value)) {
    slots.push({ param: value.name, at: ["body", `json:${pointer}`] });
    if (!params.some((p) => p.name === value.name)) {
      params.push({ name: value.name, type: value.type, required: true });
    }
    return value.type === "number" ? 0 : `{${value.name}}`;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) => materializeBody(item, `${pointer}/${index}`, slots, params));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as AnyRecord)) {
      out[key] = materializeBody(item, `${pointer}/${escapeJsonPointer(key)}`, slots, params);
    }
    return out;
  }
  return value;
}

interface OpDefinition {
  name: string;
  base: ApiBase;
  path: string;
  body: Record<string, unknown>;
  description: string;
}

const PROJECT_ID = P("projectId");
const USER_PROFILE_ID_STR = P("userProfileId", "string");
const USER_PROFILE_ID_NUM = P("userProfileId", "number");

const OP_DEFINITIONS: OpDefinition[] = [
  // Static / account helpers
  {
    name: "getLoggedInUserDetails",
    base: "profile",
    path: "getLoggedInUserDetails",
    body: { userName: PUBLIC_VIEW_USER },
    description: "Details of the public-view account used for this lookup",
  },
  {
    name: "getProjectFormClauseMaster",
    base: "public",
    path: "getProjectFormClauseMaster",
    body: { projectFormClauseMode: "CLAUSE", projectFormClauseType: "ALLOTMENT_LETTER" },
    description: "Standard allotment-letter clauses",
  },

  // Project overview / status
  {
    name: "getStatusForProjectPreview",
    base: "public",
    path: "getStatusForProjectPreview",
    body: { projectId: PROJECT_ID },
    description: "Project preview status and registration certificate reference",
  },
  {
    name: "getProjectAndAssociatedPromoterDetails",
    base: "public",
    path: "getProjectAndAssociatedPromoterDetails",
    body: { projectId: PROJECT_ID },
    description: "Project and associated promoter summary",
  },
  {
    name: "getProjectCurrentStatus",
    base: "public",
    path: "getProjectCurrentStatus",
    body: { projectId: PROJECT_ID },
    description: "Current project registration status",
  },
  {
    name: "getProjectGeneralDetailsByProjectId",
    base: "public",
    path: "getProjectGeneralDetailsByProjectId",
    body: { projectId: PROJECT_ID },
    description: "Project general details (name, RERA number, dates, promoter profile, location)",
  },

  // Land
  {
    name: "getProjectLandHeaderDetails",
    base: "public",
    path: "getProjectLandHeaderDetails",
    body: { projectId: PROJECT_ID },
    description: "Land header details (area, plot number, ULB)",
  },
  {
    name: "getProjectLandAddressDetails",
    base: "public",
    path: "getProjectLandAddressDetails",
    body: { projectId: PROJECT_ID },
    description: "Project land address and boundaries",
  },
  {
    name: "getProjectLandCCDetailsResponse",
    base: "public",
    path: "getProjectLandCCDetailsResponse",
    body: { projectId: PROJECT_ID },
    description: "Commencement certificate filings",
  },
  {
    name: "getProjectLandOwnerDetails",
    base: "public",
    path: "getProjectLandOwnerDetails",
    body: { projectId: PROJECT_ID },
    description: "Declared land owners",
  },
  {
    name: "getProjectNAPlotDetails",
    base: "public",
    path: "getProjectNAPlotDetails",
    body: { projectId: PROJECT_ID },
    description: "NA plot details",
  },
  {
    name: "getProjectGeneralPlanSummary",
    base: "public",
    path: "getProjectGeneralPlanSummary",
    body: { projectId: PROJECT_ID },
    description: "General plan summary (FSI and built-up area)",
  },
  {
    name: "getProjectPreviousExtensionDetails",
    base: "public",
    path: "getProjectPreviousExtensionDetails",
    body: { projectId: PROJECT_ID },
    description: "Previous registration extension filings",
  },
  {
    name: "getProjectLegalGeoTaggingDetailByProjectId",
    base: "public",
    path: "getProjectLegalGeoTaggingDetailByProjectId",
    body: { projectId: PROJECT_ID },
    description: "Geo-tagging coordinates of the project land",
  },

  // Promoter
  {
    name: "fetchPromoterGeneralDetails",
    base: "public",
    path: "fetchPromoterGeneralDetails",
    body: { userProfileId: USER_PROFILE_ID_STR, projectId: PROJECT_ID },
    description: "Promoter general details",
  },
  {
    name: "getPromoterAddressDetails",
    base: "public",
    path: "getPromoterAddressDetails",
    body: { userProfileId: null, projectId: PROJECT_ID },
    description: "Promoter address details",
  },
  {
    name: "getProjectPromoterBankDetails",
    base: "public",
    path: "getProjectPromoterBankDetails",
    body: { projectId: PROJECT_ID, personType: "P" },
    description: "Promoter designated bank account details",
  },
  {
    name: "fetchPromoterPersonnelContactAddressDetails",
    base: "public",
    path: "fetchPromoterPersonnelContactAddressDetails",
    body: { userProfileId: USER_PROFILE_ID_STR, projectId: PROJECT_ID },
    description: "Promoter personnel contact and address details",
  },
  {
    name: "getPromoterSpocDetails",
    base: "public",
    path: "getPromoterSpocDetails",
    body: { userProfileId: USER_PROFILE_ID_NUM, spocType: "AS", isMappedWithProject: true, projectId: PROJECT_ID },
    description: "Authorised signatory (SPOC) details",
  },
  {
    name: "getProjectSpocMapping_PS",
    base: "public",
    path: "getProjectSpocMapping",
    body: { userProfileId: null, spocType: "PS", isMappedWithProject: true, projectId: PROJECT_ID },
    description: "Project SPOC mapping (PS)",
  },
  {
    name: "getProjectSpocMapping_GO",
    base: "public",
    path: "getProjectSpocMapping",
    body: { userProfileId: USER_PROFILE_ID_STR, spocType: "GO", isMappedWithProject: true, projectId: PROJECT_ID },
    description: "Grievance officer (SPOC) mapping",
  },
  {
    name: "getProjectSroDetails",
    base: "public",
    path: "getProjectSroDetails",
    body: { projectId: PROJECT_ID, userProfileId: USER_PROFILE_ID_STR },
    description: "Promoter SRO memberships",
  },
  {
    name: "getPromoterPastExpProject",
    base: "promoter",
    path: "getPromoterPastExpProject",
    body: { userProfileId: USER_PROFILE_ID_STR },
    description: "Promoter past experience projects",
  },
  {
    name: "getPastExperienceProjectByProjectIdAndUserProfileId",
    base: "public",
    path: "getPastExperienceProjectByProjectIdAndUserProfileId",
    body: { userProfileId: USER_PROFILE_ID_STR, roleName: "Promoter", projectId: PROJECT_ID },
    description: "Promoter past experience for this project",
  },
  {
    name: "getUserExperienceLitigationDetailsById",
    base: "profile",
    path: "getUserExperienceLitigationDetailsById",
    body: { userProfileId: USER_PROFILE_ID_STR, promoterProjectStatusMode: "PEPS" },
    description: "Litigation history of the promoter",
  },

  // Professionals / agents
  {
    name: "getProjectProfessionalByType_Architect",
    base: "public",
    path: "getProjectProfessionalByType",
    body: { projectId: PROJECT_ID, professionalTypeName: "Architect" },
    description: "Project architects",
  },
  {
    name: "getProjectProfessionalByType_Engineer",
    base: "public",
    path: "getProjectProfessionalByType",
    body: { projectId: PROJECT_ID, professionalTypeName: "Engineer" },
    description: "Project engineers",
  },
  {
    name: "getProjectProfessionalByType_CA",
    base: "public",
    path: "getProjectProfessionalByType",
    body: { projectId: PROJECT_ID, professionalTypeName: "Chartered Accountant" },
    description: "Project chartered accountants",
  },
  {
    name: "getAgentByProjectId",
    base: "public",
    path: "getAgentByProjectId",
    body: { projectId: PROJECT_ID },
    description: "Registered real estate agents for the project",
  },
  {
    name: "getForm3ProfessionalDetails",
    base: "public",
    path: "getForm3ProfessionalDetails",
    body: { projectId: PROJECT_ID, formMode: "FORM1" },
    description: "Form 3 professional details",
  },
  {
    name: "getProjectTypeByLocationId",
    base: "public",
    path: "getProjectTypeByLocationId",
    body: { projectLocationId: P("projectLocationId", "number") },
    description: "Project types applicable to the project location",
  },

  // Buildings, units, parking, construction progress, costs
  {
    name: "getBuildingWingUnitSummary",
    base: "public",
    path: "getBuildingWingUnitSummary",
    body: { projectId: PROJECT_ID },
    description: "Building/wing unit summary",
  },
  {
    name: "getBuildingFloorSummaryByFloorType",
    base: "public",
    path: "getBuildingFloorSummaryByFloorType",
    body: { projectId: PROJECT_ID },
    description: "Floor-wise unit and sales summary",
  },
  {
    name: "getBlankBuildingWingsParkingDetails",
    base: "public",
    path: "getBlankBuildingWingsParkingDetails",
    body: { projectId: PROJECT_ID },
    description: "Building/wing parking details",
  },
  {
    name: "getBuildingWingsActivityDetails",
    base: "public",
    path: "getBuildingWingsActivityDetails",
    body: { projectId: PROJECT_ID },
    description: "Building/wing construction activity and milestones",
  },
  {
    name: "getBuildingWingsCostEstimation",
    base: "public",
    path: "getBuildingWingsCostEstimation",
    body: { projectId: PROJECT_ID },
    description: "Building/wing cost estimation and development cost",
  },
  {
    name: "fetchProjectEncumbranceDeclarationDetails",
    base: "public",
    path: "fetchProjectEncumbranceDeclarationDetails",
    body: { projectId: PROJECT_ID },
    description: "Financial encumbrance / CERSAI declaration",
  },

  // Documents
  {
    name: "getUploadedDocuments_Technical_1",
    base: "public",
    path: "getUploadedDocuments",
    body: {
      projectId: PROJECT_ID,
      documentSectionName: "Project_Technical",
      documentTypeId: [10, 11, 12, 13, 52],
    },
    description: "Uploaded technical documents (layout, building plan, CC, NA order, annexure)",
  },
  {
    name: "getUploadedDocuments_Technical_2",
    base: "public",
    path: "getUploadedDocuments",
    body: {
      projectId: PROJECT_ID,
      documentSectionNmae: "Project_Technical",
      documentTypeId: [31],
    },
    description: "Uploaded technical documents (other documents)",
  },
  {
    name: "getUploadedDocuments_Technical_3",
    base: "public",
    path: "getUploadedDocuments",
    body: { projectId: PROJECT_ID, documentTypeId: [14, 15, 16] },
    description: "Uploaded technical certificates (DP remarks, Form 1 and Form 2 certificates)",
  },
  {
    name: "getUploadedDocuments_Legal_1",
    base: "public",
    path: "getUploadedDocuments",
    body: { projectId: PROJECT_ID, documentTypeId: [28, 30, 51] },
    description: "Uploaded legal documents (title report, Form B declaration, ownership document)",
  },
  {
    name: "getUploadedDocuments_Legal_2",
    base: "public",
    path: "getUploadedDocuments",
    body: { projectId: PROJECT_ID, documentTypeId: [27, 29] },
    description: "Uploaded legal documents (additional legal types)",
  },
  {
    name: "getUploadedDocuments_Finance_1",
    base: "public",
    path: "getUploadedDocuments",
    body: { projectId: PROJECT_ID, documentSectionNmae: "Project_Finance", documentTypeId: [26] },
    description: "Uploaded financial documents",
  },
  {
    name: "getMigratedDocuments",
    base: "public",
    path: "getMigratedDocuments",
    body: { projectId: PROJECT_ID },
    description: "Legacy migrated documents",
  },
  {
    name: "getProjectMCGMDocuments",
    base: "public",
    path: "getProjectMCGMDocuments",
    body: { docTypeId: 40, projectId: PROJECT_ID },
    description: "MCGM documents",
  },
  {
    name: "getQPRDocsForAdmin",
    base: "public",
    path: "getQPRDocsForAdmin",
    body: { p_User_Id: null, p_Project_Id: P("p_Project_Id"), p_Input_Type: "PLANNING AUTHORITY", p_Action: "" },
    description: "Quarterly progress report documents",
  },

  // Legal / litigation / complaints / appeals
  {
    name: "getProjectLitigationDetails",
    base: "public",
    path: "getProjectLitigationDetails",
    body: { projectId: PROJECT_ID },
    description: "Declared litigation details",
  },
  {
    name: "getProjectPhase",
    base: "public",
    path: "getProjectPhase",
    body: { projectId: PROJECT_ID, projectSectionCaptureTypeCode: "PRJ_LITIGATION" },
    description: "Project litigation phase",
  },
  {
    name: "getLegalInvestorDetails",
    base: "public",
    path: "getLegalInvestorDetails",
    body: { projectId: PROJECT_ID },
    description: "Legal investor details",
  },
  {
    name: "getLegalInvestorProjectSectionStatus_600",
    base: "public",
    path: "getLegalInvestorProjectSectionStatus",
    body: { projectId: PROJECT_ID, projectSectionCaptureTypeId: 600 },
    description: "Legal investor section status (600)",
  },
  {
    name: "getLegalInvestorProjectSectionStatus_601",
    base: "public",
    path: "getLegalInvestorProjectSectionStatus",
    body: { projectId: PROJECT_ID, projectSectionCaptureTypeId: 601 },
    description: "Legal investor section status (601)",
  },
  {
    name: "getProjectProformaLetterDetails_AL",
    base: "public",
    path: "getProjectProformaLetterDetails",
    body: { projectId: PROJECT_ID, filterFlag: "AL" },
    description: "Proforma allotment letter details",
  },
  {
    name: "getProjectProformaLetterDetails_SA",
    base: "public",
    path: "getProjectProformaLetterDetails",
    body: { projectId: PROJECT_ID, filterFlag: "SA" },
    description: "Proforma sale agreement details",
  },
  {
    name: "getProjectProformaLetterDetails_SAP",
    base: "public",
    path: "getProjectProformaLetterDetails",
    body: { projectId: PROJECT_ID, filterFlag: "SAP" },
    description: "Proforma sale agreement / allotment letter details",
  },
  {
    name: "getComplaintByProjectId",
    base: "complaint",
    path: "getComplaintByProjectId",
    body: { projectId: PROJECT_ID },
    description: "Complaints filed against the project",
  },
  {
    name: "getComplaintDetailsByProjectId",
    base: "public",
    path: "getComplaintDetailsByProjectId",
    body: { projectId: PROJECT_ID },
    description: "Detailed complaint records for the project",
  },
  {
    name: "getAppealDetailsPublicView",
    base: "appeal",
    path: "getAppealDetailsPublicView",
    body: { projectId: PROJECT_ID },
    description: "Appeals related to the project",
  },
];

/** Parameter names each generated operation accepts (api-anything rejects any argument not declared). */
const DECLARED_PARAMS = new Map<string, Set<string>>();

function buildSiteSpec(): unknown {
  DECLARED_PARAMS.clear();
  return {
    name: SITE_NAME,
    displayName: "MahaRERA Public View API",
    baseUrl: MAHARERA_ORIGIN,
    description:
      "Public project-dossier endpoints of the MahaRERA project view page (generated by Propcinity).",
    pace: { burst: 60 },
    operations: OP_DEFINITIONS.map((def) => {
      const url = `${BASES[def.base]}/${def.path}`;
      const slots: SlotDef[] = [];
      const params: ParamDef[] = [];
      const body = materializeBody(def.body, "", slots, params);
      DECLARED_PARAMS.set(def.name, new Set(params.map((p) => p.name)));
      return {
        name: def.name,
        description: def.description,
        request: {
          method: "POST",
          url,
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/plain, */*",
          },
          body: JSON.stringify(body),
        },
        slots,
        trigger: { url: `${MAHARERA_ORIGIN}/public/project/view/{projectId}` },
        match: { method: "POST", path: new URL(url).pathname },
        response: { format: "json" as const },
        params,
        readOnly: true,
        minTier: 1 as const,
      };
    }),
  };
}

type ApiAnything = typeof import("api-anything");

let apiAnythingPromise: Promise<ApiAnything> | null = null;
let siteReadyPromise: Promise<void> | null = null;

function loadApiAnything(): Promise<ApiAnything> {
  apiAnythingPromise ??= import("api-anything");
  return apiAnythingPromise;
}

async function ensureSite(): Promise<ApiAnything> {
  const aa = await loadApiAnything();
  if (!siteReadyPromise) {
    siteReadyPromise = Promise.resolve()
      .then(() => {
        configureTls();
        aa.saveSite(aa.parseSite(buildSiteSpec()));
      })
      .catch((error) => {
        siteReadyPromise = null;
        throw error;
      });
  }
  await siteReadyPromise;
  return aa;
}

const CALL_OPTIONS: CallOptions = {
  fetchImpl: authedFetch,
  maxTier: 1,
  // We deliberately fan out ~50 read-only calls for one dossier; pacing is handled by the burst
  // allowance in the spec, and an explicit zero keeps these reads concurrent.
  minIntervalMs: 0,
  timeoutMs: 25_000,
  // Raw payload is stored and normalized ourselves; no agent-facing truncation or shaping.
  whole: true,
};

async function callOperation(op: string, args: Record<string, unknown>): Promise<CallResult> {
  const aa = await ensureSite();
  // Constants already baked into the request template are passed by the caller for clarity;
  // only forward the parameters the operation actually declares.
  const declared = DECLARED_PARAMS.get(op);
  const callArgs = declared
    ? Object.fromEntries(Object.entries(args).filter(([name]) => declared.has(name)))
    : args;
  return aa.call(SITE_NAME, op, callArgs, CALL_OPTIONS);
}

/* --------------------------------------------------- dossier assembly */

/** Unwraps the `responseObject` envelope MahaRERA wraps every API answer in. */
function unwrapResponse(data: unknown): AnyRecord | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as AnyRecord;
  if (record.responseObject !== undefined) {
    return record.responseObject && typeof record.responseObject === "object"
      ? (record.responseObject as AnyRecord)
      : null;
  }
  return record;
}

function responseArray(data: unknown): unknown[] | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const inner = (data as AnyRecord).responseObject;
  return Array.isArray(inner) ? inner : null;
}

function mergeListResponses(responses: unknown[]): unknown {
  const first = responses.find(
    (r): r is AnyRecord => !!r && typeof r === "object" && !Array.isArray(r)
  );
  const lists = responses
    .map(responseArray)
    .filter((list): list is unknown[] => Array.isArray(list));
  if (!first) return lists.flat();
  if (lists.length === 0) return first;
  return { ...first, message: "SUCCESS", status: "1", responseObject: lists.flat() };
}

interface PlannedCall {
  /** Key under which the response is stored in `rawPayload`. */
  key: string;
  /** Operation name in the api-anything site spec. */
  op: string;
  args: Record<string, unknown>;
  /** Several calls feed one rawPayload key; their response arrays are concatenated. */
  merge?: "concat";
}

export interface MahaReraFetchOptions {
  viewId: number;
  reraIdHint?: string;
  /** Include extra MahaRERA endpoints not currently consumed by the dossier normalizer. */
  includeExtras?: boolean;
  /** Maximum concurrent MahaRERA API calls during fan-out (default 8). */
  concurrency?: number;
}

const DEFAULT_FANOUT_CONCURRENCY = 8;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const concurrency = Math.max(1, Math.min(limit, items.length));
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current]);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, runWorker));
  return results;
}

export interface MahaReraFetchResult {
  reraId: string;
  viewId: number;
  dossier: ProjectDossier;
  envelope: CaptureEnvelope;
  rawPayload: Record<string, unknown>;
  endpointCount: number;
  plannedCount: number;
  failed: Array<{ key: string; reason: string }>;
}

function failureReason(result: CallResult): string {
  return result.reason || result.class || "request failed";
}

/**
 * Fetches every section of a MahaRERA project dossier through the public backend API, normalizes
 * it into Propcinity's dossier shape, and returns the capture envelope so callers can persist it.
 */
export async function fetchMahaReraProject(options: MahaReraFetchOptions): Promise<MahaReraFetchResult> {
  const viewId = Number(options.viewId);
  if (!Number.isFinite(viewId) || viewId <= 0) {
    throw new Error("A valid MahaRERA project view ID is required.");
  }
  const projectId = String(viewId);

  // 1. General details first: it yields the RERA number, promoter profile and location needed by
  //    the rest of the fan-out.
  const generalResult = await callOperation("getProjectGeneralDetailsByProjectId", {
    projectId,
  });
  if (!generalResult.ok || generalResult.data == null) {
    throw new Error(
      `MahaRERA did not return project details for view ID ${viewId}: ${failureReason(generalResult)}`
    );
  }
  const general = unwrapResponse(generalResult.data);
  if (!general || !general.projectId) {
    throw new Error(`MahaRERA returned no project record for view ID ${viewId}.`);
  }

  const reraId = String(general.projectRegistartionNo || options.reraIdHint || "")
    .trim()
    .toUpperCase();
  if (!normalizeReraId(reraId)) {
    throw new Error(`MahaRERA did not return a valid RERA registration number for view ID ${viewId}.`);
  }

  const userProfileIdRaw = Number(general.userProfileId);
  const userProfileId =
    Number.isFinite(userProfileIdRaw) && userProfileIdRaw > 0 ? userProfileIdRaw : null;
  const locationIdRaw = Number(general.projectLocationId);
  const projectLocationId =
    Number.isFinite(locationIdRaw) && locationIdRaw > 0 ? locationIdRaw : null;

  const userStr = userProfileId !== null ? String(userProfileId) : null;
  const projectArgs = { projectId };

  // 2. Build the fan-out plan. Calls needing promoter/location identifiers are skipped when the
  //    project does not declare them.
  const plan: PlannedCall[] = [];
  const add = (key: string, op: string, args: Record<string, unknown>, merge?: "concat") => {
    plan.push({ key, op, args, merge });
  };
  const addForProject = (name: string, extra: Record<string, unknown> = {}) =>
    add(name, name, { ...projectArgs, ...extra });
  const addForUser = (op: string, extra: Record<string, unknown> = {}) => {
    if (userStr === null) return;
    add(op, op, { userProfileId: userStr, ...projectArgs, ...extra });
  };

  const includeExtras = options.includeExtras === true;

  // Core endpoints consumed by normalizeMahaCritiPayload (~30 calls instead of ~54).
  addForProject("getProjectAndAssociatedPromoterDetails");
  addForProject("getProjectLandHeaderDetails");
  addForProject("getProjectLandAddressDetails");
  addForProject("getProjectLandCCDetailsResponse");
  addForProject("getProjectGeneralPlanSummary");
  addForProject("getProjectPreviousExtensionDetails");
  addForProject("getProjectLegalGeoTaggingDetailByProjectId");

  addForUser("fetchPromoterGeneralDetails");
  add("getPromoterAddressDetails", "getPromoterAddressDetails", { userProfileId: null, ...projectArgs });
  addForProject("getProjectPromoterBankDetails", { personType: "P" });
  addForUser("getProjectSroDetails");

  addForProject("getProjectProfessionalByType_Architect", { professionalTypeName: "Architect" });
  addForProject("getProjectProfessionalByType_Engineer", { professionalTypeName: "Engineer" });
  addForProject("getProjectProfessionalByType_CA", {
    professionalTypeName: "Chartered Accountant",
  });
  addForProject("getAgentByProjectId");

  addForProject("getBuildingWingUnitSummary");
  addForProject("getBuildingFloorSummaryByFloorType");
  addForProject("getBlankBuildingWingsParkingDetails");
  addForProject("getBuildingWingsActivityDetails");
  addForProject("getBuildingWingsCostEstimation");
  addForProject("fetchProjectEncumbranceDeclarationDetails");

  // Document library: several endpoint variants feed one category key each.
  add(
    "getUploadedDocuments_Project_Technical",
    "getUploadedDocuments_Technical_1",
    { ...projectArgs },
    "concat"
  );
  add(
    "getUploadedDocuments_Project_Technical",
    "getUploadedDocuments_Technical_2",
    { ...projectArgs },
    "concat"
  );
  add(
    "getUploadedDocuments_Project_Technical",
    "getUploadedDocuments_Technical_3",
    { ...projectArgs },
    "concat"
  );
  add("getUploadedDocuments_Project_Legal", "getUploadedDocuments_Legal_1", { ...projectArgs }, "concat");
  add("getUploadedDocuments_Project_Legal", "getUploadedDocuments_Legal_2", { ...projectArgs }, "concat");
  add(
    "getUploadedDocuments_Project_Financial",
    "getUploadedDocuments_Finance_1",
    { ...projectArgs },
    "concat"
  );
  addForProject("getMigratedDocuments");

  addForProject("getProjectLitigationDetails");
  addForProject("getComplaintByProjectId");

  if (includeExtras) {
    add("getLoggedInUserDetails", "getLoggedInUserDetails", {});
    add("getProjectFormClauseMaster", "getProjectFormClauseMaster", {});
    addForProject("getStatusForProjectPreview");
    addForProject("getProjectCurrentStatus");
    addForProject("getProjectLandOwnerDetails");
    addForProject("getProjectNAPlotDetails");
    addForUser("fetchPromoterPersonnelContactAddressDetails");
    if (userProfileId !== null) {
      add("getPromoterSpocDetails", "getPromoterSpocDetails", {
        userProfileId,
        spocType: "AS",
        isMappedWithProject: true,
        ...projectArgs,
      });
    }
    add("getProjectSpocMapping_PS", "getProjectSpocMapping_PS", {
      userProfileId: null,
      spocType: "PS",
      isMappedWithProject: true,
      ...projectArgs,
    });
    addForUser("getProjectSpocMapping_GO", { spocType: "GO", isMappedWithProject: true });
    addForUser("getPromoterPastExpProject");
    addForUser("getPastExperienceProjectByProjectIdAndUserProfileId", { roleName: "Promoter" });
    addForUser("getUserExperienceLitigationDetailsById", { promoterProjectStatusMode: "PEPS" });
    addForProject("getForm3ProfessionalDetails", { formMode: "FORM1" });
    if (projectLocationId !== null) {
      add("getProjectTypeByLocationId", "getProjectTypeByLocationId", {
        projectLocationId,
      });
    }
    addForProject("getProjectMCGMDocuments", { docTypeId: 40 });
    add("getQPRDocsForAdmin", "getQPRDocsForAdmin", { p_Project_Id: projectId });
    addForProject("getProjectPhase", { projectSectionCaptureTypeCode: "PRJ_LITIGATION" });
    addForProject("getLegalInvestorDetails");
    addForProject("getLegalInvestorProjectSectionStatus_600", { projectSectionCaptureTypeId: 600 });
    addForProject("getLegalInvestorProjectSectionStatus_601", { projectSectionCaptureTypeId: 601 });
    addForProject("getProjectProformaLetterDetails_AL", { filterFlag: "AL" });
    addForProject("getProjectProformaLetterDetails_SA", { filterFlag: "SA" });
    addForProject("getProjectProformaLetterDetails_SAP", { filterFlag: "SAP" });
    addForProject("getComplaintDetailsByProjectId");
    addForProject("getAppealDetailsPublicView");
  }

  // 3. Run fan-out with bounded concurrency to avoid upstream throttling and tail-latency spikes.
  const concurrency = options.concurrency ?? DEFAULT_FANOUT_CONCURRENCY;
  const outcomes = await mapWithConcurrency(plan, concurrency, async (item) => {
    try {
      const result = await callOperation(item.op, item.args);
      return { item, result };
    } catch (error) {
      return {
        item,
        result: {
          ok: false,
          class: "error" as const,
          reason: error instanceof Error ? error.message : String(error),
          ms: 0,
        } as CallResult,
      };
    }
  });

  // Fallback for complaints only if the primary complaint endpoint returned nothing.
  const primaryComplaints = outcomes.find((o) => o.item.key === "getComplaintByProjectId");
  let extraPlanned = 0;
  if (!includeExtras && (!primaryComplaints?.result.ok || primaryComplaints.result.data == null)) {
    extraPlanned = 1;
    try {
      const fallbackResult = await callOperation("getComplaintDetailsByProjectId", projectArgs);
      outcomes.push({
        item: {
          key: "getComplaintDetailsByProjectId",
          op: "getComplaintDetailsByProjectId",
          args: projectArgs,
        },
        result: fallbackResult,
      });
    } catch (error) {
      outcomes.push({
        item: {
          key: "getComplaintDetailsByProjectId",
          op: "getComplaintDetailsByProjectId",
          args: projectArgs,
        },
        result: {
          ok: false,
          class: "error" as const,
          reason: error instanceof Error ? error.message : String(error),
          ms: 0,
        } as CallResult,
      });
    }
  }

  const rawPayload: Record<string, unknown> = {
    getProjectGeneralDetailsByProjectId: generalResult.data,
  };
  const failed: Array<{ key: string; reason: string }> = [];
  const grouped = new Map<string, { merge?: "concat"; responses: unknown[] }>();

  for (const { item, result } of outcomes) {
    if (!result.ok || result.data == null) {
      failed.push({ key: item.key, reason: failureReason(result) });
      continue;
    }
    const entry = grouped.get(item.key) ?? { merge: item.merge, responses: [] };
    entry.responses.push(result.data);
    grouped.set(item.key, entry);
  }

  if (failed.length > 0) {
    logger.warn(`[maharera-any] ${reraId} (view ${viewId}): ${failed.length} call(s) returned no data:`, { detail: failed });
  }

  for (const [key, entry] of grouped) {
    rawPayload[key] =
      entry.merge === "concat" || entry.responses.length > 1
        ? mergeListResponses(entry.responses)
        : entry.responses[0];
  }

  // 4. Wrap as a regular capture envelope so the existing normalizer and on-disk store (with
  //    history/changelog on later refreshes) handle it exactly like a browser capture.
  const capturedAt = new Date().toISOString();
  const answered = Object.keys(rawPayload).length;
  const plannedCount = plan.length + 1 + extraPlanned;
  const envelope: CaptureEnvelope = {
    reraId,
    capturedAt,
    source: "manual-capture",
    mahareraViewId: viewId,
    officialUrl: `${MAHARERA_ORIGIN}/public/project/view/${viewId}`,
    notes: `Automated fetch via MahaRERA public API (api-anything): ${answered}/${plannedCount} calls returned data.`,
    rawPayload,
    dossierOverrides: {
      sourceLabel:
        "Live MahaRERA public project API — all sections fetched automatically (no browser or CAPTCHA required).",
    },
  };

  const dossier = captureToDossier(envelope);
  return {
    reraId,
    viewId,
    dossier,
    envelope,
    rawPayload,
    endpointCount: answered,
    plannedCount,
    failed,
  };
}
