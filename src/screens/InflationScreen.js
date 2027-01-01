import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatPercent } from '../utils/formatters';
import { MenuButton } from '../components/AppMenu';

function HoldingInflationCard({ holding, onPress, calcInflationBeat, calcProfitLoss }) {
  const result = calcInflationBeat(holding);
  const pl = calcProfitLoss(holding);

  if (!result || !pl) return null;

  const { beatInflation, goldReturn, inflationReturn, yearsHeld, surplus } = result;

  return (
    <TouchableOpacity
      style={[styles.holdingCard, { borderLeftWidth: 3, borderLeftColor: beatInflation ? COLORS.success : COLORS.danger }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={styles.holdingCardHeader}>
        <View>
          <Text style={styles.holdingName}>{holding.name}</Text>
          <Text style={styles.holdingMeta}>{holding.carat} · {holding.jewelryType} · {yearsHeld}yr held</Text>
        </View>
        <View style={[styles.verdict, { backgroundColor: beatInflation ? COLORS.successBg : COLORS.dangerBg }]}>
          <Text style={[styles.verdictText, { color: beatInflation ? COLORS.success : COLORS.danger }]}>
            {beatInflation ? '✓ BEATS' : '✗ LAGS'}
          </Text>
        </View>
      </View>

      <View style={styles.holdingBars}>
        {/* Gold return bar */}
        <View style={styles.barRow}>
          <Text style={styles.barLabel}>Gold Return</Text>
          <View style={styles.barBg}>
            <View style={[styles.barFill, {
              width: `${Math.min(Math.max(goldReturn, 0), 200) / 200 * 100}%`,
              backgroundColor: goldReturn >= 0 ? COLORS.gold : COLORS.danger,
            }]} />
          </View>
          <Text style={[styles.barValue, { color: goldReturn >= 0 ? COLORS.success : COLORS.danger }]}>
            {formatPercent(goldReturn)}
          </Text>
        </View>

        {/* Inflation bar */}
        <View style={styles.barRow}>
          <Text style={styles.barLabel}>Inflation</Text>
          <View style={styles.barBg}>
            <View style={[styles.barFill, {
              width: `${Math.min(inflationReturn, 200) / 200 * 100}%`,
              backgroundColor: COLORS.warning,
            }]} />
          </View>
          <Text style={[styles.barValue, { color: COLORS.warning }]}>
            {formatPercent(inflationReturn)}
          </Text>
        </View>
      </View>

      <Text style={[styles.surplusText, { color: beatInflation ? COLORS.success : COLORS.danger }]}>
        {beatInflation ? `+${formatINR(surplus)} surplus over inflation` : `${formatINR(Math.abs(surplus))} behind inflation`}
      </Text>
    </TouchableOpacity>
  );
}

export default function InflationScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [selectedFilter, setSelectedFilter] = useState(null);
  const {
    holdings, calcInflationBeat, calcProfitLoss, INDIA_INFLATION_DATA,
    liveRates, getSoldHoldingIds,
  } = useGold();

  const soldHoldingIds = getSoldHoldingIds();
  const activeHoldings = holdings.filter(holding => !soldHoldingIds.has(holding.id));

  const holdingsWithResult = activeHoldings
    .map(h => ({ h, result: calcInflationBeat(h) }))
    .filter(({ result }) => result !== null);

  const beaters = holdingsWithResult.filter(({ result }) => result.beatInflation).length;
  const laggers = holdingsWithResult.length - beaters;

  const filteredHoldings = holdingsWithResult
    .filter(({ result }) => (
      selectedFilter === 'beat'
        ? result.beatInflation
        : selectedFilter === 'lag'
          ? !result.beatInflation
          : true
    ))
    .map(({ h }) => h);

  const toggleFilter = filter => {
    setSelectedFilter(current => (current === filter ? null : filter));
  };

  // Use the same latest five available years for both the chart and the average.
  const recentInflationEntries = Object.entries(INDIA_INFLATION_DATA).slice(-5);
  const years = recentInflationEntries.map(([year]) => Number(year));
  const avgInflation = years.reduce((s, y) => s + INDIA_INFLATION_DATA[y], 0) / years.length;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <MenuButton />
          <Text style={styles.headerTitle}>INFLATION</Text>
        </View>
      </View>

      {/* India Inflation Context */}
      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>INDIA CPI INFLATION OVERVIEW</Text>
        <Text style={styles.infoText}>
          Gold is traditionally used as a hedge against inflation in India. Below we compare your gold returns against India's Consumer Price Index (CPI) inflation.
        </Text>
        <View style={styles.inflationGrid}>
          {recentInflationEntries.map(([year, rate]) => (
            <View key={year} style={styles.inflationCell}>
              <Text style={styles.inflationYear}>{year}</Text>
              <View style={styles.inflationBarMini}>
                <View style={[styles.inflationBarFill, { height: `${(rate / 10) * 100}%`, backgroundColor: rate > 5 ? COLORS.warning : COLORS.success }]} />
              </View>
              <Text style={[styles.inflationRate, { color: rate > 5 ? COLORS.warning : COLORS.success }]}>
                {rate}%
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.avgRow}>
          <Text style={styles.avgLabel}>5-Year Average CPI ({years[0]}–{years[years.length - 1]})</Text>
          <Text style={styles.avgValue}>{avgInflation.toFixed(1)}% p.a.</Text>
        </View>
      </View>

      {/* Summary */}
      {holdingsWithResult.length > 0 && (
        <View style={styles.summaryRow}>
          <TouchableOpacity
            style={[styles.summaryCard, { borderColor: COLORS.success }, selectedFilter === 'beat' && styles.summaryCardSelected]}
            onPress={() => toggleFilter('beat')}
            activeOpacity={0.75}
          >
            <Text style={[styles.summaryCardNum, { color: COLORS.success }]}>{beaters}</Text>
            <Text style={styles.summaryCardLabel}>Beat Inflation</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.summaryCard, { borderColor: COLORS.danger }, selectedFilter === 'lag' && styles.summaryCardSelected]}
            onPress={() => toggleFilter('lag')}
            activeOpacity={0.75}
          >
            <Text style={[styles.summaryCardNum, { color: COLORS.danger }]}>{laggers}</Text>
            <Text style={styles.summaryCardLabel}>Lag Inflation</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.summaryCard, { borderColor: COLORS.gold }, selectedFilter === null && styles.summaryCardSelected]}
            onPress={() => setSelectedFilter(null)}
            activeOpacity={0.75}
          >
            <Text style={[styles.summaryCardNum, { color: COLORS.gold }]}>{holdingsWithResult.length}</Text>
            <Text style={styles.summaryCardLabel}>Total Holdings</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Holdings Analysis */}
      <Text style={styles.listTitle}>
        {selectedFilter === 'beat' ? 'BEATING INFLATION' : selectedFilter === 'lag' ? 'LAGGING INFLATION' : 'HOLDINGS VS INFLATION'}
      </Text>

      {filteredHoldings.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>○</Text>
          <Text style={styles.emptyText}>
            {activeHoldings.length === 0 ? 'No current holdings to analyse' : 'No holdings match this filter'}
          </Text>
          {activeHoldings.length === 0 ? (
            <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('AddHolding')}>
              <Text style={styles.emptyBtnText}>Add Gold Holding</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        filteredHoldings.map(h => (
          <HoldingInflationCard
            key={h.id}
            holding={h}
            calcInflationBeat={calcInflationBeat}
            calcProfitLoss={calcProfitLoss}
            onPress={() => navigation.navigate('HoldingDetail', { holdingId: h.id })}
          />
        ))
      )}

      {/* How it works */}
      <View style={styles.howCard}>
        <Text style={styles.sectionTitle}>HOW THIS WORKS</Text>
        <Text style={styles.howText}>
          We calculate the inflation-adjusted value of your total investment (including making charges and GST) using India's official CPI data from the year of purchase to today.
          {'\n\n'}
          If your gold's current market value exceeds the inflation-adjusted cost, your investment has beaten inflation — meaning your purchasing power has grown in real terms.
          {'\n\n'}
          <Text style={{ color: COLORS.gold }}>Note:</Text> Gold is a long-term asset. Short-term fluctuations are normal. Most analysts recommend a 5–10 year horizon.
        </Text>
        <Text style={styles.disclaimer}>
          Data source: Reserve Bank of India CPI reports. Calculations are approximate and for informational purposes only.
        </Text>
      </View>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: 16 },

  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: 20 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.gold, letterSpacing: 3 },

  sectionTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 10,
  },

  infoCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  infoText: { fontSize: 13, color: COLORS.textSub, lineHeight: 19, marginBottom: 16 },
  inflationGrid: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  inflationCell: { alignItems: 'center', gap: 4 },
  inflationYear: { fontSize: 10, color: COLORS.muted },
  inflationBarMini: {
    width: 24, height: 48, backgroundColor: COLORS.surface,
    borderRadius: 4, overflow: 'hidden', justifyContent: 'flex-end',
  },
  inflationBarFill: { width: '100%', borderRadius: 4 },
  inflationRate: { fontSize: 11, fontWeight: '700' },
  avgRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: COLORS.divider, paddingTop: 10,
  },
  avgLabel: { fontSize: 13, color: COLORS.textSub },
  avgValue: { fontSize: 15, fontWeight: '700', color: COLORS.warning },

  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  summaryCard: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10,
    borderWidth: 1.5, padding: 12, alignItems: 'center',
  },
  summaryCardSelected: { backgroundColor: COLORS.surface, borderWidth: 2 },
  summaryCardNum: { fontSize: 24, fontWeight: '800' },
  summaryCardLabel: { fontSize: 11, color: COLORS.textSub, marginTop: 2, textAlign: 'center' },

  listTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 10,
  },

  holdingCard: {
    backgroundColor: COLORS.card, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 10,
  },
  holdingCardHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 14,
  },
  holdingName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  holdingMeta: { fontSize: 11, color: COLORS.textSub, marginTop: 3 },
  verdict: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  verdictText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  holdingBars: { gap: 10, marginBottom: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 80, fontSize: 11, color: COLORS.textSub },
  barBg: { flex: 1, height: 6, backgroundColor: COLORS.surface, borderRadius: 3 },
  barFill: { height: 6, borderRadius: 3 },
  barValue: { width: 50, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  surplusText: { fontSize: 12, fontWeight: '600' },

  emptyState: {
    alignItems: 'center', paddingVertical: 48,
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 12,
  },
  emptyIcon: { fontSize: 36, color: COLORS.goldMuted, marginBottom: 12 },
  emptyText: { fontSize: 14, color: COLORS.textSub, marginBottom: 20 },
  emptyBtn: {
    backgroundColor: COLORS.gold, borderRadius: 10,
    paddingHorizontal: 20, paddingVertical: 10,
  },
  emptyBtnText: { color: '#000', fontWeight: '800', fontSize: 13 },

  howCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  howText: { fontSize: 13, color: COLORS.textSub, lineHeight: 20, marginBottom: 12 },
  disclaimer: { fontSize: 11, color: COLORS.muted, lineHeight: 16, fontStyle: 'italic' },
});
