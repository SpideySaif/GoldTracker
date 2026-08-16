import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatPercent, formatGrams } from '../utils/formatters';
import { formatHoldingDate, parseHoldingDate } from '../utils/holdingDates';

const FILTERS = ['All', '24K', '22K', '18K', 'Old jewellery'];
const SORT_OPTIONS = ['Date', 'Value', 'P&L%', 'Grams'];

function HoldingCard({ holding, onPress, calcProfitLoss, soldProfitLoss }) {
  const pl = soldProfitLoss || calcProfitLoss(holding);
  const isProfit = pl && pl.profitOnTotal >= 0;
  const isOldJewellery = !!soldProfitLoss;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.cardHeader}>
        <View style={styles.cardLeft}>
          <View style={styles.cardIcon}>
            <Text style={styles.cardIconText}>{holding.jewelryType === 'Coin' ? '◎' : '◆'}</Text>
          </View>
          <View>
            <Text style={styles.cardName}>{holding.name}</Text>
            <Text style={styles.cardMeta}>
              {holding.carat} · {formatGrams(holding.grams)} · {holding.jewelryType}
            </Text>
          </View>
        </View>
        {pl && (
          <View style={[styles.plBadge, isProfit ? styles.plBadgeProfit : styles.plBadgeLoss]}>
            <Text style={[styles.plBadgeText, { color: isProfit ? COLORS.success : COLORS.danger }]}>
              {isProfit ? '▲' : '▼'} {formatPercent(Math.abs(pl.profitPctOnTotal))}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardMetric}>
          <Text style={styles.cardMetricLabel}>Invested</Text>
          <Text style={styles.cardMetricValue}>{formatINR(holding.totalCostWithAll)}</Text>
        </View>
        <View style={styles.cardMetric}>
          <Text style={styles.cardMetricLabel}>{isOldJewellery ? 'Sale total' : 'Current'}</Text>
          <Text style={[styles.cardMetricValue, { color: COLORS.goldLight }]}>
            {pl ? formatINR(isOldJewellery ? pl.saleTotal : pl.currentValue) : '—'}
          </Text>
        </View>
        <View style={styles.cardMetric}>
          <Text style={styles.cardMetricLabel}>P&L</Text>
          <Text style={[styles.cardMetricValue, { color: isProfit ? COLORS.success : COLORS.danger }]}>
            {pl ? `${isProfit ? '+' : ''}${formatINR(pl.profitOnTotal)}` : '—'}
          </Text>
        </View>
      </View>

      <Text style={styles.cardDate}>
        {isOldJewellery
          ? `Sold ${formatHoldingDate(soldProfitLoss.sale.soldDate)} · linked to ${soldProfitLoss.sale.exchangedForName}`
          : `Purchased ${formatHoldingDate(holding.purchaseDate)}`}
      </Text>
    </TouchableOpacity>
  );
}

export default function PortfolioScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const {
    holdings, liveRates, rateLoading, refreshRates, calcProfitLoss,
    calcOldJewelleryProfitLoss, portfolioSummary, getSoldHoldingIds,
  } = useGold();

  const [filter, setFilter] = useState('All');
  const [sort, setSort] = useState('Date');

  const summary = portfolioSummary();

  const soldHoldingIds = getSoldHoldingIds();
  const activeHoldings = holdings.filter(holding => !soldHoldingIds.has(holding.id));
  let filtered = holdings.filter(holding => {
    if (filter === 'Old jewellery') return soldHoldingIds.has(holding.id);
    return !soldHoldingIds.has(holding.id) && (filter === 'All' || holding.carat === filter);
  });

  filtered = [...filtered].sort((a, b) => {
    const plA = soldHoldingIds.has(a.id) ? calcOldJewelleryProfitLoss(a) : calcProfitLoss(a);
    const plB = soldHoldingIds.has(b.id) ? calcOldJewelleryProfitLoss(b) : calcProfitLoss(b);
    switch (sort) {
      case 'Value': return (plB?.saleTotal || plB?.currentValue || 0) - (plA?.saleTotal || plA?.currentValue || 0);
      case 'P&L%': return (plB?.profitPctOnTotal || 0) - (plA?.profitPctOnTotal || 0);
      case 'Grams': return b.grams - a.grams;
      case 'Date': default:
        return (parseHoldingDate(soldHoldingIds.has(b.id) ? plB?.sale?.soldDate : b.purchaseDate)?.getTime() || 0)
          - (parseHoldingDate(soldHoldingIds.has(a.id) ? plA?.sale?.soldDate : a.purchaseDate)?.getTime() || 0);
    }
  });

  // Donut chart — simple text-based breakdown by type
  const typeBreakdown = {};
  activeHoldings.forEach(h => {
    const pl = calcProfitLoss(h);
    const val = pl?.currentValue || h.totalCostWithAll;
    typeBreakdown[h.jewelryType] = (typeBreakdown[h.jewelryType] || 0) + val;
  });

  const total = Object.values(typeBreakdown).reduce((a, b) => a + b, 0);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={rateLoading} onRefresh={refreshRates} tintColor={COLORS.gold} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>PORTFOLIO</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddHolding')}>
          <Text style={styles.addBtnText}>+ ADD</Text>
        </TouchableOpacity>
      </View>

      {/* Summary Bar */}
      {summary && (
        <View style={styles.summaryBar}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryItemLabel}>Total Value</Text>
            <Text style={styles.summaryItemValue}>{formatINR(summary.totalCurrentValue)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryItemLabel}>Invested</Text>
            <Text style={styles.summaryItemValue}>{formatINR(summary.totalInvested)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryItemLabel}>Return</Text>
            <Text style={[styles.summaryItemValue, { color: summary.totalProfit >= 0 ? COLORS.success : COLORS.danger }]}>
              {summary.totalProfit >= 0 ? '+' : ''}{formatPercent(summary.totalProfitPct)}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryItemLabel}>Gold</Text>
            <Text style={styles.summaryItemValue}>{formatGrams(summary.totalGrams)}</Text>
          </View>
        </View>
      )}

      {/* Composition */}
      {Object.keys(typeBreakdown).length > 0 && (
        <View style={styles.compositionCard}>
          <Text style={styles.cardSectionTitle}>PORTFOLIO COMPOSITION</Text>
          {Object.entries(typeBreakdown)
            .sort(([, a], [, b]) => b - a)
            .map(([type, val]) => (
              <View key={type} style={styles.compRow}>
                <Text style={styles.compLabel}>{type}</Text>
                <View style={styles.compBarBg}>
                  <View style={[styles.compBar, { width: `${(val / total) * 100}%` }]} />
                </View>
                <Text style={styles.compPct}>{Math.round((val / total) * 100)}%</Text>
                <Text style={styles.compValue}>{formatINR(val)}</Text>
              </View>
            ))}
        </View>
      )}

      {/* Filters */}
      <View style={styles.controlsRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterRow}>
            {FILTERS.map(f => (
              <TouchableOpacity
                key={f}
                style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
                onPress={() => setFilter(f)}
              >
                <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginLeft: 8 }}>
          <View style={styles.filterRow}>
            {SORT_OPTIONS.map(s => (
              <TouchableOpacity
                key={s}
                style={[styles.sortBtn, sort === s && styles.sortBtnActive]}
                onPress={() => setSort(s)}
              >
                <Text style={[styles.filterText, sort === s && { color: COLORS.gold }]}>
                  {sort === s ? '↓ ' : ''}{s}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Holdings */}
      {filtered.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>◇</Text>
          <Text style={styles.emptyText}>No holdings found</Text>
          <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('AddHolding')}>
            <Text style={styles.emptyBtnText}>Add Your First Gold</Text>
          </TouchableOpacity>
        </View>
      ) : (
        filtered.map(h => (
          <HoldingCard
            key={h.id}
            holding={h}
            calcProfitLoss={calcProfitLoss}
            soldProfitLoss={soldHoldingIds.has(h.id) ? calcOldJewelleryProfitLoss(h) : null}
            onPress={() => navigation.navigate('HoldingDetail', { holdingId: h.id })}
          />
        ))
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: 16 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 20,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.gold, letterSpacing: 3 },
  addBtn: {
    backgroundColor: COLORS.gold, borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  addBtnText: { color: '#000', fontWeight: '800', fontSize: 13, letterSpacing: 1 },

  summaryBar: {
    flexDirection: 'row', backgroundColor: COLORS.card,
    borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 12, marginBottom: 12, alignItems: 'center',
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryItemLabel: { fontSize: 10, color: COLORS.textSub, marginBottom: 2 },
  summaryItemValue: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  summaryDivider: { width: 1, height: 28, backgroundColor: COLORS.divider },

  compositionCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  cardSectionTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 12,
  },
  compRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  compLabel: { width: 70, fontSize: 12, color: COLORS.textSub },
  compBarBg: { flex: 1, height: 6, backgroundColor: COLORS.surface, borderRadius: 3 },
  compBar: { height: 6, backgroundColor: COLORS.gold, borderRadius: 3 },
  compPct: { width: 32, fontSize: 11, color: COLORS.gold, textAlign: 'right', fontWeight: '700' },
  compValue: { width: 72, fontSize: 11, color: COLORS.textSub, textAlign: 'right' },

  controlsRow: { flexDirection: 'row', marginBottom: 12, gap: 8 },
  filterRow: { flexDirection: 'row', gap: 6 },
  filterBtn: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: COLORS.card,
  },
  filterBtnActive: { borderColor: COLORS.gold, backgroundColor: '#1A1500' },
  sortBtn: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: COLORS.card,
  },
  sortBtnActive: { borderColor: COLORS.goldDark },
  filterText: { fontSize: 12, color: COLORS.textSub, fontWeight: '600' },
  filterTextActive: { color: COLORS.goldLight },

  card: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    marginBottom: 10, padding: 14,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  cardIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#1A1500', borderWidth: 1,
    borderColor: COLORS.goldDark, alignItems: 'center', justifyContent: 'center',
  },
  cardIconText: { fontSize: 16, color: COLORS.gold },
  cardName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  cardMeta: { fontSize: 11, color: COLORS.textSub, marginTop: 2 },
  plBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  plBadgeProfit: { backgroundColor: COLORS.successBg },
  plBadgeLoss: { backgroundColor: COLORS.dangerBg },
  plBadgeText: { fontSize: 12, fontWeight: '700' },
  cardBody: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: COLORS.divider, paddingTop: 10, marginBottom: 8,
  },
  cardMetric: {},
  cardMetricLabel: { fontSize: 10, color: COLORS.muted, marginBottom: 3 },
  cardMetricValue: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  cardDate: { fontSize: 11, color: COLORS.muted },

  emptyState: {
    alignItems: 'center', paddingVertical: 60,
  },
  emptyIcon: { fontSize: 40, color: COLORS.goldMuted, marginBottom: 16 },
  emptyText: { fontSize: 15, color: COLORS.textSub, marginBottom: 20 },
  emptyBtn: {
    backgroundColor: COLORS.gold, borderRadius: 10,
    paddingHorizontal: 20, paddingVertical: 12,
  },
  emptyBtnText: { color: '#000', fontWeight: '800', fontSize: 14 },
});
