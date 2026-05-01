import React, { useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, RefreshControl, Dimensions, Alert,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatPercent, formatGrams, timeAgo } from '../utils/formatters';

const { width } = Dimensions.get('window');

function GoldRateCard({ liveRates, rateLoading, rateError, lastFetched, onRefresh }) {
  return (
    <View style={styles.rateCard}>
      <View style={styles.rateCardHeader}>
        <Text style={styles.rateCardTitle}>LIVE GOLD RATE · INDIA</Text>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>{rateLoading ? '⟳' : '↻'} REFRESH</Text>
        </TouchableOpacity>
      </View>

      {rateError ? (
        <Text style={styles.errorText}>⚠ {rateError}. Showing cached data.</Text>
      ) : null}

      <View style={styles.rateGrid}>
        {[
          { label: '24K', key: 'rate24K', prime: true },
          { label: '22K', key: 'rate22K' },
          { label: '18K', key: 'rate18K' },
        ].map(({ label, key, prime }) => (
          <View key={label} style={[styles.rateItem, prime && styles.rateItemPrime]}>
            <Text style={[styles.rateLabel, prime && styles.rateLabelPrime]}>{label}</Text>
            <Text style={[styles.rateValue, prime && styles.rateValuePrime]}>
              {rateLoading ? '---' : liveRates ? formatINR(liveRates[key]) : '---'}
            </Text>
            <Text style={styles.rateUnit}>/ gram</Text>
          </View>
        ))}
      </View>

      {lastFetched && (
        <Text style={styles.rateTimestamp}>
          Updated {timeAgo(lastFetched)}
          {liveRates?.source ? ` · ${liveRates.source}` : ''}
        </Text>
      )}

      {liveRates?.usdPerOz && (
        <Text style={styles.rateExtra}>
          Gold: ${liveRates.usdPerOz}/oz · USD/INR: ₹{liveRates.usdToInr}
        </Text>
      )}
    </View>
  );
}

function PortfolioSummaryCard({ summary }) {
  if (!summary) return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyIcon}>◇</Text>
      <Text style={styles.emptyTitle}>No Holdings Yet</Text>
      <Text style={styles.emptySubtitle}>Add your gold to start tracking</Text>
    </View>
  );

  const isProfit = summary.totalProfit >= 0;

  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>PORTFOLIO VALUE</Text>
      <Text style={styles.summaryValue}>{formatINR(summary.totalCurrentValue)}</Text>

      <View style={styles.summaryRow}>
        <View style={styles.summaryMetric}>
          <Text style={styles.metricLabel}>Invested</Text>
          <Text style={styles.metricValue}>{formatINR(summary.totalInvested)}</Text>
        </View>
        <View style={styles.summaryMetric}>
          <Text style={styles.metricLabel}>Gold Held</Text>
          <Text style={styles.metricValue}>{formatGrams(summary.totalGrams)}</Text>
        </View>
        <View style={[styles.summaryMetric, { alignItems: 'flex-end' }]}>
          <Text style={styles.metricLabel}>Return</Text>
          <View style={[styles.badge, isProfit ? styles.badgeSuccess : styles.badgeDanger]}>
            <Text style={[styles.badgeText, { color: isProfit ? COLORS.success : COLORS.danger }]}>
              {isProfit ? '▲' : '▼'} {formatPercent(Math.abs(summary.totalProfitPct))}
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.plRow, { backgroundColor: isProfit ? COLORS.successBg : COLORS.dangerBg }]}>
        <Text style={{ color: COLORS.textSub, fontSize: 13 }}>Total P&L</Text>
        <Text style={{ color: isProfit ? COLORS.success : COLORS.danger, fontSize: 16, fontWeight: '700' }}>
          {isProfit ? '+' : ''}{formatINR(summary.totalProfit)}
        </Text>
      </View>
    </View>
  );
}

function HoldingRow({ holding, onPress, calcProfitLoss }) {
  const pl = calcProfitLoss(holding);
  const isProfit = pl && pl.profitOnTotal >= 0;

  return (
    <TouchableOpacity style={styles.holdingRow} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.holdingIcon}>
        <Text style={styles.holdingIconText}>{holding.jewelryType === 'Coin' ? '◎' : '◆'}</Text>
      </View>
      <View style={styles.holdingInfo}>
        <Text style={styles.holdingName}>{holding.name}</Text>
        <Text style={styles.holdingMeta}>
          {holding.carat} · {formatGrams(holding.grams)} · {holding.jewelryType}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {pl ? (
          <>
            <Text style={styles.holdingValue}>{formatINR(pl.currentValue)}</Text>
            <Text style={[styles.holdingPL, { color: isProfit ? COLORS.success : COLORS.danger }]}>
              {isProfit ? '▲' : '▼'} {formatPercent(Math.abs(pl.profitPctOnTotal))}
            </Text>
          </>
        ) : (
          <Text style={styles.holdingValue}>—</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

function BackupCard({ backupLoading, onBackup, onRestore }) {
  return (
    <View style={styles.backupCard}>
      <Text style={styles.backupTitle}>BACKUP & DRIVE SYNC</Text>
      <Text style={styles.backupText}>
        Save a full backup file to Google Drive, then restore the same file on another phone.
      </Text>
      <View style={styles.backupActions}>
        <TouchableOpacity style={styles.backupBtnPrimary} onPress={onBackup} disabled={backupLoading}>
          <Text style={styles.backupBtnPrimaryText}>{backupLoading ? 'WORKING...' : 'BACKUP TO DRIVE'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backupBtnSecondary} onPress={onRestore} disabled={backupLoading}>
          <Text style={styles.backupBtnSecondaryText}>RESTORE FROM DRIVE</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const {
    holdings, liveRates, rateLoading, rateError,
    lastFetched, refreshRates, portfolioSummary, calcProfitLoss,
    backupLoading, exportBackupAsync, importBackupAsync,
  } = useGold();

  const summary = portfolioSummary();

  const handleBackup = useCallback(async () => {
    try {
      const result = await exportBackupAsync();
      Alert.alert('Backup ready', `${result.holdingsCount} holdings prepared. Choose Google Drive in the share sheet to save it.`);
    } catch (error) {
      Alert.alert('Backup failed', error.message || 'Could not create backup file.');
    }
  }, [exportBackupAsync]);

  const handleRestore = useCallback(async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', '*/*'],
        copyToCacheDirectory: true,
      });

      if (picked.canceled) return;

      Alert.alert(
        'Restore backup',
        'This will replace the current app data on this phone with the selected backup.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            style: 'destructive',
            onPress: async () => {
              try {
                const result = await importBackupAsync(picked.assets[0].uri);
                Alert.alert('Restore complete', `${result.holdingsCount} holdings restored from backup.`);
              } catch (error) {
                Alert.alert('Restore failed', error.message || 'Could not restore backup file.');
              }
            }
          }
        ]
      );
    } catch (error) {
      Alert.alert('Restore failed', error.message || 'Could not open backup file.');
    }
  }, [importBackupAsync]);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={rateLoading}
          onRefresh={refreshRates}
          tintColor={COLORS.gold}
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerGreeting}>GOLD VAULT</Text>
          <Text style={styles.headerSub}>Gold Portfolio Tracker</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('AddHolding')}
          activeOpacity={0.8}
        >
          <Text style={styles.addBtnText}>+ ADD</Text>
        </TouchableOpacity>
      </View>

      {/* Live Rate Card */}
      <GoldRateCard
        liveRates={liveRates}
        rateLoading={rateLoading}
        rateError={rateError}
        lastFetched={lastFetched}
        onRefresh={refreshRates}
      />

      {/* Portfolio Summary */}
      <PortfolioSummaryCard summary={summary} />

      <BackupCard
        backupLoading={backupLoading}
        onBackup={handleBackup}
        onRestore={handleRestore}
      />

      {/* Holdings List */}
      {holdings.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>MY HOLDINGS</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Portfolio')}>
              <Text style={styles.sectionLink}>See All →</Text>
            </TouchableOpacity>
          </View>
          {holdings.slice(0, 5).map(h => (
            <HoldingRow
              key={h.id}
              holding={h}
              calcProfitLoss={calcProfitLoss}
              onPress={() => navigation.navigate('HoldingDetail', { holdingId: h.id })}
            />
          ))}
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
  headerGreeting: {
    fontSize: 22, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 3,
  },
  headerSub: { fontSize: 12, color: COLORS.textSub, marginTop: 2, letterSpacing: 1 },
  addBtn: {
    backgroundColor: COLORS.gold, borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  addBtnText: { color: '#000', fontWeight: '800', fontSize: 13, letterSpacing: 1 },

  rateCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.goldDark,
    padding: 16, marginBottom: 12,
  },
  rateCardHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12,
  },
  rateCardTitle: {
    fontSize: 11, fontWeight: '700', color: COLORS.gold,
    letterSpacing: 1.5,
  },
  refreshBtn: {
    borderWidth: 1, borderColor: COLORS.goldMuted,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
  },
  refreshText: { fontSize: 10, color: COLORS.goldLight, letterSpacing: 0.5 },
  errorText: { color: COLORS.warning, fontSize: 12, marginBottom: 8 },

  rateGrid: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  rateItem: {
    flex: 1, backgroundColor: COLORS.surface,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 10, alignItems: 'center',
  },
  rateItemPrime: {
    backgroundColor: '#1A1500', borderColor: COLORS.goldDark,
  },
  rateLabel: { fontSize: 11, color: COLORS.textSub, fontWeight: '600', letterSpacing: 1 },
  rateLabelPrime: { color: COLORS.gold },
  rateValue: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 4 },
  rateValuePrime: { color: COLORS.goldLight, fontSize: 17 },
  rateUnit: { fontSize: 10, color: COLORS.muted, marginTop: 2 },
  rateTimestamp: { fontSize: 11, color: COLORS.muted, textAlign: 'right' },
  rateExtra: { fontSize: 11, color: COLORS.muted, marginTop: 4 },

  summaryCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 16, marginBottom: 12,
  },
  backupCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.goldDark,
    padding: 16, marginBottom: 12,
  },
  backupTitle: {
    fontSize: 11, fontWeight: '700', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 8,
  },
  backupText: { fontSize: 12, color: COLORS.textSub, lineHeight: 18, marginBottom: 14 },
  backupActions: { gap: 10 },
  backupBtnPrimary: {
    backgroundColor: COLORS.gold, borderRadius: 10,
    paddingVertical: 12, alignItems: 'center',
  },
  backupBtnPrimaryText: { color: '#000', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  backupBtnSecondary: {
    borderWidth: 1, borderColor: COLORS.goldDark,
    borderRadius: 10, paddingVertical: 12, alignItems: 'center',
    backgroundColor: '#1A1500',
  },
  backupBtnSecondaryText: { color: COLORS.goldLight, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  summaryLabel: {
    fontSize: 11, color: COLORS.textSub, fontWeight: '700',
    letterSpacing: 1.5, marginBottom: 4,
  },
  summaryValue: { fontSize: 32, fontWeight: '800', color: COLORS.text, marginBottom: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  summaryMetric: {},
  metricLabel: { fontSize: 11, color: COLORS.textSub, marginBottom: 4 },
  metricValue: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeSuccess: { backgroundColor: COLORS.successBg },
  badgeDanger: { backgroundColor: COLORS.dangerBg },
  badgeText: { fontSize: 13, fontWeight: '700' },
  plRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', borderRadius: 8, padding: 10,
  },

  emptyCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 32, alignItems: 'center', marginBottom: 12,
  },
  emptyIcon: { fontSize: 32, color: COLORS.goldMuted, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  emptySubtitle: { fontSize: 13, color: COLORS.textSub },

  section: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    overflow: 'hidden', marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', padding: 14, borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: COLORS.gold, letterSpacing: 1.5,
  },
  sectionLink: { fontSize: 12, color: COLORS.goldLight },

  holdingRow: {
    flexDirection: 'row', alignItems: 'center',
    padding: 14, borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  holdingIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#1A1500', borderWidth: 1,
    borderColor: COLORS.goldDark, alignItems: 'center',
    justifyContent: 'center', marginRight: 12,
  },
  holdingIconText: { fontSize: 16, color: COLORS.gold },
  holdingInfo: { flex: 1 },
  holdingName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  holdingMeta: { fontSize: 12, color: COLORS.textSub, marginTop: 2 },
  holdingValue: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  holdingPL: { fontSize: 12, marginTop: 2 },
});
