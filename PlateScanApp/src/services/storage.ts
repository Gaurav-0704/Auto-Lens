/**
 * Persistent app settings backed by AsyncStorage.
 * Falls back to an in-memory store if AsyncStorage isn't linked yet (so the
 * app still runs before the native rebuild).
 */

type StorageLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

let store: StorageLike;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  store = require('@react-native-async-storage/async-storage').default;
} catch (_err) {
  // Linked as a native module? If not, this is an in-memory shim so the app
  // still boots. Settings won't survive a reload until the native rebuild.
  const mem: Record<string, string> = {};
  store = {
    getItem: async k => (k in mem ? mem[k] : null),
    setItem: async (k, v) => {
      mem[k] = v;
    },
    removeItem: async k => {
      delete mem[k];
    },
  };
  console.warn(
    '[storage] @react-native-async-storage/async-storage not linked; ' +
      'settings will not persist. Run `npm install` and rebuild the app.',
  );
}

const KEYS = {
  API_BASE_URL: 'autolens.apiBaseUrl',
  DEFAULT_STATE: 'autolens.defaultState',
};

const DEFAULTS = {
  /**
   * On Android emulator, `10.0.2.2` is the host machine. For a physical device
   * or a different emulator you'll want to change this via the Settings tab.
   */
  API_BASE_URL: 'http://10.0.2.2:8000',
  DEFAULT_STATE: 'CA',
};

export const Settings = {
  async getApiBaseUrl(): Promise<string> {
    const v = await store.getItem(KEYS.API_BASE_URL);
    return v || DEFAULTS.API_BASE_URL;
  },
  async setApiBaseUrl(url: string): Promise<void> {
    await store.setItem(KEYS.API_BASE_URL, url.trim());
  },
  async getDefaultState(): Promise<string> {
    const v = await store.getItem(KEYS.DEFAULT_STATE);
    return v || DEFAULTS.DEFAULT_STATE;
  },
  async setDefaultState(code: string): Promise<void> {
    await store.setItem(KEYS.DEFAULT_STATE, code.toUpperCase().slice(0, 2));
  },
  DEFAULTS,
};
