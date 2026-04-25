// Owner: Sai Pranay Gundu
// Shared types for the AutoLens mobile app. Keep these in sync with
// backend/models.py — Pydantic on that side is the source of truth.

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlateCandidate {
  text: string;
  confidence: number;
  region?: string | null;
  bbox?: BoundingBox | null;
  source: string;
}

export interface Recall {
  campaign_number?: string | null;
  component?: string | null;
  summary?: string | null;
  consequence?: string | null;
  remedy?: string | null;
  report_date?: string | null;
}

export interface VehicleInfo {
  plate: string;
  state?: string | null;
  vin?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  trim?: string | null;
  body_class?: string | null;
  vehicle_type?: string | null;
  engine?: string | null;
  engine_cylinders?: number | null;
  displacement_l?: number | null;
  transmission?: string | null;
  drive_type?: string | null;
  fuel_type?: string | null;
  color?: string | null;
  doors?: number | null;
  gvwr?: string | null;
  plant_country?: string | null;
  plant_city?: string | null;
  recalls: Recall[];
  registration_status?: string | null;
  title_brands: string[];
  source: string;
  disclaimer: string;
}

export interface LookupResponse {
  success: boolean;
  plate?: PlateCandidate | null;
  candidates: PlateCandidate[];
  vehicle?: VehicleInfo | null;
  message?: string | null;
  processing_time_ms: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  providers: Record<string, boolean>;
}

export type AppStatus = 'idle' | 'capturing' | 'processing' | 'success' | 'error';

/* ---- Scan history ---- */

export interface ScanRecord {
  id: string;
  plate_text: string;
  confidence: number;
  timestamp: string;
  state?: string | null;
  vehicle?: VehicleInfo | null;
  location?: string | null;
  image_thumbnail?: string | null;
}

export interface ScansResponse {
  success: boolean;
  scans: ScanRecord[];
  total: number;
}

export interface SaveScanRequest {
  plate_text: string;
  confidence: number;
  state?: string | null;
  vehicle?: VehicleInfo | null;
  image_thumbnail?: string | null;
  location?: string | null;
}

/* ---- Legacy (kept for backwards compatibility with old components) ---- */

export interface PlateDetection {
  text: string;
  confidence: number;
  bbox: BoundingBox;
}

export interface DetectionResponse {
  success: boolean;
  plates: PlateDetection[];
  message?: string;
  processing_time_ms: number;
}

/* ---- US states ---- */

export const US_STATES: {code: string; name: string}[] = [
  {code: 'AL', name: 'Alabama'}, {code: 'AK', name: 'Alaska'},
  {code: 'AZ', name: 'Arizona'}, {code: 'AR', name: 'Arkansas'},
  {code: 'CA', name: 'California'}, {code: 'CO', name: 'Colorado'},
  {code: 'CT', name: 'Connecticut'}, {code: 'DE', name: 'Delaware'},
  {code: 'FL', name: 'Florida'}, {code: 'GA', name: 'Georgia'},
  {code: 'HI', name: 'Hawaii'}, {code: 'ID', name: 'Idaho'},
  {code: 'IL', name: 'Illinois'}, {code: 'IN', name: 'Indiana'},
  {code: 'IA', name: 'Iowa'}, {code: 'KS', name: 'Kansas'},
  {code: 'KY', name: 'Kentucky'}, {code: 'LA', name: 'Louisiana'},
  {code: 'ME', name: 'Maine'}, {code: 'MD', name: 'Maryland'},
  {code: 'MA', name: 'Massachusetts'}, {code: 'MI', name: 'Michigan'},
  {code: 'MN', name: 'Minnesota'}, {code: 'MS', name: 'Mississippi'},
  {code: 'MO', name: 'Missouri'}, {code: 'MT', name: 'Montana'},
  {code: 'NE', name: 'Nebraska'}, {code: 'NV', name: 'Nevada'},
  {code: 'NH', name: 'New Hampshire'}, {code: 'NJ', name: 'New Jersey'},
  {code: 'NM', name: 'New Mexico'}, {code: 'NY', name: 'New York'},
  {code: 'NC', name: 'North Carolina'}, {code: 'ND', name: 'North Dakota'},
  {code: 'OH', name: 'Ohio'}, {code: 'OK', name: 'Oklahoma'},
  {code: 'OR', name: 'Oregon'}, {code: 'PA', name: 'Pennsylvania'},
  {code: 'RI', name: 'Rhode Island'}, {code: 'SC', name: 'South Carolina'},
  {code: 'SD', name: 'South Dakota'}, {code: 'TN', name: 'Tennessee'},
  {code: 'TX', name: 'Texas'}, {code: 'UT', name: 'Utah'},
  {code: 'VT', name: 'Vermont'}, {code: 'VA', name: 'Virginia'},
  {code: 'WA', name: 'Washington'}, {code: 'WV', name: 'West Virginia'},
  {code: 'WI', name: 'Wisconsin'}, {code: 'WY', name: 'Wyoming'},
  {code: 'DC', name: 'District of Columbia'},
];
