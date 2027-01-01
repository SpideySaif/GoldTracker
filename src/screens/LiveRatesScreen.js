import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, Alert,
  StyleSheet, RefreshControl, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, timeAgo } from '../utils/formatters';
import { MenuButton } from '../components/AppMenu';

const { width } = Dimensions.get('window');
const CHART_WIDTH = width - 64;
const CHART_HEIGHT = 140;

// Simple SVG-free sparkline drawn with Views
function MiniChart({ data, color = COLORS.gold }) {
  if (!data || data.length < 2) {
    return (
      <View style={[styles.chartPlaceholder, { height: CHART_HEIGHT }]}>
        <Text style={styles.chartPlaceholderText}>Not enough data yet. Pull to refresh daily to build history.</Text>
      </View>
    );
  }

  const values = data.map(d => d.rate24K);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const rawRange = max - min;
  // Keep small daily movements from filling the entire chart height.
  // The scale has at least a 4% window around the average rate, plus a little
  // breathing room around larger movements.
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const padding = Math.max(rawRange * 0.2, Math.abs(average) * 0.02, 1);
  const chartMin = Math.max(0, min - padding);
  const chartMax = max + padding;
  const range = chartMax - chartMin || 1;

  const points = values.map((v, i) => ({
    x: (i / (values.length - 1)) * CHART_WIDTH,
    y: CHART_HEIGHT - ((v - chartMin) / range) * CHART_HEIGHT,
  }));

  return (
    <View style={[styles.chartContainer, { width: CHART_WIDTH, height: CHART_HEIGHT }]}>
      {/* Y-axis labels */}
      <Text style={[styles.chartLabel, { position: 'absolute', top: 0, right: 0 }]}>
        {formatINR(chartMax)}
      </Text>
      <Text style={[styles.chartLabel, { position: 'absolute', bottom: 0, right: 0 }]}>
        {formatINR(chartMin)}
      </Text>

      {/* Bars */}
      {points.map((p, i) => {
        const barHeight = ((values[i] - chartMin) / range) * CHART_HEIGHT;
        const isLast = i === points.length - 1;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              bottom: 0,
              left: p.x - 3,
              width: 5,
              height: barHeight || 2,
              backgroundColor: isLast ? COLORS.goldLight : COLORS.goldDark,
              borderRadius: 2,
              opacity: isLast ? 1 : 0.6,
            }}
          />
        );
      })}

      {/* Trend line using positioned views connecting dots */}
      {points.slice(0, -1).map((p, i) => {
        const next = points[i + 1];
        const dx = next.x - p.x;
        const dy = next.y - p.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        return (
          <View
            key={`line-${i}`}
            style={{
              position: 'absolute',
              left: p.x,
              top: p.y,
              width: len,
              height: 1.5,
              backgroundColor: color,
              opacity: 0.5,
              transform: [{ rotate: `${angle}deg` }],
              transformOrigin: 'left center',
            }}
          />
        );
      })}

      {/* Last dot */}
      {points.length > 0 && (
        <View
          style={{
            position: 'absolute',
            left: points[points.length - 1].x - 4,
            top: points[points.length - 1].y - 4,
            width: 8, height: 8, borderRadius: 4,
            backgroundColor: COLORS.goldLight,
            borderWidth: 2, borderColor: COLORS.bg,
          }}
        />
      )}
    </View>
  );
}

function RateDetailCard({ liveRates }) {
  if (!liveRates) return null;

  const carats = [
    { label: '24 Karat (Pure Gold)', key: 'rate24K', purity: '99.9%' },
    { label: '22 Karat (Hallmark)', key: 'rate22K', purity: '91.6%' },
    { label: '18 Karat', key: 'rate18K', purity: '75.0%' },
  ];

  return (
    <View style={styles.rateDetailCard}>
      <Text style={styles.sectionTitle}>GOLD RATES · INDIA (per gram)</Text>
      {carats.map((c, i) => (
        <View key={c.key} style={[styles.rateDetailRow, i < carats.length - 1 && styles.borderBottom]}>
          <View>
            <Text style={styles.rateDetailName}>{c.label}</Text>
            <Text style={styles.rateDetailPurity}>Purity {c.purity}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.rateDetailValue}>{formatINR(liveRates[c.key])}</Text>
            <Text style={styles.rateDetailUnit}>/ gram</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function WeightConverter({ liveRates }) {
  const [grams, setGrams] = useState('10');

  const weights = [1, 2, 5, 8, 10, 20, 50, 100];

  if (!liveRates) return null;

  return (
    <View style={styles.converterCard}>
      <Text style={styles.sectionTitle}>QUICK VALUE CALCULATOR</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.weightRow}>
          {weights.map(w => (
            <TouchableOpacity
              key={w}
              style={[styles.weightBtn, grams === w.toString() && styles.weightBtnActive]}
              onPress={() => setGrams(w.toString())}
            >
              <Text style={[styles.weightBtnText, grams === w.toString() && styles.weightBtnTextActive]}>
                {w}g
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View style={styles.calcResults}>
        {[
          { label: '24K', rate: liveRates.rate24K },
          { label: '22K', rate: liveRates.rate22K },
          { label: '18K', rate: liveRates.rate18K },
        ].map(c => (
          <View key={c.label} style={styles.calcRow}>
            <Text style={styles.calcLabel}>{grams}g of {c.label}</Text>
            <Text style={styles.calcValue}>{formatINR(parseFloat(grams) * c.rate)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ManualRateEditor({ liveRates, onSave }) {
  const [isOpen, setIsOpen] = useState(false);
  const [rate24K, setRate24K] = useState('');
  const [rate22K, setRate22K] = useState('');
  const [rate18K, setRate18K] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRate24K(liveRates?.rate24K?.toString() || '');
    setRate22K(liveRates?.rate22K?.toString() || '');
    setRate18K(liveRates?.rate18K?.toString() || '');
  }, [isOpen, liveRates]);

  const save = async () => {
    try {
      await onSave({ rate24K, rate22K, rate18K });
      setIsOpen(false);
    } catch (error) {
      Alert.alert('Invalid rates', error.message || 'Enter valid rates for all three carats.');
    }
  };

  return (
    <View style={styles.manualRateCard}>
      <View style={styles.manualRateHeader}>
        <View>
          <Text style={styles.sectionTitle}>MANUAL TODAY'S RATES</Text>
          <Text style={styles.manualRateHint}>Use this if the live-rate service is unavailable.</Text>
        </View>
        <TouchableOpacity style={styles.manualRateToggle} onPress={() => setIsOpen(open => !open)}>
          <Text style={styles.manualRateToggleText}>{isOpen ? 'CANCEL' : 'ADD RATES'}</Text>
        </TouchableOpacity>
      </View>
      {isOpen ? (
        <>
          {[
            { label: '24K rate / gram', value: rate24K, setValue: setRate24K },
            { label: '22K rate / gram', value: rate22K, setValue: setRate22K },
            { label: '18K rate / gram', value: rate18K, setValue: setRate18K },
          ].map(field => (
            <View style={styles.manualRateInputRow} key={field.label}>
              <Text style={styles.manualRateLabel}>{field.label}</Text>
              <View style={styles.manualRateInputWrap}>
                <Text style={styles.manualRateCurrency}>₹</Text>
                <TextInput
                  style={styles.manualRateInput}
                  value={field.value}
                  onChangeText={field.setValue}
                  placeholder="0"
                  placeholderTextColor={COLORS.muted}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          ))}
          <TouchableOpacity style={styles.manualRateSaveBtn} onPress={save}>
            <Text style={styles.manualRateSaveText}>SAVE TODAY'S RATES</Text>
          </TouchableOpacity>
        </>
      ) : null}
    </View>
  );
}

export default function LiveRatesScreen() {
  const insets = useSafeAreaInsets();
  const { liveRates, rateHistory, rateLoading, rateError, refreshRates, lastFetched, setManualRates } = useGold();
  const [chartDays, setChartDays] = useState(30);

  const chartData = rateHistory.slice(-chartDays);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={rateLoading} onRefresh={refreshRates} tintColor={COLORS.gold} />
      }
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <MenuButton />
          <Text style={styles.headerTitle}>LIVE RATES</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={refreshRates}>
          <Text style={styles.refreshText}>↻ REFRESH</Text>
        </TouchableOpacity>
      </View>

      {/* Big Current Rate */}
      <View style={styles.heroRate}>
        <Text style={styles.heroLabel}>24K GOLD · PER GRAM</Text>
        <Text style={styles.heroValue}>
          {liveRates ? formatINR(liveRates.rate24K) : rateLoading ? 'Fetching...' : '—'}
        </Text>
        {lastFetched && (
          <Text style={styles.heroTimestamp}>
            Last updated {timeAgo(lastFetched)}
          </Text>
        )}
        {rateError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>⚠ {rateError}</Text>
            <Text style={styles.errorSub}>Showing last cached rate. Pull to retry.</Text>
          </View>
        )}
      </View>

      {/* Price History Chart */}
      <View style={styles.chartCard}>
        <View style={styles.chartHeaderRow}>
          <View style={styles.chartHeaderText}>
            <Text style={styles.sectionTitle}>{chartDays}-DAY PRICE HISTORY</Text>
            <Text style={styles.chartSubtitle}>Rates recorded when you open the app</Text>
          </View>
          <View style={styles.chartFilters}>
            {[30, 60, 90].map(days => (
              <TouchableOpacity
                key={days}
                style={[styles.chartFilterBtn, chartDays === days && styles.chartFilterBtnActive]}
                onPress={() => setChartDays(days)}
                activeOpacity={0.75}
              >
                <Text style={[styles.chartFilterText, chartDays === days && styles.chartFilterTextActive]}>
                  {days}D
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <View style={{ paddingHorizontal: 8, paddingTop: 8 }}>
          <MiniChart data={chartData} />
        </View>
        {chartData.length > 0 && (
          <View style={styles.chartFooter}>
            <Text style={styles.chartFooterText}>
              {chartData[0]?.date} → {chartData[chartData.length - 1]?.date}
            </Text>
            {chartData.length > 1 && (() => {
              const change = chartData[chartData.length - 1].rate24K - chartData[0].rate24K;
              const pct = (change / chartData[0].rate24K) * 100;
              return (
                <Text style={[styles.chartFooterChange, { color: change >= 0 ? COLORS.success : COLORS.danger }]}>
                  {change >= 0 ? '▲' : '▼'} {formatINR(Math.abs(change))} ({Math.abs(pct).toFixed(1)}%)
                </Text>
              );
            })()}
          </View>
        )}
      </View>

      <RateDetailCard liveRates={liveRates} />
      <ManualRateEditor liveRates={liveRates} onSave={setManualRates} />
      <WeightConverter liveRates={liveRates} />

      {/* International */}
      {liveRates?.usdPerOz && (
        <View style={styles.intlCard}>
          <Text style={styles.sectionTitle}>INTERNATIONAL</Text>
          <View style={styles.intlRow}>
            <Text style={styles.intlLabel}>Gold (USD/troy oz)</Text>
            <Text style={styles.intlValue}>${liveRates.usdPerOz}</Text>
          </View>
          <View style={styles.intlRow}>
            <Text style={styles.intlLabel}>USD/INR Rate</Text>
            <Text style={styles.intlValue}>₹{liveRates.usdToInr}</Text>
          </View>
        </View>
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
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.gold, letterSpacing: 3 },
  refreshBtn: {
    borderWidth: 1, borderColor: COLORS.goldMuted,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8,
  },
  refreshText: { color: COLORS.goldLight, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },

  heroRate: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.goldDark,
    padding: 24, marginBottom: 12, alignItems: 'center',
  },
  heroLabel: {
    fontSize: 11, color: COLORS.gold, fontWeight: '700',
    letterSpacing: 2, marginBottom: 8,
  },
  heroValue: { fontSize: 42, fontWeight: '900', color: COLORS.goldLight, marginBottom: 4 },
  heroTimestamp: { fontSize: 12, color: COLORS.textSub },
  heroSource: { fontSize: 11, color: COLORS.muted, marginTop: 4 },
  errorBanner: {
    backgroundColor: COLORS.warningBg, borderRadius: 8,
    padding: 10, marginTop: 12, alignItems: 'center',
  },
  errorText: { color: COLORS.warning, fontSize: 13, fontWeight: '700' },
  errorSub: { color: COLORS.textSub, fontSize: 11, marginTop: 2 },

  manualRateCard: {
    backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.cardBorder, padding: 14, marginBottom: 12,
  },
  manualRateHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  manualRateHint: { color: COLORS.textSub, fontSize: 11, marginTop: 3 },
  manualRateToggle: { borderWidth: 1, borderColor: COLORS.goldMuted, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  manualRateToggleText: { color: COLORS.goldLight, fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  manualRateInputRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  manualRateLabel: { color: COLORS.textSub, fontSize: 13 },
  manualRateInputWrap: { flexDirection: 'row', alignItems: 'center', width: 130, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.cardBorder, borderRadius: 8, paddingHorizontal: 10 },
  manualRateCurrency: { color: COLORS.gold, fontSize: 14 },
  manualRateInput: { flex: 1, color: COLORS.text, fontSize: 14, paddingVertical: 8, paddingLeft: 6, textAlign: 'right' },
  manualRateSaveBtn: { backgroundColor: COLORS.gold, borderRadius: 8, alignItems: 'center', paddingVertical: 10, marginTop: 16 },
  manualRateSaveText: { color: '#000', fontSize: 12, fontWeight: '800', letterSpacing: 0.7 },

  chartCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 4,
  },
  chartSubtitle: { fontSize: 11, color: COLORS.muted, marginBottom: 4 },
  chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  chartHeaderText: { flex: 1 },
  chartFilters: { flexDirection: 'row', gap: 4, marginLeft: 8 },
  chartFilterBtn: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 6, paddingHorizontal: 7, paddingVertical: 5,
    backgroundColor: COLORS.surface,
  },
  chartFilterBtnActive: { borderColor: COLORS.gold, backgroundColor: '#1A1500' },
  chartFilterText: { color: COLORS.textSub, fontSize: 10, fontWeight: '700' },
  chartFilterTextActive: { color: COLORS.goldLight },
  chartContainer: { position: 'relative', overflow: 'hidden' },
  chartPlaceholder: {
    borderRadius: 8, borderWidth: 1, borderColor: COLORS.divider,
    alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed',
  },
  chartPlaceholderText: {
    color: COLORS.muted, fontSize: 12, textAlign: 'center',
    paddingHorizontal: 20, lineHeight: 18,
  },
  chartLabel: { fontSize: 10, color: COLORS.muted },
  chartFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.divider },
  chartFooterText: { fontSize: 11, color: COLORS.muted },
  chartFooterChange: { fontSize: 11, fontWeight: '700' },

  rateDetailCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  rateDetailRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 12,
  },
  borderBottom: { borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  rateDetailName: { fontSize: 14, color: COLORS.text, fontWeight: '600' },
  rateDetailPurity: { fontSize: 11, color: COLORS.textSub, marginTop: 2 },
  rateDetailValue: { fontSize: 18, fontWeight: '800', color: COLORS.goldLight },
  rateDetailUnit: { fontSize: 11, color: COLORS.muted },

  converterCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  weightRow: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  weightBtn: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: COLORS.surface,
  },
  weightBtnActive: { borderColor: COLORS.gold, backgroundColor: '#1A1500' },
  weightBtnText: { fontSize: 12, color: COLORS.textSub, fontWeight: '600' },
  weightBtnTextActive: { color: COLORS.goldLight },
  calcResults: { marginTop: 8 },
  calcRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.divider,
  },
  calcLabel: { fontSize: 13, color: COLORS.textSub },
  calcValue: { fontSize: 14, fontWeight: '700', color: COLORS.text },

  intlCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 14, marginBottom: 12,
  },
  intlRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: COLORS.divider,
  },
  intlLabel: { fontSize: 13, color: COLORS.textSub },
  intlValue: { fontSize: 15, fontWeight: '700', color: COLORS.text },
});
