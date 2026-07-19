import React, { useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image, Modal, Pressable,
  StyleSheet, Alert, Linking,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatPercent, formatGrams } from '../utils/formatters';
import { formatHoldingDate } from '../utils/holdingDates';
import {
  getAttachmentPreviewUri,
  isImageAttachment,
  materializeAttachmentFileAsync,
} from '../utils/attachments';

function DetailRow({ label, value, valueColor, bold }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, valueColor && { color: valueColor }, bold && { fontWeight: '700', fontSize: 16 }]}>
        {value}
      </Text>
    </View>
  );
}

function SectionCard({ title, children, accentColor }) {
  return (
    <View style={[styles.section, accentColor && { borderLeftWidth: 2, borderLeftColor: accentColor }]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function InflationBadge({ result }) {
  if (!result) return null;
  const { beatInflation, goldReturn, inflationReturn, yearsHeld, avgAnnualInflation, surplus } = result;

  return (
    <View style={[styles.inflationBadge, { backgroundColor: beatInflation ? COLORS.successBg : COLORS.dangerBg }]}>
      <View style={styles.inflationHeader}>
        <Text style={styles.inflationIcon}>{beatInflation ? '🏆' : '⚠'}</Text>
        <View>
          <Text style={[styles.inflationTitle, { color: beatInflation ? COLORS.success : COLORS.danger }]}>
            {beatInflation ? 'BEATS INFLATION' : 'LAGS INFLATION'}
          </Text>
          <Text style={styles.inflationSub}>Over {yearsHeld} years held</Text>
        </View>
      </View>

      <View style={styles.inflationStats}>
        <View style={styles.inflationStat}>
          <Text style={styles.inflationStatLabel}>Gold Return</Text>
          <Text style={[styles.inflationStatValue, { color: goldReturn >= 0 ? COLORS.success : COLORS.danger }]}>
            {formatPercent(goldReturn)}
          </Text>
        </View>
        <View style={styles.inflationStat}>
          <Text style={styles.inflationStatLabel}>Inflation</Text>
          <Text style={[styles.inflationStatValue, { color: COLORS.warning }]}>
            {formatPercent(inflationReturn)}
          </Text>
        </View>
        <View style={styles.inflationStat}>
          <Text style={styles.inflationStatLabel}>Avg Inflation</Text>
          <Text style={styles.inflationStatValue}>{avgAnnualInflation.toFixed(1)}%/yr</Text>
        </View>
      </View>

      <View style={styles.inflationSurplus}>
        <Text style={styles.inflationSurplusLabel}>
          {beatInflation ? 'Surplus over inflation' : 'Shortfall vs inflation'}
        </Text>
        <Text style={[styles.inflationSurplusValue, { color: beatInflation ? COLORS.success : COLORS.danger }]}>
          {beatInflation ? '+' : ''}{formatINR(surplus)}
        </Text>
      </View>
    </View>
  );
}

export default function HoldingDetailScreen() {
  const PREVIEW_MIN_SCALE = 1;
  const PREVIEW_MAX_SCALE = 3;
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const { holdingId } = route.params;
  const { holdings, deleteHolding, calcProfitLoss, calcInflationBeat, liveRates, getRateForCarat } = useGold();

  const holding = holdings.find(h => h.id === holdingId);
  if (!holding) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorMsg}>Holding not found</Text>
      </View>
    );
  }

  const pl = calcProfitLoss(holding);
  const inflation = calcInflationBeat(holding);
  const currentRate = getRateForCarat(holding.carat);
  const isProfit = pl && pl.profitOnTotal >= 0;
  const [previewUri, setPreviewUri] = useState(null);
  const [previewScale, setPreviewScale] = useState(PREVIEW_MIN_SCALE);
  const [previewRotation, setPreviewRotation] = useState(0);
  const pinchStartDistanceRef = useRef(null);
  const pinchStartScaleRef = useRef(PREVIEW_MIN_SCALE);
  const photoAttachments = holding.attachments?.filter(isImageAttachment) || [];
  const fileAttachments = holding.attachments?.filter(attachment => !isImageAttachment(attachment)) || [];

  const resetPreviewTransform = () => {
    setPreviewScale(PREVIEW_MIN_SCALE);
    setPreviewRotation(0);
  };

  const closePreview = () => {
    pinchStartDistanceRef.current = null;
    pinchStartScaleRef.current = PREVIEW_MIN_SCALE;
    setPreviewUri(null);
    resetPreviewTransform();
  };

  const openPreview = (uri) => {
    pinchStartDistanceRef.current = null;
    pinchStartScaleRef.current = PREVIEW_MIN_SCALE;
    resetPreviewTransform();
    setPreviewUri(uri);
  };

  const getTouchDistance = (touches) => {
    if (!touches || touches.length < 2) return null;
    const [firstTouch, secondTouch] = touches;
    const deltaX = firstTouch.pageX - secondTouch.pageX;
    const deltaY = firstTouch.pageY - secondTouch.pageY;
    return Math.hypot(deltaX, deltaY);
  };

  const handlePreviewTouchStart = (event) => {
    const distance = getTouchDistance(event.nativeEvent.touches);
    if (!distance) return;

    pinchStartDistanceRef.current = distance;
    pinchStartScaleRef.current = previewScale;
  };

  const handlePreviewTouchMove = (event) => {
    const distance = getTouchDistance(event.nativeEvent.touches);
    if (!distance || !pinchStartDistanceRef.current) return;

    const scaledValue = pinchStartScaleRef.current * (distance / pinchStartDistanceRef.current);
    const nextScale = Math.min(PREVIEW_MAX_SCALE, Math.max(PREVIEW_MIN_SCALE, scaledValue));
    setPreviewScale(nextScale);
  };

  const handlePreviewTouchEnd = (event) => {
    const distance = getTouchDistance(event.nativeEvent.touches);
    if (distance) {
      pinchStartDistanceRef.current = distance;
      pinchStartScaleRef.current = previewScale;
      return;
    }

    pinchStartDistanceRef.current = null;
    pinchStartScaleRef.current = previewScale;
  };

  const handleRotate = (delta) => {
    setPreviewRotation(currentRotation => currentRotation + delta);
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Holding',
      `Are you sure you want to delete "${holding.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            await deleteHolding(holdingId);
            navigation.goBack();
          }
        }
      ]
    );
  };

  const handleOpenAttachment = async (attachment) => {
    const fileUri = await materializeAttachmentFileAsync(attachment);
    const supported = await Linking.canOpenURL(fileUri);
    if (!supported) {
      Alert.alert('Cannot open file', 'This attachment cannot be opened on this device.');
      return;
    }
    await Linking.openURL(fileUri);
  };

  const handleDownloadAttachment = async (attachment) => {
    try {
      const fileUri = await materializeAttachmentFileAsync(attachment);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'This device does not support saving or sharing files from the app.');
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType: attachment.mimeType || undefined,
        dialogTitle: 'Save or share attachment',
      });
    } catch (error) {
      Alert.alert('Download failed', error.message || 'Could not prepare this attachment.');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← BACK</Text>
        </TouchableOpacity>
        <View style={styles.topBarActions}>
          <TouchableOpacity onPress={() => navigation.navigate('AddHolding', { holdingId })} style={styles.editBtn}>
            <Text style={styles.editBtnText}>EDIT</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDelete} style={styles.deleteBtn}>
            <Text style={styles.deleteBtnText}>DELETE</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Text style={styles.heroIconText}>{holding.jewelryType === 'Coin' ? '◎' : '◆'}</Text>
          </View>
          <Text style={styles.heroName}>{holding.name}</Text>
          <Text style={styles.heroMeta}>
            {holding.carat} · {formatGrams(holding.grams)} · {holding.jewelryType}
          </Text>
          {pl && (
            <View style={[styles.heroPL, { backgroundColor: isProfit ? COLORS.successBg : COLORS.dangerBg }]}>
              <Text style={[styles.heroPLValue, { color: isProfit ? COLORS.success : COLORS.danger }]}>
                {isProfit ? '▲ PROFIT' : '▼ LOSS'} {formatINR(Math.abs(pl.profitOnTotal))}
              </Text>
              <Text style={[styles.heroPLPct, { color: isProfit ? COLORS.success : COLORS.danger }]}>
                ({formatPercent(Math.abs(pl.profitPctOnTotal))} on total investment)
              </Text>
            </View>
          )}
        </View>

        {/* Current Value */}
        {pl && (
          <SectionCard title="CURRENT VALUE" accentColor={COLORS.gold}>
            <DetailRow label="Current Rate" value={currentRate ? `${formatINR(currentRate)}/g` : '—'} />
            <DetailRow label="Current Value" value={formatINR(pl.currentValue)} valueColor={COLORS.goldLight} bold />
            <DetailRow label="Gold-only Return" value={`${formatPercent(pl.profitPctOnGold)}`}
              valueColor={pl.profitOnGold >= 0 ? COLORS.success : COLORS.danger} />
            <DetailRow label="Return on Total Cost" value={`${formatPercent(pl.profitPctOnTotal)}`}
              valueColor={pl.profitOnTotal >= 0 ? COLORS.success : COLORS.danger} />
          </SectionCard>
        )}

        {/* Purchase Details */}
        <SectionCard title="PURCHASE DETAILS" accentColor={COLORS.info}>
          <DetailRow label="Date of Purchase" value={formatHoldingDate(holding.purchaseDate)} />
          <DetailRow label="Purchase Rate" value={`${formatINR(holding.boughtGramRate)}/g`} />
          <DetailRow label="Weight" value={formatGrams(holding.grams)} />
          <DetailRow label="Carat / Purity" value={holding.carat} />
          <DetailRow label="Type" value={holding.jewelryType} />
          {holding.huid ? <DetailRow label="HUID / Hallmark" value={holding.huid} /> : null}
        </SectionCard>

        {/* Cost Breakdown */}
        <SectionCard title="COST BREAKDOWN" accentColor={COLORS.silver}>
          <DetailRow label="Gold Base Value" value={formatINR(holding.goldValue)} />
          <DetailRow
            label={`Making Charges (${holding.makingChargeType === 'percent'
              ? holding.makingChargePercent + '%'
              : 'Fixed'})`}
            value={formatINR(holding.makingAmount)}
          />
          <DetailRow
            label={`GST ${holding.includeGst ? '@ 3%' : '(Not included)'}`}
            value={holding.includeGst ? formatINR(holding.gstAmount) : '—'}
          />
          {(holding.otherChargesAmount || 0) > 0 ? (
            <DetailRow
              label={holding.otherChargesLabel ? `Other Charges (${holding.otherChargesLabel})` : 'Other Charges'}
              value={formatINR(holding.otherChargesAmount)}
            />
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TOTAL PAID</Text>
            <Text style={styles.totalValue}>{formatINR(holding.totalCostWithAll)}</Text>
          </View>
        </SectionCard>

        {holding.attachments?.length ? (
          <SectionCard title="ATTACHMENTS" accentColor={COLORS.goldDark}>
            {photoAttachments.length ? (
              <View style={styles.photoGrid}>
                {photoAttachments.map(attachment => (
                  <TouchableOpacity
                    key={attachment.id}
                    style={styles.photoCard}
                    onPress={() => openPreview(getAttachmentPreviewUri(attachment))}
                  >
                    <Image source={{ uri: getAttachmentPreviewUri(attachment) }} style={styles.photoThumb} />
                    <Text style={styles.photoName} numberOfLines={1}>{attachment.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            {fileAttachments.map(attachment => (
              <View
                key={attachment.id}
                style={styles.attachmentRow}
              >
                <View style={styles.attachmentFileBadge}>
                  <Text style={styles.attachmentFileBadgeText}>BILL</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attachmentName}>{attachment.name}</Text>
                  <Text style={styles.attachmentMeta}>Bill / receipt</Text>
                </View>
                <View style={styles.attachmentActions}>
                  <TouchableOpacity onPress={() => handleOpenAttachment(attachment)}>
                    <Text style={styles.attachmentOpen}>OPEN</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDownloadAttachment(attachment)}>
                    <Text style={styles.attachmentOpen}>SAVE</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </SectionCard>
        ) : null}

        {/* Inflation Analysis */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>INFLATION ANALYSIS</Text>
          <InflationBadge result={inflation} />
          <Text style={styles.inflationNote}>
            Based on India CPI inflation data (RBI). Gold return is calculated on total purchase cost including making charges and GST.
          </Text>
        </View>

        {/* Notes */}
        {holding.notes ? (
          <SectionCard title="NOTES">
            <Text style={styles.notesText}>{holding.notes}</Text>
          </SectionCard>
        ) : null}

        <View style={{ height: 40 }} />
      </ScrollView>
      <Modal
        visible={!!previewUri}
        animationType="fade"
        transparent
        onRequestClose={closePreview}
      >
        <View style={styles.previewBackdrop}>
          <Pressable
            style={styles.previewCard}
            onPress={() => {}}
            onTouchStart={handlePreviewTouchStart}
            onTouchMove={handlePreviewTouchMove}
            onTouchEnd={handlePreviewTouchEnd}
            onTouchCancel={handlePreviewTouchEnd}
          >
            <TouchableOpacity style={styles.previewCloseBtn} onPress={closePreview}>
              <Text style={styles.previewCloseBtnText}>CLOSE</Text>
            </TouchableOpacity>
            {previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={[
                  styles.previewImage,
                  {
                    transform: [
                      { scale: previewScale },
                      { rotate: `${previewRotation}deg` },
                    ],
                  },
                ]}
                resizeMode="contain"
              />
            ) : null}
            <View style={styles.previewToolbar}>
              <TouchableOpacity style={styles.previewActionBtn} onPress={() => handleRotate(-90)}>
                <Text style={styles.previewActionText}>ROTATE -90</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.previewActionBtn} onPress={resetPreviewTransform}>
                <Text style={styles.previewActionText}>RESET</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.previewActionBtn} onPress={() => handleRotate(90)}>
                <Text style={styles.previewActionText}>ROTATE +90</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.previewHint}>
              Pinch to zoom | {previewScale.toFixed(2)}x
            </Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  errorMsg: { color: COLORS.danger, textAlign: 'center', marginTop: 40 },

  topBar: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  backBtn: { paddingVertical: 6 },
  backBtnText: { color: COLORS.gold, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  topBarActions: { flexDirection: 'row', gap: 8 },
  editBtn: {
    borderWidth: 1, borderColor: COLORS.gold,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6,
  },
  editBtnText: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
  deleteBtn: {
    borderWidth: 1, borderColor: COLORS.danger,
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6,
  },
  deleteBtnText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },

  content: { paddingHorizontal: 16, paddingTop: 16 },

  hero: {
    alignItems: 'center', marginBottom: 20,
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder, padding: 24,
  },
  heroIcon: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: '#1A1500', borderWidth: 2,
    borderColor: COLORS.gold, alignItems: 'center',
    justifyContent: 'center', marginBottom: 12,
  },
  heroIconText: { fontSize: 28, color: COLORS.gold },
  heroName: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  heroMeta: { fontSize: 13, color: COLORS.textSub, marginBottom: 16 },
  heroPL: { borderRadius: 10, padding: 12, alignItems: 'center', width: '100%' },
  heroPLValue: { fontSize: 18, fontWeight: '800' },
  heroPLPct: { fontSize: 12, marginTop: 2 },

  section: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    marginBottom: 12, overflow: 'hidden',
    paddingHorizontal: 16, paddingBottom: 4, paddingTop: 12,
  },
  sectionTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 10,
  },
  detailRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: COLORS.divider,
  },
  detailLabel: { fontSize: 13, color: COLORS.textSub },
  detailValue: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 12,
    borderTopWidth: 1, borderTopColor: COLORS.gold,
    marginTop: 4,
  },
  totalLabel: { fontSize: 13, fontWeight: '800', color: COLORS.gold, letterSpacing: 1 },
  totalValue: { fontSize: 18, fontWeight: '800', color: COLORS.goldLight },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 4, paddingBottom: 8 },
  photoCard: { width: '48%' },
  photoThumb: {
    width: '100%', aspectRatio: 1, borderRadius: 10,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.cardBorder,
  },
  photoName: { color: COLORS.textSub, fontSize: 11, marginTop: 6 },
  attachmentRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.divider,
  },
  attachmentFileBadge: {
    width: 48, height: 48, borderRadius: 8,
    backgroundColor: '#1A1500', borderWidth: 1, borderColor: COLORS.goldDark,
    alignItems: 'center', justifyContent: 'center',
  },
  attachmentFileBadgeText: { color: COLORS.gold, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  attachmentName: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  attachmentMeta: { color: COLORS.textSub, fontSize: 11, marginTop: 4 },
  attachmentOpen: { color: COLORS.gold, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  attachmentActions: { gap: 10, alignItems: 'flex-end' },
  previewBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center', justifyContent: 'center', padding: 20,
  },
  previewCard: {
    width: '100%', alignItems: 'center',
  },
  previewCloseBtn: {
    alignSelf: 'flex-end',
    borderWidth: 1, borderColor: COLORS.gold,
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: 'rgba(17,17,17,0.9)',
    marginBottom: 12,
  },
  previewCloseBtnText: {
    color: COLORS.goldLight, fontSize: 11, fontWeight: '700', letterSpacing: 0.5,
  },
  previewImage: {
    width: '100%', height: '72%', borderRadius: 16,
  },
  previewToolbar: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
    gap: 8, marginTop: 20,
  },
  previewActionBtn: {
    borderWidth: 1, borderColor: COLORS.gold,
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: 'rgba(17,17,17,0.85)',
  },
  previewActionText: {
    color: COLORS.goldLight, fontSize: 11, fontWeight: '700', letterSpacing: 0.5,
  },
  previewHint: {
    color: COLORS.goldLight, fontSize: 12, fontWeight: '700',
    letterSpacing: 1, marginTop: 18,
  },

  inflationBadge: {
    borderRadius: 12, padding: 16, marginBottom: 10,
  },
  inflationHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  inflationIcon: { fontSize: 28 },
  inflationTitle: { fontSize: 15, fontWeight: '800', letterSpacing: 1 },
  inflationSub: { fontSize: 12, color: COLORS.textSub, marginTop: 2 },
  inflationStats: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 16 },
  inflationStat: { alignItems: 'center' },
  inflationStatLabel: { fontSize: 11, color: COLORS.textSub, marginBottom: 4 },
  inflationStatValue: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  inflationSurplus: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
    paddingTop: 12,
  },
  inflationSurplusLabel: { fontSize: 13, color: COLORS.textSub },
  inflationSurplusValue: { fontSize: 15, fontWeight: '700' },
  inflationNote: { fontSize: 11, color: COLORS.muted, lineHeight: 16, marginTop: 4 },

  notesText: { fontSize: 14, color: COLORS.textSub, lineHeight: 20, paddingVertical: 8 },
});
