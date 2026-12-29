import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, RefreshControl, Modal, Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatPercent, formatGrams } from '../utils/formatters';
import { formatHoldingDate, parseHoldingDate } from '../utils/holdingDates';
import { MenuButton } from '../components/AppMenu';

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
    holdings, stores, types, liveRates, rateLoading, refreshRates, calcProfitLoss,
    calcOldJewelleryProfitLoss, portfolioSummary, getSoldHoldingIds,
  } = useGold();

  const [filter, setFilter] = useState('All');
  const [sort, setSort] = useState('Date');
  const [typeFilter, setTypeFilter] = useState('All');
  const [typeMenuVisible, setTypeMenuVisible] = useState(false);
  const [storeFilter, setStoreFilter] = useState('All');
  const [storeMenuVisible, setStoreMenuVisible] = useState(false);

  const summary = portfolioSummary();

  const soldHoldingIds = getSoldHoldingIds();
  const activeHoldings = holdings.filter(holding => !soldHoldingIds.has(holding.id));
  const selectedStoreName = stores.find(store => store.id === storeFilter)?.name || 'All';
  let filtered = holdings.filter(holding => {
    const matchesType = typeFilter === 'All' || holding.jewelryType === typeFilter;
    const matchesStore = storeFilter === 'All' || holding.storeId === storeFilter;
    if (filter === 'Old jewellery') return soldHoldingIds.has(holding.id) && matchesType && matchesStore;
    return !soldHoldingIds.has(holding.id) && (filter === 'All' || holding.carat === filter) && matchesType && matchesStore;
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
        <View style={styles.headerLeft}>
          <MenuButton />
          <Text style={styles.headerTitle}>PORTFOLIO</Text>
        </View>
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
            <TouchableOpacity style={styles.typeDropdown} onPress={() => setTypeMenuVisible(true)}>
              <Text style={styles.typeDropdownText}>Type: {typeFilter}</Text>
              <Text style={styles.typeDropdownArrow}>▾</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.typeDropdown} onPress={() => setStoreMenuVisible(true)}>
              <Text style={styles.typeDropdownText}>Store: {selectedStoreName}</Text>
              <Text style={styles.typeDropdownArrow}>▾</Text>
            </TouchableOpacity>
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

      <Modal
        visible={typeMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTypeMenuVisible(false)}
      >
        <Pressable style={styles.typeModalBackdrop} onPress={() => setTypeMenuVisible(false)}>
          <Pressable style={styles.typeModalCard} onPress={() => {}}>
            <Text style={styles.typeModalTitle}>FILTER BY TYPE</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {['All', ...types.map(type => type.name)].map(type => (
                <TouchableOpacity
                  key={type}
                  style={[styles.typeModalOption, typeFilter === type && styles.typeModalOptionActive]}
                  onPress={() => {
                    setTypeFilter(type);
                    setTypeMenuVisible(false);
                  }}
                >
                  <Text style={[styles.typeModalOptionText, typeFilter === type && styles.typeModalOptionTextActive]}>
                    {type}
                  </Text>
                  {typeFilter === type ? <Text style={styles.typeModalSelected}>✓</Text> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={storeMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setStoreMenuVisible(false)}
      >
        <Pressable style={styles.typeModalBackdrop} onPress={() => setStoreMenuVisible(false)}>
          <Pressable style={styles.typeModalCard} onPress={() => {}}>
            <Text style={styles.typeModalTitle}>FILTER BY STORE</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.typeModalOption, storeFilter === 'All' && styles.typeModalOptionActive]}
                onPress={() => { setStoreFilter('All'); setStoreMenuVisible(false); }}
              >
                <Text style={[styles.typeModalOptionText, storeFilter === 'All' && styles.typeModalOptionTextActive]}>All</Text>
                {storeFilter === 'All' ? <Text style={styles.typeModalSelected}>✓</Text> : null}
              </TouchableOpacity>
              {stores.map(store => (
                <TouchableOpacity
                  key={store.id}
                  style={[styles.typeModalOption, storeFilter === store.id && styles.typeModalOptionActive]}
                  onPress={() => { setStoreFilter(store.id); setStoreMenuVisible(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.typeModalOptionText, storeFilter === store.id && styles.typeModalOptionTextActive]}>{store.name}</Text>
                    {store.address ? <Text style={styles.storeOptionAddress}>{store.address}</Text> : null}
                  </View>
                  {storeFilter === store.id ? <Text style={styles.typeModalSelected}>✓</Text> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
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
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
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
  typeDropdown: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minWidth: 110, backgroundColor: COLORS.card, borderWidth: 1,
    borderColor: COLORS.cardBorder, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7,
  },
  typeDropdownText: { color: COLORS.text, fontSize: 12, fontWeight: '600' },
  typeDropdownArrow: { color: COLORS.gold, fontSize: 14, marginLeft: 16 },
  typeModalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 28,
  },
  typeModalCard: {
    width: '100%', maxHeight: '70%', backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.goldDark, padding: 14,
  },
  typeModalTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
  typeModalOption: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.divider,
  },
  typeModalOptionActive: { backgroundColor: '#1A1500', marginHorizontal: -6, paddingHorizontal: 6 },
  typeModalOptionText: { color: COLORS.textSub, fontSize: 14, fontWeight: '600' },
  typeModalOptionTextActive: { color: COLORS.goldLight },
  typeModalSelected: { color: COLORS.gold, fontSize: 15, fontWeight: '800' },
  storeOptionAddress: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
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
