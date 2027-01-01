import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseHoldingDate } from '../utils/holdingDates';
import * as FileSystem from 'expo-file-system/legacy';
import { Directory, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  getAttachmentExtension,
  sanitizeFileName,
} from '../utils/attachments';
import { createDefaultJewelryTypes } from '../utils/jewelryTypes';

const GoldContext = createContext(null);

const STORAGE_KEYS = {
  HOLDINGS: '@gold_holdings',
  STORES: '@gold_stores',
  TYPES: '@gold_types',
  RATE_CACHE: '@gold_rate_cache',
  RATE_HISTORY: '@gold_rate_history',
  SETTINGS: '@gold_settings',
  BACKUP_META: '@gold_backup_meta',
};

const BACKUP_VERSION = 4;
const ATTACHMENTS_DIR = `${FileSystem.documentDirectory}goldvault-attachments/`;

function getLocalDayKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// India CPI Inflation data (annual %) - RBI sourced approximations
const INDIA_INFLATION_DATA = {
  2015: 4.9, 2016: 4.5, 2017: 3.6, 2018: 3.4,
  2019: 4.8, 2020: 6.2, 2021: 5.5, 2022: 6.7,
  2023: 5.4, 2024: 4.8, 2025: 4.5,
};

async function ensureAttachmentsDirectoryAsync() {
  const info = await FileSystem.getInfoAsync(ATTACHMENTS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(ATTACHMENTS_DIR, { intermediates: true });
  }
}

async function serializeAttachmentForBackup(attachment) {
  const serialized = {
    id: attachment.id,
    kind: attachment.kind,
    name: attachment.name,
    mimeType: attachment.mimeType || null,
    size: attachment.size || null,
    uri: attachment.uri,
    base64: attachment.base64 || null,
  };

  if (serialized.base64 || !attachment.uri) return serialized;

  try {
    const info = await FileSystem.getInfoAsync(attachment.uri);
    if (info.exists && !info.isDirectory) {
      serialized.base64 = await FileSystem.readAsStringAsync(attachment.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    }
  } catch (error) {
    console.warn('Attachment backup skipped for', attachment.name, error);
  }

  return serialized;
}

async function restoreAttachmentFromBackup(attachment, holdingId, index) {
  if (!attachment?.base64) {
    return {
      id: attachment.id || `attachment-${holdingId}-${index}`,
      kind: attachment.kind || 'bill',
      name: attachment.name || `Attachment ${index + 1}`,
      uri: attachment.uri || '',
      mimeType: attachment.mimeType || null,
      size: attachment.size || null,
      base64: null,
    };
  }

  await ensureAttachmentsDirectoryAsync();

  const extension = getAttachmentExtension(attachment);
  const safeName = sanitizeFileName(attachment.name, `attachment-${index + 1}`);
  const filename = `${holdingId}-${index}-${Date.now()}-${safeName}${safeName.endsWith(extension) ? '' : extension}`;
  const targetUri = `${ATTACHMENTS_DIR}${filename}`;

  await FileSystem.writeAsStringAsync(targetUri, attachment.base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  return {
    id: attachment.id || `attachment-${holdingId}-${index}`,
    kind: attachment.kind || 'bill',
    name: attachment.name || filename,
    uri: targetUri,
    mimeType: attachment.mimeType || null,
    size: attachment.size || null,
    base64: attachment.base64,
  };
}

function normalizeOldJewelleryExchanges(exchanges, holdingId, backupHoldingsById) {
  if (!Array.isArray(exchanges)) return [];

  return exchanges.map((exchange, index) => {
    const sourceHolding = backupHoldingsById.get(exchange.holdingId);
    const saleMethod = exchange.saleMethod === 'melted' ? 'melted' : 'asIs';
    const meltedGrams = saleMethod === 'melted' && Number.isFinite(Number(exchange.meltedGrams))
      ? Number(exchange.meltedGrams)
      : null;
    const soldAtRate = Number(exchange.soldAtRate);
    const saleWeight = saleMethod === 'melted' ? meltedGrams : Number(sourceHolding?.grams);
    const savedTotal = Number(exchange.totalReceived);

    return {
      ...exchange,
      id: exchange.id || `exchange-${holdingId}-${index}`,
      holdingId: exchange.holdingId || null,
      sourceName: exchange.sourceName || sourceHolding?.name || 'Old jewellery',
      saleMethod,
      meltedGrams,
      soldAtRate: Number.isFinite(soldAtRate) ? soldAtRate : 0,
      totalReceived: Number.isFinite(savedTotal)
        ? savedTotal
        : Number.isFinite(saleWeight) && Number.isFinite(soldAtRate)
          ? Math.round(saleWeight * soldAtRate)
          : 0,
    };
  });
}

const BULLION_RATE_URL = 'https://api.dharun.dev/v1/bullion?utm_source=goldvault';
const RATE_REQUEST_TIMEOUT_MS = 10000;

async function fetchRateJson(url, sourceName) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), RATE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`${sourceName} returned HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(`${sourceName} timed out`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function toFiniteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  const parsed = Number(value.replace(/[₹,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function collectBullionRateCandidates(value, path, context, candidates) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectBullionRateCandidates(item, [...path, index], context, candidates));
    return;
  }

  if (value && typeof value === 'object') {
    const purityContext = Object.entries(value)
      .filter(([key]) => /purity|fineness|karat|carat/i.test(key))
      .map(([key, item]) => `${key} ${item}`)
      .join(' ');
    const unitContext = Object.entries(value)
      .filter(([key]) => /unit|units/i.test(key))
      .map(([key, item]) => `${key} ${item}`)
      .join(' ');
    const nextContext = [context, purityContext, unitContext].filter(Boolean).join(' ');

    Object.entries(value).forEach(([key, item]) => {
      collectBullionRateCandidates(item, [...path, key], nextContext, candidates);
    });
    return;
  }

  const numericValue = toFiniteNumber(value);
  if (numericValue === null) return;

  const pathText = [...path, context].join(' ').toLowerCase();
  const purity = pathText.includes('999') || pathText.includes('24k') || pathText.includes('24 karat')
    ? 999
    : pathText.includes('916') || pathText.includes('22k') || pathText.includes('22 karat')
      ? 916
      : pathText.includes('750') || pathText.includes('18k') || pathText.includes('18 karat')
        ? 750
        : null;
  if (!purity) return;

  const hasPerGram = /per\s*gram|pergram|per_gram|\/gram/.test(pathText);
  const hasPerTenGrams = /per\s*10\s*gram|per10gram|10\s*gram|10g/.test(pathText);
  const valuePerGram = hasPerTenGrams && !hasPerGram ? numericValue / 10 : numericValue;
  let score = 0;
  if (/rate|price|value|amount/.test(pathText)) score += 10;
  if (hasPerGram) score += 20;
  if (hasPerTenGrams) score += 5;
  if (/change|percent|timestamp|date|year/.test(pathText)) score -= 50;

  candidates[purity].push({ value: valuePerGram, score });
}

function readBullionRates(payload) {
  const candidates = { 999: [], 916: [], 750: [] };
  collectBullionRateCandidates(payload?.data ?? payload, [], '', candidates);

  const rates = Object.fromEntries(Object.entries(candidates).map(([purity, values]) => {
    const best = values.sort((a, b) => b.score - a.score)[0];
    return [purity, best?.value];
  }));

  if (![rates[999], rates[916], rates[750]].every(rate => Number.isFinite(rate) && rate > 0)) {
    throw new Error('The bullion service returned an unexpected rate format');
  }

  return {
    rate24K: Math.round(rates[999]),
    rate22K: Math.round(rates[916]),
    rate18K: Math.round(rates[750]),
  };
}

function getBullionTimestamp(payload) {
  const rawTimestamp = payload?.meta?.retrievedAt
    || payload?.meta?.timestamp
    || payload?.data?.timestamp
    || payload?.data?.date;
  const parsed = rawTimestamp ? new Date(rawTimestamp) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

// Fetch the latest India bullion rates from the configured rate service.
async function fetchLiveGoldRate() {
  try {
    const payload = await fetchRateJson(BULLION_RATE_URL, 'Bullion rate service');
    const rates = readBullionRates(payload);
    const fetchedAt = getBullionTimestamp(payload);
    return {
      ...rates,
      usdPerOz: null,
      usdToInr: null,
      timestamp: fetchedAt.toISOString(),
      source: 'Daily market rate',
      markupPercentage: null,
    };
  } catch (error) {
    throw new Error(`Live rate unavailable: ${error.message}`);
  }
}

export function GoldProvider({ children }) {
  const [holdings, setHoldings] = useState([]);
  const [stores, setStores] = useState([]);
  const [types, setTypes] = useState(createDefaultJewelryTypes);
  const [liveRates, setLiveRates] = useState(null);
  const [rateHistory, setRateHistory] = useState([]);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateError, setRateError] = useState(null);
  const [lastFetched, setLastFetched] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupMeta, setBackupMeta] = useState(null);
  const storageLoadPromiseRef = useRef(null);
  const restoreGenerationRef = useRef(0);
  const manualRateDayRef = useRef(null);
  const lastFetchedRef = useRef(null);

  // Load all data from storage on mount
  useEffect(() => {
    storageLoadPromiseRef.current = loadStoredData();
  }, []);

  async function loadStoredData() {
    try {
      const [holdingsRaw, storesRaw, typesRaw, rateRaw, historyRaw, backupMetaRaw] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.HOLDINGS),
        AsyncStorage.getItem(STORAGE_KEYS.STORES),
        AsyncStorage.getItem(STORAGE_KEYS.TYPES),
        AsyncStorage.getItem(STORAGE_KEYS.RATE_CACHE),
        AsyncStorage.getItem(STORAGE_KEYS.RATE_HISTORY),
        AsyncStorage.getItem(STORAGE_KEYS.BACKUP_META),
      ]);

      const savedHoldings = holdingsRaw ? JSON.parse(holdingsRaw) : [];
      if (holdingsRaw) setHoldings(savedHoldings);
      if (storesRaw) setStores(JSON.parse(storesRaw));
      // Existing installations and older backups did not have a type master.
      // Start them with the familiar built-in choices.
      if (typesRaw) setTypes(JSON.parse(typesRaw));
      else {
        const defaultTypes = createDefaultJewelryTypes();
        setTypes(defaultTypes);
        await AsyncStorage.setItem(STORAGE_KEYS.TYPES, JSON.stringify(defaultTypes));
      }
      if (rateRaw) {
        const cached = JSON.parse(rateRaw);
        const cachedTimestamp = cached.timestamp ? new Date(cached.timestamp) : null;
        setLiveRates(cached);
        setLastFetched(cachedTimestamp);
        lastFetchedRef.current = cachedTimestamp;
        manualRateDayRef.current = cached.source === 'Manual entry'
          ? getLocalDayKey(cached.timestamp)
          : null;
      }
      if (historyRaw) setRateHistory(JSON.parse(historyRaw));
      if (backupMetaRaw) setBackupMeta(JSON.parse(backupMetaRaw));
    } catch (e) {
      console.warn('Storage load error:', e);
    }

    // Load today's saved rate on startup. Only the explicit Refresh button
    // should fetch again once today's rate already exists.
    refreshRates({ force: false });
  }

  const refreshRates = useCallback(async ({ force = true } = {}) => {
    const today = getLocalDayKey();
    const alreadyUpdatedToday = lastFetchedRef.current
      && getLocalDayKey(lastFetchedRef.current) === today;

    if (!force && (manualRateDayRef.current === today || alreadyUpdatedToday)) {
      return;
    }

    if (rateLoading) {
      return;
    }

    const refreshGeneration = restoreGenerationRef.current;
    setRateLoading(true);
    setRateError(null);
    try {
      const rates = await fetchLiveGoldRate();
      // A restore started while the request was in flight. Keep the imported
      // rate data instead of letting this background refresh overwrite it.
      if (refreshGeneration !== restoreGenerationRef.current) return;
      const fetchedAt = rates.timestamp ? new Date(rates.timestamp) : new Date();
      manualRateDayRef.current = null;
      lastFetchedRef.current = fetchedAt;
      setLiveRates(rates);
      setLastFetched(fetchedAt);

      // Save cache
      await AsyncStorage.setItem(STORAGE_KEYS.RATE_CACHE, JSON.stringify(rates));

      // Save to history (one per day)
      const today = getLocalDayKey(fetchedAt);
      setRateHistory(prev => {
        const updated = prev.filter(h => h.date !== today);
        const newHistory = [...updated, { date: today, rate24K: rates.rate24K, rate22K: rates.rate22K, rate18K: rates.rate18K }]
          .slice(-90); // keep 90 days
        AsyncStorage.setItem(STORAGE_KEYS.RATE_HISTORY, JSON.stringify(newHistory));
        return newHistory;
      });
    } catch (err) {
      if (refreshGeneration !== restoreGenerationRef.current) return;
      setRateError(err.message);
    } finally {
      setRateLoading(false);
    }
  }, [rateLoading]);

  const setManualRates = useCallback(async ({ rate24K, rate22K, rate18K }) => {
    const numericRates = {
      rate24K: Number(rate24K),
      rate22K: Number(rate22K),
      rate18K: Number(rate18K),
    };
    if (Object.values(numericRates).some(rate => !Number.isFinite(rate) || rate <= 0)) {
      throw new Error('Enter a valid positive rate for 24K, 22K, and 18K.');
    }

    const timestamp = new Date().toISOString();
    manualRateDayRef.current = getLocalDayKey(timestamp);
    lastFetchedRef.current = new Date(timestamp);
    const rates = {
      ...numericRates,
      usdPerOz: null,
      usdToInr: null,
      timestamp,
      source: 'Manual entry',
      markupPercentage: null,
    };
    setLiveRates(rates);
    setLastFetched(new Date(timestamp));
    setRateError(null);
    await AsyncStorage.setItem(STORAGE_KEYS.RATE_CACHE, JSON.stringify(rates));

    const today = getLocalDayKey(new Date(timestamp));
    setRateHistory(prev => {
      const newHistory = [
        ...prev.filter(entry => entry.date !== today),
        { date: today, ...numericRates },
      ].slice(-90);
      AsyncStorage.setItem(STORAGE_KEYS.RATE_HISTORY, JSON.stringify(newHistory));
      return newHistory;
    });
  }, []);

  // Save holdings whenever they change
  const saveHoldings = useCallback(async (updated) => {
    setHoldings(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.HOLDINGS, JSON.stringify(updated));
  }, []);

  const saveStores = useCallback(async (updated) => {
    setStores(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(updated));
  }, []);

  const addStore = useCallback(async (store) => {
    const newStore = {
      ...store,
      id: `store-${Date.now()}-${Math.round(Math.random() * 100000)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveStores([...stores, newStore]);
    return newStore;
  }, [stores, saveStores]);

  const updateStore = useCallback(async (id, updates) => {
    const updated = stores.map(store => store.id === id
      ? { ...store, ...updates, updatedAt: new Date().toISOString() }
      : store
    );
    await saveStores(updated);
  }, [stores, saveStores]);

  const deleteStore = useCallback(async (id) => {
    if (holdings.some(holding => holding.storeId === id)) {
      throw new Error('This store is used by one or more holdings. Edit it instead, or change those holdings first.');
    }
    await saveStores(stores.filter(store => store.id !== id));
  }, [holdings, stores, saveStores]);

  const saveTypes = useCallback(async (updated) => {
    setTypes(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.TYPES, JSON.stringify(updated));
  }, []);

  const addType = useCallback(async (name) => {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Type name is required.');
    if (types.some(type => type.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error('A type with this name already exists.');
    }
    const newType = {
      id: `type-${Date.now()}-${Math.round(Math.random() * 100000)}`,
      name: trimmedName,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveTypes([...types, newType]);
    return newType;
  }, [types, saveTypes]);

  const updateType = useCallback(async (id, name) => {
    const trimmedName = name.trim();
    const type = types.find(item => item.id === id);
    if (!type) throw new Error('Type not found.');
    if (!trimmedName) throw new Error('Type name is required.');
    if (types.some(item => item.id !== id && item.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error('A type with this name already exists.');
    }

    const updatedTypes = types.map(item => item.id === id
      ? { ...item, name: trimmedName, updatedAt: new Date().toISOString() }
      : item
    );
    // Holdings retain the label, not a type id. Keep their displayed type in
    // sync when a master type is renamed.
    const updatedHoldings = type.name === trimmedName
      ? holdings
      : holdings.map(holding => holding.jewelryType === type.name
        ? { ...holding, jewelryType: trimmedName }
        : holding
      );
    setTypes(updatedTypes);
    setHoldings(updatedHoldings);
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.TYPES, JSON.stringify(updatedTypes)],
      [STORAGE_KEYS.HOLDINGS, JSON.stringify(updatedHoldings)],
    ]);
  }, [types, holdings]);

  const deleteType = useCallback(async (id) => {
    const type = types.find(item => item.id === id);
    if (!type) return;
    if (holdings.some(holding => holding.jewelryType === type.name)) {
      throw new Error('This type is used by one or more holdings. Edit it instead, or update those holdings first.');
    }
    await saveTypes(types.filter(item => item.id !== id));
  }, [types, holdings, saveTypes]);

  const buildBackupPayloadAsync = useCallback(async () => {
    const serializedHoldings = await Promise.all(
      holdings.map(async holding => ({
        ...holding,
        // Explicitly retain linked old-jewellery sale records as well as the
        // holding itself. Attachments still need special handling for files.
        oldJewelleryExchanges: (holding.oldJewelleryExchanges || []).map(exchange => ({ ...exchange })),
        attachments: await Promise.all(
          (holding.attachments || []).map(serializeAttachmentForBackup)
        ),
      }))
    );

    return {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'GoldVault',
      holdings: serializedHoldings,
      stores: stores.map(store => ({ ...store })),
      types: types.map(type => ({ ...type })),
      liveRates,
      rateHistory,
    };
  }, [holdings, stores, types, liveRates, rateHistory]);

  const restoreBackupPayloadAsync = useCallback(async (parsed, options = {}) => {
    if (!parsed || !Array.isArray(parsed.holdings)) {
      throw new Error('Invalid backup file');
    }

    // Finish the initial device load first. Without this, a slow AsyncStorage
    // read can apply the old local state after the restored state.
    restoreGenerationRef.current += 1;
    await storageLoadPromiseRef.current;

    const backupHoldingsById = new Map(
      parsed.holdings.filter(holding => holding?.id).map(holding => [holding.id, holding])
    );

    const restoredHoldings = await Promise.all(
      parsed.holdings.map(async holding => {
        const restoredAttachments = await Promise.all(
          (holding.attachments || []).map((attachment, index) =>
            restoreAttachmentFromBackup(
              attachment,
              holding.id || `holding-${Date.now()}`,
              index
            )
          )
        );

        return {
          ...holding,
          oldJewelleryExchanges: normalizeOldJewelleryExchanges(
            holding.oldJewelleryExchanges,
            holding.id || `holding-${Date.now()}`,
            backupHoldingsById
          ),
          attachments: restoredAttachments,
        };
      })
    );

    // Backups created before the store master existed do not have this field.
    const restoredStores = Array.isArray(parsed.stores) ? parsed.stores : [];
    // Backups from before version 4 get the original default type master.
    const restoredTypes = Array.isArray(parsed.types) ? parsed.types : createDefaultJewelryTypes();
    const restoredRates = parsed.liveRates && typeof parsed.liveRates === 'object'
      ? parsed.liveRates
      : null;
    const restoredRateHistory = Array.isArray(parsed.rateHistory) ? parsed.rateHistory : [];

    // Restore is deliberately a replacement, not a merge: every collection
    // comes from the selected backup, and collections absent from an older
    // backup are cleared rather than retaining data from this device.
    setHoldings(restoredHoldings);
    setStores(restoredStores);
    setTypes(restoredTypes);
    setLiveRates(restoredRates);
    const restoredTimestamp = restoredRates?.timestamp ? new Date(restoredRates.timestamp) : null;
    lastFetchedRef.current = restoredTimestamp;
    setLastFetched(restoredTimestamp);
    manualRateDayRef.current = restoredRates?.source === 'Manual entry'
      ? getLocalDayKey(restoredRates.timestamp)
      : null;
    setRateHistory(restoredRateHistory);
    setRateError(null);
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.HOLDINGS, JSON.stringify(restoredHoldings)],
      [STORAGE_KEYS.STORES, JSON.stringify(restoredStores)],
      [STORAGE_KEYS.TYPES, JSON.stringify(restoredTypes)],
      ...(restoredRates ? [[STORAGE_KEYS.RATE_CACHE, JSON.stringify(restoredRates)]] : []),
      ...(Array.isArray(parsed.rateHistory) ? [[STORAGE_KEYS.RATE_HISTORY, JSON.stringify(restoredRateHistory)]] : []),
    ]);
    const absentBackupKeys = [
      ...(!restoredRates ? [STORAGE_KEYS.RATE_CACHE] : []),
      ...(!Array.isArray(parsed.rateHistory) ? [STORAGE_KEYS.RATE_HISTORY] : []),
    ];
    if (absentBackupKeys.length) await AsyncStorage.multiRemove(absentBackupKeys);

    const syncedAt = new Date().toISOString();
      const nextBackupMeta = {
        lastSyncedAt: syncedAt,
        lastBackupAt: options.updateLastBackupAt
          ? syncedAt
          : parsed.exportedAt || backupMeta?.lastBackupAt || null,
        lastRestoreAt: syncedAt,
      };
    setBackupMeta(nextBackupMeta);
    await AsyncStorage.setItem(STORAGE_KEYS.BACKUP_META, JSON.stringify(nextBackupMeta));

    return {
      holdingsCount: restoredHoldings.length,
      storesCount: restoredStores.length,
      typesCount: restoredTypes.length,
    };
  }, [backupMeta]);

  const exportBackupAsync = useCallback(async () => {
    setBackupLoading(true);
    try {
      const payload = await buildBackupPayloadAsync();

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupUri = `${FileSystem.cacheDirectory}goldvault-backup-${timestamp}.json`;

      await FileSystem.writeAsStringAsync(
        backupUri,
        JSON.stringify(payload),
        { encoding: FileSystem.EncodingType.UTF8 }
      );

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(backupUri, {
          mimeType: 'application/json',
          UTI: 'public.json',
          dialogTitle: 'Save GoldVault backup to Google Drive',
        });
      }

      const syncedAt = new Date().toISOString();
      const nextBackupMeta = {
        lastSyncedAt: syncedAt,
        lastBackupAt: syncedAt,
        lastRestoreAt: backupMeta?.lastRestoreAt || null,
      };
      setBackupMeta(nextBackupMeta);
      await AsyncStorage.setItem(STORAGE_KEYS.BACKUP_META, JSON.stringify(nextBackupMeta));

      return {
        holdingsCount: payload.holdings.length,
        storesCount: payload.stores.length,
        typesCount: payload.types.length,
        backupUri,
      };
    } finally {
      setBackupLoading(false);
    }
  }, [buildBackupPayloadAsync, backupMeta]);

  const exportBackupToDirectoryAsync = useCallback(async (directoryUri, fileName) => {
    setBackupLoading(true);
    try {
      const payload = await buildBackupPayloadAsync();
      const targetDirectory = new Directory(directoryUri);
      const normalizedName = (fileName || '').trim() || `goldvault-backup-${Date.now()}.json`;
      const finalName = normalizedName.toLowerCase().endsWith('.json')
        ? normalizedName
        : `${normalizedName}.json`;
      const backupFile = targetDirectory.createFile(finalName, 'application/json');
      backupFile.write(JSON.stringify(payload));

      const syncedAt = new Date().toISOString();
      const nextBackupMeta = {
        lastSyncedAt: syncedAt,
        lastBackupAt: syncedAt,
        lastRestoreAt: backupMeta?.lastRestoreAt || null,
      };
      setBackupMeta(nextBackupMeta);
      await AsyncStorage.setItem(STORAGE_KEYS.BACKUP_META, JSON.stringify(nextBackupMeta));

      return {
        holdingsCount: payload.holdings.length,
        storesCount: payload.stores.length,
        typesCount: payload.types.length,
        backupUri: backupFile.uri,
        fileName: finalName,
      };
    } finally {
      setBackupLoading(false);
    }
  }, [buildBackupPayloadAsync, backupMeta]);

  const exportBackupToFileAsync = useCallback(async (fileUri) => {
    setBackupLoading(true);
    try {
      const payload = await buildBackupPayloadAsync();
      const targetFile = new File(fileUri);
      targetFile.write(JSON.stringify(payload));

      const syncedAt = new Date().toISOString();
      const nextBackupMeta = {
        lastSyncedAt: syncedAt,
        lastBackupAt: syncedAt,
        lastRestoreAt: backupMeta?.lastRestoreAt || null,
        lastLocalBackupAt: backupMeta?.lastLocalBackupAt || null,
      };
      setBackupMeta(nextBackupMeta);
      await AsyncStorage.setItem(STORAGE_KEYS.BACKUP_META, JSON.stringify(nextBackupMeta));

      return {
        holdingsCount: payload.holdings.length,
        storesCount: payload.stores.length,
        typesCount: payload.types.length,
        backupUri: targetFile.uri,
        fileName: targetFile.name,
      };
    } finally {
      setBackupLoading(false);
    }
  }, [buildBackupPayloadAsync, backupMeta]);

  const importBackupAsync = useCallback(async (backupUri) => {
    setBackupLoading(true);
    try {
      const backupRaw = await FileSystem.readAsStringAsync(backupUri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsed = JSON.parse(backupRaw);
      return await restoreBackupPayloadAsync(parsed);
    } finally {
      setBackupLoading(false);
    }
  }, [restoreBackupPayloadAsync]);

  const addHolding = useCallback(async (holding) => {
    const newHolding = {
      ...holding,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    await saveHoldings([...holdings, newHolding]);
    return newHolding;
  }, [holdings, saveHoldings]);

  const updateHolding = useCallback(async (id, updates) => {
    const updated = holdings.map(h => h.id === id ? { ...h, ...updates } : h);
    await saveHoldings(updated);
  }, [holdings, saveHoldings]);

  const deleteHolding = useCallback(async (id) => {
    const updated = holdings.filter(h => h.id !== id);
    await saveHoldings(updated);
  }, [holdings, saveHoldings]);

  // A holding becomes "old jewellery" when it is included in the exchange
  // details of a newer holding. Keeping the relationship on the new holding
  // makes removing or editing an exchange automatically restore the old item.
  const getSoldHoldingIds = useCallback(() => {
    return new Set(
      holdings.flatMap(holding =>
        (holding.oldJewelleryExchanges || [])
          .map(exchange => exchange.holdingId)
          .filter(Boolean)
      )
    );
  }, [holdings]);

  const getOldJewellerySaleForHolding = useCallback((holdingId) => {
    for (const holding of holdings) {
      const exchange = (holding.oldJewelleryExchanges || [])
        .find(item => item.holdingId === holdingId);
      if (exchange) return { ...exchange, exchangedForHoldingId: holding.id, exchangedForName: holding.name };
    }
    return null;
  }, [holdings]);

  const calcOldJewelleryProfitLoss = useCallback((holding) => {
    const sale = getOldJewellerySaleForHolding(holding?.id);
    if (!sale || !holding) return null;

    const saleTotal = Number(sale.totalReceived) || 0;
    const totalCost = Number(holding.totalCostWithAll) || 0;
    const profitOnTotal = saleTotal - totalCost;
    return {
      sale,
      saleTotal,
      totalCost,
      profitOnTotal,
      profitPctOnTotal: totalCost > 0 ? (profitOnTotal / totalCost) * 100 : 0,
    };
  }, [getOldJewellerySaleForHolding]);

  // Get current rate for a given carat (already includes markup)
  const getRateForCarat = useCallback((carat) => {
    if (!liveRates) return null;
    switch (carat) {
      case '24K': return liveRates.rate24K;
      case '22K': return liveRates.rate22K;
      case '18K': return liveRates.rate18K;
      default: return liveRates.rate22K;
    }
  }, [liveRates]);

  // Calculate profit/loss for a holding
  const calcProfitLoss = useCallback((holding) => {
    const currentRate = getRateForCarat(holding.carat);
    if (!currentRate) return null;

    const currentValue = currentRate * holding.grams;
    const totalCost = holding.totalCostWithAll; // includes making + GST
    const pureGoldCost = holding.boughtGramRate * holding.grams; // just the gold cost

    const profitOnGold = currentValue - pureGoldCost;
    const profitOnTotal = currentValue - totalCost;
    const profitPctOnGold = (profitOnGold / pureGoldCost) * 100;
    const profitPctOnTotal = (profitOnTotal / totalCost) * 100;

    return {
      currentValue,
      totalCost,
      pureGoldCost,
      profitOnGold,
      profitOnTotal,
      profitPctOnGold,
      profitPctOnTotal,
    };
  }, [getRateForCarat]);

  // Calculate if gold beat inflation
  const calcInflationBeat = useCallback((holding) => {
    const purchaseDate = parseHoldingDate(holding.purchaseDate);
    if (!purchaseDate) return null;

    const now = new Date();
    const yearsHeld = (now - purchaseDate) / (365.25 * 24 * 60 * 60 * 1000);
    const purchaseYear = purchaseDate.getFullYear();

    // Calculate cumulative inflation since purchase
    let cumulativeInflation = 0;
    let yearsCount = 0;
    for (let y = purchaseYear; y <= now.getFullYear(); y++) {
      const rate = INDIA_INFLATION_DATA[y] || 5.0; // default 5% if unknown
      cumulativeInflation += rate;
      yearsCount++;
    }
    const avgAnnualInflation = yearsCount > 0 ? cumulativeInflation / yearsCount : 5.0;

    // Inflation adjusted value of investment
    const inflationMultiplier = Math.pow(1 + avgAnnualInflation / 100, yearsHeld);
    const inflationAdjustedCost = holding.totalCostWithAll * inflationMultiplier;

    const plResult = calcProfitLoss(holding);
    if (!plResult) return null;

    const beatInflation = plResult.currentValue > inflationAdjustedCost;
    const inflationReturn = (inflationMultiplier - 1) * 100;
    const goldReturn = plResult.profitPctOnTotal;

    return {
      yearsHeld: Math.round(yearsHeld * 10) / 10,
      avgAnnualInflation,
      inflationReturn,
      goldReturn,
      beatInflation,
      inflationAdjustedCost: Math.round(inflationAdjustedCost),
      surplus: Math.round(plResult.currentValue - inflationAdjustedCost),
    };
  }, [calcProfitLoss]);

  // Portfolio summary
  const portfolioSummary = useCallback(() => {
    if (!liveRates) return null;

    let totalInvested = 0;
    let totalCurrentValue = 0;
    let totalGrams = 0;

    const soldHoldingIds = getSoldHoldingIds();
    holdings.filter(h => !soldHoldingIds.has(h.id)).forEach(h => {
      const pl = calcProfitLoss(h);
      if (pl) {
        totalInvested += pl.totalCost;
        totalCurrentValue += pl.currentValue;
        totalGrams += h.grams;
      }
    });

    const totalProfit = totalCurrentValue - totalInvested;
    const totalProfitPct = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;

    return {
      totalInvested,
      totalCurrentValue,
      totalGrams,
      totalProfit,
      totalProfitPct,
    };
  }, [holdings, liveRates, calcProfitLoss, getSoldHoldingIds]);

  return (
    <GoldContext.Provider value={{
      holdings,
      stores,
      types,
      liveRates,
      rateHistory,
      rateLoading,
      rateError,
      backupLoading,
      backupMeta,
      lastFetched,
      addHolding,
      updateHolding,
      deleteHolding,
      addStore,
      updateStore,
      deleteStore,
      addType,
      updateType,
      deleteType,
      refreshRates,
      setManualRates,
      exportBackupAsync,
      exportBackupToDirectoryAsync,
      exportBackupToFileAsync,
      importBackupAsync,
      getRateForCarat,
      calcProfitLoss,
      calcOldJewelleryProfitLoss,
      calcInflationBeat,
      portfolioSummary,
      getSoldHoldingIds,
      getOldJewellerySaleForHolding,
      INDIA_INFLATION_DATA,
    }}>
      {children}
    </GoldContext.Provider>
  );
}

export function useGold() {
  const ctx = useContext(GoldContext);
  if (!ctx) throw new Error('useGold must be used inside GoldProvider');
  return ctx;
}
