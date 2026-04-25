/**
 * API Service for PlateScanner Backend
 */

import {DetectionResponse, HealthCheckResponse} from '../types';

// Update this to your backend server IP/URL
// For Android Emulator, use 10.0.2.2 instead of localhost
// For iOS Simulator, use localhost
// For physical devices, use your computer's local IP address
const API_BASE_URL = 'http://192.168.29.9:8000';

// Types for storage
export interface ScanRecord {
  id: string;
  plate_text: string;
  confidence: number;
  timestamp: string;
  location?: string;
  image_thumbnail?: string;
}

export interface ScansResponse {
  success: boolean;
  scans: ScanRecord[];
  total: number;
}

export interface SaveScanRequest {
  plate_text: string;
  confidence: number;
  image_thumbnail?: string;
  location?: string;
}

class PlateApiService {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  /**
   * Set the base URL for the API
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  /**
   * Check if the backend server is online
   */
  async healthCheck(): Promise<HealthCheckResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to connect to server: ${error}`);
    }
  }

  /**
   * Detect license plates in an image
   * @param base64Image - Base64 encoded image string
   */
  async detectPlates(base64Image: string): Promise<DetectionResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/detect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: base64Image,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Detection failed: ${errorText}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Detection error: ${error}`);
    }
  }

  /**
   * Detect plates in multiple images
   * @param base64Images - Array of base64 encoded image strings
   */
  async detectBatch(
    base64Images: string[],
  ): Promise<{results: DetectionResponse[]}> {
    try {
      const response = await fetch(`${this.baseUrl}/detect-batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(base64Images),
      });

      if (!response.ok) {
        throw new Error(`Batch detection failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Batch detection error: ${error}`);
    }
  }

  // ============== STORAGE METHODS ==============

  /**
   * Save a scanned plate to storage
   */
  async saveScan(scan: SaveScanRequest): Promise<{success: boolean; scan: ScanRecord}> {
    try {
      const response = await fetch(`${this.baseUrl}/scans/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(scan),
      });

      if (!response.ok) {
        throw new Error(`Failed to save scan: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Save scan error: ${error}`);
    }
  }

  /**
   * Get all saved scans with pagination
   */
  async getScans(limit: number = 50, offset: number = 0): Promise<ScansResponse> {
    try {
      const response = await fetch(
        `${this.baseUrl}/scans?limit=${limit}&offset=${offset}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to get scans: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get scans error: ${error}`);
    }
  }

  /**
   * Get a specific scan by ID
   */
  async getScan(scanId: string): Promise<{success: boolean; scan: ScanRecord}> {
    try {
      const response = await fetch(`${this.baseUrl}/scans/${scanId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to get scan: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get scan error: ${error}`);
    }
  }

  /**
   * Delete a scan by ID
   */
  async deleteScan(scanId: string): Promise<{success: boolean; message: string}> {
    try {
      const response = await fetch(`${this.baseUrl}/scans/${scanId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to delete scan: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Delete scan error: ${error}`);
    }
  }

  /**
   * Clear all saved scans
   */
  async clearAllScans(): Promise<{success: boolean; message: string}> {
    try {
      const response = await fetch(`${this.baseUrl}/scans`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to clear scans: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Clear scans error: ${error}`);
    }
  }

  /**
   * Search scans by plate text
   */
  async searchScans(plateText: string): Promise<ScansResponse> {
    try {
      const response = await fetch(
        `${this.baseUrl}/scans/search/${encodeURIComponent(plateText)}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Search failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Search error: ${error}`);
    }
  }
}

// Export singleton instance
export const plateApi = new PlateApiService();
export default plateApi;

