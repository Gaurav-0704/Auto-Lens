// Owner: Sai Pranay Gundu
// AutoLens API client. Base URL comes from AsyncStorage so it's editable
// at runtime via the Settings screen — no hard-coded LAN IPs.

import {
  DetectionResponse,
  HealthResponse,
  LookupResponse,
  SaveScanRequest,
  ScansResponse,
  ScanRecord,
} from '../types';
import {Settings} from './storage';

async function baseUrl(): Promise<string> {
  return (await Settings.getApiBaseUrl()).replace(/\/+$/, '');
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 30000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${await baseUrl()}${path}`;
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const plateApi = {
  async healthCheck(): Promise<HealthResponse> {
    return request<HealthResponse>('/');
  },

  /** Main v2 endpoint: image -> plate OCR -> vehicle details. */
  async lookup(
    args: {image?: string; plate?: string; state?: string},
  ): Promise<LookupResponse> {
    return request<LookupResponse>(
      '/lookup',
      {method: 'POST', body: JSON.stringify(args)},
      45000,
    );
  },

  /** Legacy v1 endpoint, kept as a fallback. */
  async detectPlates(imageBase64: string): Promise<DetectionResponse> {
    return request<DetectionResponse>(
      '/detect',
      {method: 'POST', body: JSON.stringify({image: imageBase64})},
      45000,
    );
  },

  async saveScan(scan: SaveScanRequest): Promise<{success: boolean; scan: ScanRecord}> {
    return request('/scans/save', {
      method: 'POST',
      body: JSON.stringify(scan),
    });
  },

  async getScans(limit = 50, offset = 0): Promise<ScansResponse> {
    return request<ScansResponse>(`/scans?limit=${limit}&offset=${offset}`);
  },

  async getScan(id: string): Promise<{success: boolean; scan: ScanRecord}> {
    return request(`/scans/${encodeURIComponent(id)}`);
  },

  async deleteScan(id: string): Promise<{success: boolean}> {
    return request(`/scans/${encodeURIComponent(id)}`, {method: 'DELETE'});
  },

  async clearAllScans(): Promise<{success: boolean}> {
    return request('/scans', {method: 'DELETE'});
  },

  async searchScans(text: string): Promise<ScansResponse> {
    return request<ScansResponse>(
      `/scans/search/${encodeURIComponent(text)}`,
    );
  },
};

export default plateApi;
export type {ScanRecord, ScansResponse, SaveScanRequest};
