import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseHoldingDate } from '../utils/holdingDates';

const GoldContext = createContext(null);

const STORAGE_KEYS = {
  HOLDINGS: '@gold_holdings',
  RATE_CACHE: '@gold_rate_cache',
  RATE_HISTORY: '@gold_rate_history',
  SETTINGS: '@gold_settings',
};

// India CPI Inflation data (annual %) - RBI sourced approximations
const INDIA_INFLATION_DATA = {
  2015: 4.9, 2016: 4.5, 2017: 3.6, 2018: 3.4,
  2019: 4.8, 2020: 6.2, 2021: 5.5, 2022: 6.7,
  2023: 5.4, 2024: 4.8, 2025: 4.5,
};

// Apply 8% markup to the price
const applyMarkup = (price) => {
  return Math.round(price * 1.08); // Add 8% and round to nearest integer
};

// Fetch gold price from multiple free APIs (INR/gram for 22K and 24K)
async function fetchLiveGoldRate() {
  // GoldAPI.io free tier — returns USD/troy oz
  // We'll use metals-api or goldprice.org scrape-friendly endpoint
  // Using metals.live which has CORS-friendly free data
  const endpoints = [
    {
      url: 'https://api.metals.live/v1/spot/gold',
      parse: (data) => {
        // Returns USD per troy oz
        const usdPerOz = data[0]?.price || data?.price;
        if (!usdPerOz) throw new Error('No data');
        return usdPerOz;
      }
    },
    {
      url: 'https://api.frankfurter.app/latest?from=USD&to=INR',
      parse: null, // Used for USD→INR conversion
    }
  ];

  try {
    // Fetch gold in USD and USD/INR rate simultaneously
    const [goldRes, fxRes] = await Promise.all([
      fetch('https://api.metals.live/v1/spot/gold', { 
        headers: { 'Accept': 'application/json' }
      }),
      fetch('https://api.frankfurter.app/latest?from=USD&to=INR')
    ]);

    const goldData = await goldRes.json();
    const fxData = await fxRes.json();

    const usdPerTroyOz = Array.isArray(goldData) ? goldData[0]?.price : goldData?.price;
    const usdToInr = fxData?.rates?.INR;

    if (!usdPerTroyOz || !usdToInr) throw new Error('Invalid data');

    const troyOzToGram = 31.1035;
    const inrPerGram24K = (usdPerTroyOz * usdToInr) / troyOzToGram;
    // 22K = 24K * (22/24)
    const inrPerGram22K = inrPerGram24K * (22 / 24);
    // 18K
    const inrPerGram18K = inrPerGram24K * (18 / 24);

    return {
      rate24K: applyMarkup(inrPerGram24K),
      rate22K: applyMarkup(inrPerGram22K),
      rate18K: applyMarkup(inrPerGram18K),
      usdPerOz: Math.round(usdPerTroyOz),
      usdToInr: Math.round(usdToInr * 100) / 100,
      timestamp: new Date().toISOString(),
      source: 'metals.live + frankfurter.app',
      markupPercentage: 8, // Add markup info
    };
  } catch (err) {
    // Fallback: try goldprice.org
    try {
      const res = await fetch('https://data-asg.goldprice.org/dbXRates/INR');
      const data = await res.json();
      const inrPerOz = data?.items?.[0]?.xauPrice;
      if (!inrPerOz) throw new Error('No fallback data');
      const troyOzToGram = 31.1035;
      const rate24K = Math.round(inrPerOz / troyOzToGram);
      return {
        rate24K: applyMarkup(rate24K),
        rate22K: applyMarkup(Math.round(rate24K * 22 / 24)),
        rate18K: applyMarkup(Math.round(rate24K * 18 / 24)),
        usdPerOz: null,
        usdToInr: null,
        timestamp: new Date().toISOString(),
        source: 'goldprice.org',
        markupPercentage: 8, // Add markup info
      };
    } catch (fallbackErr) {
      throw new Error('All rate sources failed');
    }
  }
}

export function GoldProvider({ children }) {
  const [holdings, setHoldings] = useState([]);
  const [liveRates, setLiveRates] = useState(null);
  const [rateHistory, setRateHistory] = useState([]);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateError, setRateError] = useState(null);
  const [lastFetched, setLastFetched] = useState(null);

  // Load all data from storage on mount
  useEffect(() => {
    loadStoredData();
  }, []);

  async function loadStoredData() {
    try {
      const [holdingsRaw, rateRaw, historyRaw] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.HOLDINGS),
        AsyncStorage.getItem(STORAGE_KEYS.RATE_CACHE),
        AsyncStorage.getItem(STORAGE_KEYS.RATE_HISTORY),
      ]);

      if (holdingsRaw) setHoldings(JSON.parse(holdingsRaw));
      if (rateRaw) {
        const cached = JSON.parse(rateRaw);
        setLiveRates(cached);
        setLastFetched(new Date(cached.timestamp));
      }
      if (historyRaw) setRateHistory(JSON.parse(historyRaw));
    } catch (e) {
      console.warn('Storage load error:', e);
    }

    // Fetch fresh rates
    refreshRates();
  }

  const refreshRates = useCallback(async () => {
    // Don't re-fetch if fetched within 15 mins
    if (lastFetched && (Date.now() - lastFetched.getTime()) < 15 * 60 * 1000) {
      return;
    }

    setRateLoading(true);
    setRateError(null);
    try {
      const rates = await fetchLiveGoldRate();
      setLiveRates(rates);
      setLastFetched(new Date());

      // Save cache
      await AsyncStorage.setItem(STORAGE_KEYS.RATE_CACHE, JSON.stringify(rates));

      // Save to history (one per day)
      const today = new Date().toISOString().split('T')[0];
      setRateHistory(prev => {
        const updated = prev.filter(h => h.date !== today);
        const newHistory = [...updated, { date: today, rate24K: rates.rate24K, rate22K: rates.rate22K }]
          .slice(-90); // keep 90 days
        AsyncStorage.setItem(STORAGE_KEYS.RATE_HISTORY, JSON.stringify(newHistory));
        return newHistory;
      });
    } catch (err) {
      setRateError(err.message);
    } finally {
      setRateLoading(false);
    }
  }, [lastFetched]);

  // Save holdings whenever they change
  const saveHoldings = useCallback(async (updated) => {
    setHoldings(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.HOLDINGS, JSON.stringify(updated));
  }, []);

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

    holdings.forEach(h => {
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
  }, [holdings, liveRates, calcProfitLoss]);

  return (
    <GoldContext.Provider value={{
      holdings,
      liveRates,
      rateHistory,
      rateLoading,
      rateError,
      lastFetched,
      addHolding,
      updateHolding,
      deleteHolding,
      refreshRates,
      getRateForCarat,
      calcProfitLoss,
      calcInflationBeat,
      portfolioSummary,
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
