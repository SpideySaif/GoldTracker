import React, { useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image, Modal,
  StyleSheet, Alert, Linking, NativeModules,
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
  const {
    holdings, stores, deleteHolding, calcProfitLoss, calcOldJewelleryProfitLoss,
    calcInflationBeat, liveRates, getRateForCarat,
  } = useGold();

  const holding = holdings.find(h => h.id === holdingId);
  const store = stores.find(item => item.id === holding?.storeId);
  if (!holding) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorMsg}>Holding not found</Text>
      </View>
    );
  }

  const pl = calcProfitLoss(holding);
  const oldJewelleryPL = calcOldJewelleryProfitLoss(holding);
  const displayPL = oldJewelleryPL || pl;
  const inflation = calcInflationBeat(holding);
  const currentRate = getRateForCarat(holding.carat);
  const isProfit = displayPL && displayPL.profitOnTotal >= 0;
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const previewUri = previewAttachment ? getAttachmentPreviewUri(previewAttachment) : null;
  const [previewScale, setPreviewScale] = useState(PREVIEW_MIN_SCALE);
  const [previewRotation, setPreviewRotation] = useState(0);
  const [dialog, setDialog] = useState(null);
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
    setPreviewAttachment(null);
    resetPreviewTransform();
  };

  const openPreview = (attachment) => {
    pinchStartDistanceRef.current = null;
    pinchStartScaleRef.current = PREVIEW_MIN_SCALE;
    resetPreviewTransform();
    setPreviewAttachment(attachment);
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

  const handleSaveRotatedImage = async () => {
    if (!previewAttachment) return;
    try {
      const sourceUri = await materializeAttachmentFileAsync(previewAttachment);
      if (!NativeModules.RotatedImageSaver?.saveRotatedImage) {
        throw new Error('Please rebuild the Android app to enable rotated-image saving.');
      }
      const rotatedUri = await NativeModules.RotatedImageSaver.saveRotatedImage(sourceUri, previewRotation);
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error('Saving and sharing is not available on this device.');
      }
      await Sharing.shareAsync(rotatedUri, {
        mimeType: 'image/jpeg',
        dialogTitle: 'Save rotated image',
      });
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Could not save the rotated image.');
    }
  };

  const handleDelete = () => {
    setDialog({
      kind: 'confirm',
      title: 'Delete holding?',
      message: `Remove “${holding.name}”?`,
    });
  };

  const confirmDelete = async () => {
    setDialog(null);
    try {
      await deleteHolding(holdingId);
      navigation.goBack();
    } catch (error) {
      setDialog({ title: 'Could not delete holding', message: error.message || 'Please try again.' });
    }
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
          {!oldJewelleryPL ? (
            <TouchableOpacity onPress={() => navigation.navigate('AddHolding', { holdingId })} style={styles.editBtn}>
              <Text style={styles.editBtnText}>EDIT</Text>
            </TouchableOpacity>
          ) : null}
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
          {displayPL && (
            <View style={[styles.heroPL, { backgroundColor: isProfit ? COLORS.successBg : COLORS.dangerBg }]}>
              <Text style={[styles.heroPLValue, { color: isProfit ? COLORS.success : COLORS.danger }]}>
                {isProfit ? '▲ PROFIT' : '▼ LOSS'} {formatINR(Math.abs(displayPL.profitOnTotal))}
              </Text>
              <Text style={[styles.heroPLPct, { color: isProfit ? COLORS.success : COLORS.danger }]}>
                ({formatPercent(Math.abs(displayPL.profitPctOnTotal))} on total investment)
              </Text>
            </View>
          )}
        </View>

        {/* Current Value */}
        {!oldJewelleryPL && pl && (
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
          {store ? <DetailRow label="Purchased From" value={store.name} /> : null}
          {holding.huid ? <DetailRow label="HUID / Hallmark" value={holding.huid} /> : null}
          {holding.hallmarkingDate ? <DetailRow label="Date of Hallmarking" value={formatHoldingDate(holding.hallmarkingDate)} /> : null}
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
                    onPress={() => openPreview(attachment)}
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

        {oldJewelleryPL ? (
          <SectionCard title="OLD JEWELLERY SALE" accentColor={oldJewelleryPL.profitOnTotal >= 0 ? COLORS.success : COLORS.danger}>
            <DetailRow label="Sold / exchanged on" value={formatHoldingDate(oldJewelleryPL.sale.soldDate)} />
            <DetailRow label="Method" value={oldJewelleryPL.sale.saleMethod === 'melted' ? `Melted (${formatGrams(oldJewelleryPL.sale.meltedGrams)})` : 'Sold as is'} />
            <DetailRow label="Sale rate" value={`${formatINR(oldJewelleryPL.sale.soldAtRate)}/g`} />
            <DetailRow label="Sale total" value={formatINR(oldJewelleryPL.saleTotal)} valueColor={COLORS.goldLight} bold />
            <DetailRow label="Realised P&L" value={`${oldJewelleryPL.profitOnTotal >= 0 ? '+' : ''}${formatINR(oldJewelleryPL.profitOnTotal)} (${formatPercent(oldJewelleryPL.profitPctOnTotal)})`} valueColor={oldJewelleryPL.profitOnTotal >= 0 ? COLORS.success : COLORS.danger} />
            <DetailRow label="Exchanged for" value={oldJewelleryPL.sale.exchangedForName} />
          </SectionCard>
        ) : null}

        {holding.oldJewelleryExchanges?.length ? (
          <SectionCard title="OLD JEWELLERY EXCHANGED" accentColor={COLORS.gold}>
            {holding.oldJewelleryExchanges.map(exchange => {
              const oldHolding = holdings.find(item => item.id === exchange.holdingId);
              const exchangePL = oldHolding ? calcOldJewelleryProfitLoss(oldHolding) : null;
              const weight = exchange.saleMethod === 'melted' ? exchange.meltedGrams : oldHolding?.grams;
              return (
                <TouchableOpacity
                  key={exchange.id}
                  style={styles.exchangeDetail}
                  onPress={() => oldHolding && navigation.navigate('HoldingDetail', { holdingId: oldHolding.id })}
                  disabled={!oldHolding}
                  activeOpacity={oldHolding ? 0.75 : 1}
                >
                  <Text style={styles.exchangeDetailName}>{oldHolding?.name || exchange.sourceName || 'Old jewellery'}</Text>
                  <DetailRow label="Sold on" value={formatHoldingDate(exchange.soldDate)} />
                  <DetailRow label="Method" value={exchange.saleMethod === 'melted' ? `Melted · ${formatGrams(weight)}` : 'Sold as is'} />
                  <DetailRow label="Sale price" value={`${formatINR(exchange.soldAtRate)}/g`} />
                  <DetailRow label="Total received" value={formatINR(exchange.totalReceived)} valueColor={COLORS.goldLight} />
                  {exchangePL ? (
                    <DetailRow label="Realised P&L" value={`${exchangePL.profitOnTotal >= 0 ? '+' : ''}${formatINR(exchangePL.profitOnTotal)} (${formatPercent(exchangePL.profitPctOnTotal)})`} valueColor={exchangePL.profitOnTotal >= 0 ? COLORS.success : COLORS.danger} />
                  ) : null}
                  {oldHolding ? <Text style={styles.exchangeDetailLink}>VIEW OLD JEWELLERY DETAILS →</Text> : null}
                </TouchableOpacity>
              );
            })}
          </SectionCard>
        ) : null}

        {/* Inflation Analysis */}
        {!oldJewelleryPL ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>INFLATION ANALYSIS</Text>
            <InflationBadge result={inflation} />
            <Text style={styles.inflationNote}>
              Based on India CPI inflation data (RBI). Gold return is calculated on total purchase cost including making charges and GST.
            </Text>
          </View>
        ) : null}

        {/* Notes */}
        {holding.notes ? (
          <SectionCard title="NOTES">
            <Text style={styles.notesText}>{holding.notes}</Text>
          </SectionCard>
        ) : null}

        <View style={{ height: 40 }} />
      </ScrollView>
      <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => setDialog(null)}>
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>{dialog?.title}</Text>
            <Text style={styles.dialogMessage}>{dialog?.message}</Text>
            <View style={styles.dialogActions}>
              {dialog?.kind === 'confirm' ? (
                <TouchableOpacity style={styles.dialogCancelBtn} onPress={() => setDialog(null)}>
                  <Text style={styles.dialogCancelText}>CANCEL</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={[styles.dialogOkBtn, dialog?.kind === 'confirm' && styles.dialogDeleteBtn]}
                onPress={dialog?.kind === 'confirm' ? confirmDelete : () => setDialog(null)}
              >
                <Text style={styles.dialogOkText}>{dialog?.kind === 'confirm' ? 'DELETE' : 'OK'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={!!previewUri}
        animationType="fade"
        transparent
        onRequestClose={closePreview}
      >
        <View style={styles.previewBackdrop}>
          <View style={styles.previewCard}>
            <TouchableOpacity style={styles.previewCloseBtn} onPress={closePreview} activeOpacity={0.7}>
              <Text style={styles.previewCloseBtnText}>CLOSE</Text>
            </TouchableOpacity>
            <View
              style={styles.previewGestureArea}
              onTouchStart={handlePreviewTouchStart}
              onTouchMove={handlePreviewTouchMove}
              onTouchEnd={handlePreviewTouchEnd}
              onTouchCancel={handlePreviewTouchEnd}
            >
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
            </View>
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
              <TouchableOpacity style={styles.previewActionBtn} onPress={handleSaveRotatedImage}>
                <Text style={styles.previewActionText}>SAVE IMAGE</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.previewHint}>
              Pinch to zoom | {previewScale.toFixed(2)}x
            </Text>
          </View>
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

  dialogBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  dialogCard: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.goldDark, padding: 18 },
  dialogTitle: { color: COLORS.gold, fontSize: 15, fontWeight: '800', marginBottom: 8 },
  dialogMessage: { color: COLORS.textSub, fontSize: 13, lineHeight: 19 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 18 },
  dialogCancelBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  dialogCancelText: { color: COLORS.textSub, fontSize: 11, fontWeight: '800' },
  dialogOkBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  dialogDeleteBtn: { backgroundColor: COLORS.danger },
  dialogOkText: { color: '#000', fontSize: 11, fontWeight: '800' },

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
  previewCard: { width: '100%', height: '100%', alignItems: 'center' },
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
    width: '100%', height: '100%', borderRadius: 16,
  },
  previewGestureArea: { width: '100%', height: '65%', alignItems: 'center', justifyContent: 'center' },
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
  exchangeDetail: {
    borderTopWidth: 1, borderTopColor: COLORS.divider, paddingTop: 10, marginTop: 10,
  },
  exchangeDetailName: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  exchangeDetailLink: { color: COLORS.gold, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, marginTop: 10 },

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
