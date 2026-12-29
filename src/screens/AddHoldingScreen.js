import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, Modal, Pressable,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR, formatGrams } from '../utils/formatters';
import { formatHoldingDate, parseHoldingDate } from '../utils/holdingDates';
import { createAttachmentFromAssetAsync, getAttachmentPreviewUri, isImageAttachment } from '../utils/attachments';

const CARATS = ['24K', '22K', '18K', '14K'];
const GST_RATE = 3; // India gold GST

function FieldLabel({ label, required = false }) {
  return (
    <View style={styles.fieldLabelBlock}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
    </View>
  );
}

function OptionPicker({ label, options, value, onChange, required = false, error, onLayout }) {
  return (
    <View style={styles.field} onLayout={onLayout}>
      <FieldLabel label={label} required={required} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
        <View style={styles.optionRow}>
          {options.map(opt => (
            <TouchableOpacity
              key={opt}
              style={[styles.optionBtn, value === opt && styles.optionBtnActive]}
              onPress={() => onChange(opt)}
              activeOpacity={0.7}
            >
              <Text style={[styles.optionText, value === opt && styles.optionTextActive]}>
                {opt}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

function InputField({ label, value, onChange, placeholder, keyboardType = 'default', prefix, suffix, required = false, error, onLayout }) {
  return (
    <View style={styles.field} onLayout={onLayout}>
      <FieldLabel label={label} required={required} />
      <View style={styles.inputRow}>
        {prefix && <Text style={styles.inputPrefix}>{prefix}</Text>}
        <TextInput
          style={[styles.input, prefix && { paddingLeft: 8 }]}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={COLORS.muted}
          keyboardType={keyboardType}
        />
        {suffix && <Text style={styles.inputSuffix}>{suffix}</Text>}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

function OldJewelleryExchangeCard({ exchange, candidates, onChange, onRemove, showDatePicker, onToggleDatePicker, onDateChange }) {
  const selectedHolding = candidates.find(holding => holding.id === exchange.holdingId);
  const originalWeight = selectedHolding?.grams || 0;
  const saleWeight = exchange.saleMethod === 'melted'
    ? parseFloat(exchange.meltedGrams) || 0
    : originalWeight;
  const rate = parseFloat(exchange.soldAtRate) || 0;
  const total = saleWeight * rate;

  return (
    <View style={styles.exchangeCard}>
      <View style={styles.exchangeHeader}>
        <Text style={styles.exchangeTitle}>OLD JEWELLERY EXCHANGE</Text>
        <TouchableOpacity onPress={onRemove}>
          <Text style={styles.attachmentRemove}>REMOVE</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.fieldLabel}>SELECT OLD JEWELLERY</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        <View style={styles.optionRow}>
          {candidates.map(holding => (
            <TouchableOpacity
              key={holding.id}
              style={[styles.optionBtn, exchange.holdingId === holding.id && styles.optionBtnActive]}
              onPress={() => onChange({ holdingId: holding.id })}
            >
              <Text style={[styles.optionText, exchange.holdingId === holding.id && styles.optionTextActive]}>
                {holding.name} ({formatGrams(holding.grams)})
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      {selectedHolding ? (
        <Text style={[styles.fieldHint, { marginTop: -8, marginBottom: 14 }]}>
          Original cost: {formatINR(selectedHolding.totalCostWithAll)} · {selectedHolding.carat}
        </Text>
      ) : null}
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>DATE SOLD</Text>
        <TouchableOpacity style={styles.inputRow} onPress={onToggleDatePicker} activeOpacity={0.7}>
          <Text style={styles.dateInputText}>{exchange.soldDate}</Text>
          <Text style={styles.dateFormatHint}>dd/MM/yyyy</Text>
        </TouchableOpacity>
        {showDatePicker ? (
          <View style={styles.datePickerWrap}>
            <DateTimePicker
              value={parseHoldingDate(exchange.soldDate) || new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              onChange={onDateChange}
            />
            {Platform.OS === 'ios' ? (
              <TouchableOpacity style={styles.datePickerDoneBtn} onPress={onToggleDatePicker}>
                <Text style={styles.datePickerDoneText}>DONE</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>SOLD / EXCHANGED AS</Text>
        <View style={styles.toggleRow}>
          {[{ value: 'asIs', label: 'Sold as is' }, { value: 'melted', label: 'Melted' }].map(option => (
            <TouchableOpacity
              key={option.value}
              style={[styles.toggleBtn, exchange.saleMethod === option.value && styles.toggleBtnActive]}
              onPress={() => onChange({ saleMethod: option.value })}
            >
              <Text style={[styles.toggleText, exchange.saleMethod === option.value && styles.toggleTextActive]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {exchange.saleMethod === 'melted' ? (
        <InputField
          label="MELTED WEIGHT"
          value={exchange.meltedGrams}
          onChange={meltedGrams => onChange({ meltedGrams })}
          placeholder={`Up to ${originalWeight || 'the original'}g`}
          keyboardType="decimal-pad"
          suffix="grams"
        />
      ) : null}
      <InputField
        label="SOLD AT PRICE (per gram)"
        value={exchange.soldAtRate}
        onChange={soldAtRate => onChange({ soldAtRate })}
        placeholder="e.g. 7200"
        keyboardType="decimal-pad"
        prefix="₹"
      />
      <View style={styles.exchangeTotalRow}>
        <Text style={styles.exchangeTotalLabel}>SALE TOTAL {saleWeight > 0 ? `(${formatGrams(saleWeight)})` : ''}</Text>
        <Text style={styles.exchangeTotalValue}>{total > 0 ? formatINR(total) : '—'}</Text>
      </View>
    </View>
  );
}

function BreakdownCard({ form, computed }) {
  const isDiscountOnRate = form.discountAppliedOn === 'baseRate';
  
  let rows = [];
  
  if (isDiscountOnRate) {
    // Discount applied to base rate
    rows = [
      { label: `Base Rate (per gram)`, value: computed.gramRate },
      { label: `Discount (${form.discountType === 'percent' ? form.discountPercent + '%' : 'Fixed'})`, value: computed.discountAmount, isDiscount: true },
      { label: 'Rate After Discount (per gram)', value: computed.rateAfterDiscount, highlight: false },
      { label: 'Gold Value (Rate × Grams)', value: computed.goldValue },
      { label: `Making Charges (${form.makingChargeType === 'percent' ? form.makingChargePercent + '%' : 'Fixed'})`, value: computed.makingAmount },
      { label: form.otherChargesLabel ? `Other Charges (${form.otherChargesLabel})` : 'Other Charges', value: computed.otherChargesAmount },
      { label: 'Subtotal (Gold + Making + Other)', value: computed.subtotal },
      { label: `GST @ 3%`, value: computed.gstAmount },
      { label: 'TOTAL PAID', value: computed.total, highlight: true },
    ];
  } else {
    // Discount applied after making charges
    rows = [
      { label: `Base Rate (per gram)`, value: computed.gramRate },
      { label: 'Gold Value (Rate × Grams)', value: computed.goldValueBeforeMaking },
      { label: `Making Charges (${form.makingChargeType === 'percent' ? form.makingChargePercent + '%' : 'Fixed'})`, value: computed.makingAmount },
      { label: 'Subtotal (Gold + Making)', value: computed.goldValueBeforeMaking + computed.makingAmount },
      { label: `Discount (${form.discountType === 'percent' ? form.discountPercent + '%' : 'Fixed'})`, value: computed.discountAmount, isDiscount: true },
      { label: 'Amount After Discount', value: computed.goldValue, highlight: false },
      { label: form.otherChargesLabel ? `Other Charges (${form.otherChargesLabel})` : 'Other Charges', value: computed.otherChargesAmount },
      { label: `GST @ 3%`, value: computed.gstAmount },
      { label: 'TOTAL PAID', value: computed.total, highlight: true },
    ];
  }

  return (
    <View style={styles.breakdownCard}>
      <Text style={styles.breakdownTitle}>COST BREAKDOWN</Text>
      {rows.map((r, i) => (
        <View key={i} style={[styles.breakdownRow, r.highlight && styles.breakdownHighlight]}>
          <Text style={[styles.breakdownLabel, r.highlight && { color: COLORS.gold, fontWeight: '700' }, r.isDiscount && { color: COLORS.success }]}>
            {r.label}
          </Text>
          <Text style={[styles.breakdownValue, r.highlight && { color: COLORS.goldLight }, r.isDiscount && { color: COLORS.success }]}>
            {isNaN(r.value) || !r.value ? '—' : r.isDiscount ? `-${formatINR(r.value)}` : formatINR(r.value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function AddHoldingScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const { holdingId } = route.params || {};
  const { addHolding, updateHolding, holdings, stores, types, liveRates, getRateForCarat, getSoldHoldingIds } = useGold();

  const today = formatHoldingDate(new Date());

  const existingHolding = holdingId ? holdings.find(h => h.id === holdingId) : null;
  const isEditing = !!existingHolding;

  const [form, setForm] = useState({
    name: existingHolding?.name || '',
    huid: existingHolding?.huid || '',
    hallmarkingDate: existingHolding?.hallmarkingDate || '',
    storeId: existingHolding?.storeId || '',
    carat: existingHolding?.carat || '22K',
    grams: existingHolding ? existingHolding.grams.toString() : '',
    jewelryType: existingHolding?.jewelryType || 'Necklace',
    purchaseDate: existingHolding ? existingHolding.purchaseDate : today,
    boughtGramRate: existingHolding ? existingHolding.boughtGramRate.toString() : '',
    discountType: existingHolding?.discountType || 'percent', // 'percent' or 'fixed'
    discountPercent: existingHolding ? existingHolding.discountPercent.toString() : '0',
    discountFixed: existingHolding ? existingHolding.discountFixed.toString() : '',
    discountAppliedOn: existingHolding?.discountAppliedOn || 'baseRate', // 'baseRate' or 'goldWithMaking'
    makingChargeType: existingHolding?.makingChargeType || 'percent', // 'percent' or 'fixed'
    makingChargePercent: existingHolding ? existingHolding.makingChargePercent.toString() : '12',
    makingChargeFixed: existingHolding ? existingHolding.makingChargeFixed.toString() : '',
    otherChargesLabel: existingHolding?.otherChargesLabel || '',
    otherChargesAmount: existingHolding ? (existingHolding.otherChargesAmount || 0).toString() : '',
    includeGst: existingHolding?.includeGst ?? true,
    notes: existingHolding?.notes || '',
    attachments: existingHolding?.attachments || [],
    oldJewelleryExchanges: (existingHolding?.oldJewelleryExchanges || []).map(exchange => ({
      ...exchange,
      soldDate: exchange.soldDate || today,
      saleMethod: exchange.saleMethod || 'asIs',
      meltedGrams: exchange.meltedGrams?.toString() || '',
      soldAtRate: exchange.soldAtRate?.toString() || '',
    })),
  });
  const [showPurchaseDatePicker, setShowPurchaseDatePicker] = useState(false);
  const [showHallmarkingDatePicker, setShowHallmarkingDatePicker] = useState(false);
  const [exchangeDatePickerId, setExchangeDatePickerId] = useState(null);
  const [storeMenuVisible, setStoreMenuVisible] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const scrollRef = useRef(null);
  const fieldLayouts = useRef({});
  const selectedStore = stores.find(store => store.id === form.storeId);

  const set = useCallback((key, val) => setForm(f => ({ ...f, [key]: val })), []);
  const setField = useCallback((key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    setValidationErrors(current => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);
  const setFieldLayout = useCallback(key => event => {
    fieldLayouts.current[key] = event.nativeEvent.layout.y;
  }, []);
  const scrollToFirstError = useCallback(errors => {
    const firstError = ['name', 'grams', 'purchaseDate', 'boughtGramRate', 'oldJewellery']
      .find(key => errors[key]);

    if (!firstError) return;

    requestAnimationFrame(() => {
      const y = fieldLayouts.current[firstError];
      if (typeof y === 'number') {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
      }
    });
  }, []);
  const removeAttachment = useCallback((attachmentId) => {
    setForm(f => ({
      ...f,
      attachments: f.attachments.filter(attachment => attachment.id !== attachmentId),
    }));
  }, []);

  const addAttachments = useCallback(async (kind, assets) => {
    if (!assets?.length) return;

    const nextAttachments = await Promise.all(
      assets.map((asset, index) => createAttachmentFromAssetAsync(kind, asset, index))
    );

    setForm(f => ({
      ...f,
      attachments: [
        ...f.attachments,
        ...nextAttachments,
      ],
    }));
  }, []);

  const handlePurchaseDateChange = useCallback((event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowPurchaseDatePicker(false);
    }

    if (event.type === 'dismissed' || !selectedDate) {
      return;
    }

    setField('purchaseDate', formatHoldingDate(selectedDate));
  }, [setField]);

  const handleHallmarkingDateChange = useCallback((event, selectedDate) => {
    if (Platform.OS === 'android') setShowHallmarkingDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('hallmarkingDate', formatHoldingDate(selectedDate));
  }, [set]);

  const updateExchange = useCallback((exchangeId, updates) => {
    setValidationErrors(current => {
      if (!current.oldJewellery) return current;
      const next = { ...current };
      delete next.oldJewellery;
      return next;
    });
    setForm(current => ({
      ...current,
      oldJewelleryExchanges: (() => {
        const currentExchange = current.oldJewelleryExchanges.find(exchange => exchange.id === exchangeId);
        const exchangeUsingSelectedHolding = updates.holdingId
          ? current.oldJewelleryExchanges.find(exchange =>
            exchange.id !== exchangeId && exchange.holdingId === updates.holdingId
          )
          : null;

        // Switching to an already-linked old item swaps the two selections.
        // This keeps every existing exchange visible instead of hiding it.
        return current.oldJewelleryExchanges.map(exchange => {
          if (exchange.id === exchangeId) return { ...exchange, ...updates };
          if (exchangeUsingSelectedHolding?.id === exchange.id) {
            return { ...exchange, holdingId: currentExchange.holdingId };
          }
          return exchange;
        });
      })(),
    }));
  }, []);

  const removeExchange = useCallback((exchangeId) => {
    setValidationErrors(current => {
      if (!current.oldJewellery) return current;
      const next = { ...current };
      delete next.oldJewellery;
      return next;
    });
    setForm(current => ({
      ...current,
      oldJewelleryExchanges: current.oldJewelleryExchanges.filter(exchange => exchange.id !== exchangeId),
    }));
  }, []);

  const soldHoldingIds = getSoldHoldingIds();
  const addOldJewelleryExchange = useCallback(() => {
    const alreadySelected = new Set(form.oldJewelleryExchanges.map(exchange => exchange.holdingId));
    const available = holdings.find(holding =>
      holding.id !== holdingId && !soldHoldingIds.has(holding.id) && !alreadySelected.has(holding.id)
    );
    if (!available) {
      Alert.alert('No eligible jewellery', 'Add an old jewellery holding first, or remove an existing exchange selection.');
      return;
    }
    setForm(current => ({
      ...current,
      oldJewelleryExchanges: [...current.oldJewelleryExchanges, {
        id: `exchange-${Date.now()}-${Math.round(Math.random() * 100000)}`,
        holdingId: available.id,
        soldDate: today,
        saleMethod: 'asIs',
        meltedGrams: '',
        soldAtRate: '',
      }],
    }));
  }, [form.oldJewelleryExchanges, holdings, holdingId, soldHoldingIds, today]);

  const handleExchangeDateChange = useCallback((exchangeId, event, selectedDate) => {
    if (Platform.OS === 'android') setExchangeDatePickerId(null);
    if (event.type === 'dismissed' || !selectedDate) return;
    updateExchange(exchangeId, { soldDate: formatHoldingDate(selectedDate) });
  }, [updateExchange]);

  const handlePickBills = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (!result.canceled) {
      await addAttachments('bill', result.assets);
    }
  }, [addAttachments]);

  const handlePickJewelleryPhotos = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Please allow photo library access to upload jewellery pictures.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.85,
      selectionLimit: 10,
    });

    if (!result.canceled) {
      await addAttachments('photo', result.assets);
    }
  }, [addAttachments]);

  // Auto-fill current rate
  const autofillRate = useCallback(() => {
    const rate = getRateForCarat(form.carat);
    if (rate) set('boughtGramRate', rate.toString());
  }, [form.carat, getRateForCarat, set]);

  // Computed breakdown
  const computed = useCallback(() => {
    const grams = parseFloat(form.grams) || 0;
    const gramRate = parseFloat(form.boughtGramRate) || 0;
    const otherChargesAmount = parseFloat(form.otherChargesAmount) || 0;

    // Calculate making charges first (on base rate)
    let makingAmount = 0;
    let goldValueBeforeMaking = grams * gramRate;
    if (form.makingChargeType === 'percent') {
      makingAmount = goldValueBeforeMaking * (parseFloat(form.makingChargePercent) || 0) / 100;
    } else {
      makingAmount = parseFloat(form.makingChargeFixed) || 0;
    }

    // Calculate discount based on where it's applied
    let discountAmount = 0;
    let rateAfterDiscount = gramRate;
    let goldValue = goldValueBeforeMaking;

    if (form.discountAppliedOn === 'baseRate') {
      // Discount applied to base rate per gram
      if (form.discountType === 'percent') {
        discountAmount = gramRate * (parseFloat(form.discountPercent) || 0) / 100;
      } else {
        discountAmount = parseFloat(form.discountFixed) || 0;
      }
      rateAfterDiscount = Math.max(0, gramRate - discountAmount);
      goldValue = grams * rateAfterDiscount;
    } else if (form.discountAppliedOn === 'goldWithMaking') {
      // Discount applied to gold value + making charges
      const goldWithMaking = goldValueBeforeMaking + makingAmount;
      if (form.discountType === 'percent') {
        discountAmount = goldWithMaking * (parseFloat(form.discountPercent) || 0) / 100;
      } else {
        discountAmount = parseFloat(form.discountFixed) || 0;
      }
      goldValue = Math.max(0, goldWithMaking - discountAmount);
    }

    const subtotalBeforeOtherCharges = form.discountAppliedOn === 'goldWithMaking'
      ? goldValue
      : (goldValue + makingAmount);
    const subtotal = subtotalBeforeOtherCharges + otherChargesAmount;
    const gstAmount = form.includeGst ? subtotal * GST_RATE / 100 : 0;
    const total = subtotal + gstAmount;

    return {
      gramRate,
      goldValueBeforeMaking,
      makingAmount,
      discountAmount,
      rateAfterDiscount,
      goldValue,
      otherChargesAmount,
      subtotalBeforeOtherCharges,
      subtotal,
      gstAmount,
      total,
    };
  }, [form]);

  const handleSave = useCallback(async () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Name / description is required.';
    if (!form.grams || parseFloat(form.grams) <= 0) nextErrors.grams = 'Enter a weight greater than 0 grams.';
    if (!form.boughtGramRate || parseFloat(form.boughtGramRate) <= 0) {
      nextErrors.boughtGramRate = 'Enter a purchase rate greater than 0.';
    }
    if (!parseHoldingDate(form.purchaseDate)) nextErrors.purchaseDate = 'Select a valid purchase date.';

    if (Object.keys(nextErrors).length > 0) {
      setValidationErrors(nextErrors);
      scrollToFirstError(nextErrors);
      return;
    }

    const exchangeIds = new Set();
    for (const exchange of form.oldJewelleryExchanges) {
      const oldHolding = holdings.find(item => item.id === exchange.holdingId);
      const saleWeight = exchange.saleMethod === 'melted'
        ? parseFloat(exchange.meltedGrams)
        : oldHolding?.grams;
      if (!oldHolding || exchangeIds.has(exchange.holdingId)) {
        const errors = { oldJewellery: 'Choose a different saved holding for each exchange.' };
        setValidationErrors(errors);
        scrollToFirstError(errors);
        return;
      }
      if (!parseHoldingDate(exchange.soldDate) || !saleWeight || saleWeight <= 0 || saleWeight > oldHolding.grams || !(parseFloat(exchange.soldAtRate) > 0)) {
        const errors = { oldJewellery: 'Enter a valid sold date, sale price, and melted weight (when applicable).' };
        setValidationErrors(errors);
        scrollToFirstError(errors);
        return;
      }
      exchangeIds.add(exchange.holdingId);
    }

    const c = computed();
    const holding = {
      name: form.name.trim(),
      huid: form.huid.trim(),
      hallmarkingDate: form.hallmarkingDate || null,
      storeId: form.storeId || null,
      carat: form.carat,
      grams: parseFloat(form.grams),
      jewelryType: form.jewelryType,
      purchaseDate: form.purchaseDate,
      boughtGramRate: parseFloat(form.boughtGramRate),
      discountType: form.discountType,
      discountPercent: parseFloat(form.discountPercent) || 0,
      discountFixed: parseFloat(form.discountFixed) || 0,
      discountAppliedOn: form.discountAppliedOn,
      makingChargeType: form.makingChargeType,
      makingChargePercent: parseFloat(form.makingChargePercent) || 0,
      makingChargeFixed: parseFloat(form.makingChargeFixed) || 0,
      otherChargesLabel: form.otherChargesLabel.trim(),
      otherChargesAmount: parseFloat(form.otherChargesAmount) || 0,
      includeGst: form.includeGst,
      notes: form.notes.trim(),
      attachments: form.attachments,
      oldJewelleryExchanges: form.oldJewelleryExchanges.map(exchange => {
        const oldHolding = holdings.find(item => item.id === exchange.holdingId);
        const saleWeight = exchange.saleMethod === 'melted'
          ? parseFloat(exchange.meltedGrams)
          : oldHolding.grams;
        const soldAtRate = parseFloat(exchange.soldAtRate);
        return {
          id: exchange.id,
          holdingId: oldHolding.id,
          sourceName: oldHolding.name,
          soldDate: exchange.soldDate,
          saleMethod: exchange.saleMethod,
          meltedGrams: exchange.saleMethod === 'melted' ? saleWeight : null,
          soldAtRate,
          totalReceived: Math.round(saleWeight * soldAtRate),
        };
      }),
      // Precomputed
      goldValue: Math.round(c.goldValue),
      makingAmount: Math.round(c.makingAmount),
      gstAmount: Math.round(c.gstAmount),
      totalCostWithAll: Math.round(c.total),
    };

    if (isEditing) {
      await updateHolding(holdingId, holding);
    } else {
      await addHolding(holding);
    }
    navigation.goBack();
  }, [form, computed, isEditing, holdingId, updateHolding, addHolding, navigation, holdings, scrollToFirstError]);

  const c = computed();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: COLORS.bg }}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>✕ CANCEL</Text>
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>{isEditing ? 'EDIT HOLDING' : 'ADD HOLDING'}</Text>
        <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
          <Text style={styles.saveBtnText}>{isEditing ? 'UPDATE ✓' : 'SAVE ✓'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Name */}
        <InputField
          label="NAME / DESCRIPTION"
          value={form.name}
          onChange={v => setField('name', v)}
          placeholder="e.g. Mangalsutra, Gold Coin 5g"
          required
          error={validationErrors.name}
          onLayout={setFieldLayout('name')}
        />

        {/* Carat */}
        <OptionPicker label="CARAT / PURITY" options={CARATS} value={form.carat} onChange={v => set('carat', v)} />

        {/* Jewelry Type */}
        <OptionPicker label="TYPE" options={types.map(type => type.name)} value={form.jewelryType} onChange={v => set('jewelryType', v)} />

        {/* Weight */}
        <InputField
          label="WEIGHT"
          value={form.grams}
          onChange={v => setField('grams', v)}
          placeholder="e.g. 10.5"
          keyboardType="decimal-pad"
          suffix="grams"
          required
          error={validationErrors.grams}
          onLayout={setFieldLayout('grams')}
        />

        {/* Purchase Date */}
        <View style={styles.field} onLayout={setFieldLayout('purchaseDate')}>
          <FieldLabel
            label="DATE OF PURCHASE"
            required
          />
          <TouchableOpacity
            style={styles.inputRow}
            onPress={() => setShowPurchaseDatePicker(current => !current)}
            activeOpacity={0.7}
          >
            <Text style={styles.dateInputText}>{form.purchaseDate}</Text>
            <Text style={styles.dateFormatHint}>dd/MM/yyyy</Text>
          </TouchableOpacity>
          {validationErrors.purchaseDate ? (
            <Text style={styles.fieldError}>{validationErrors.purchaseDate}</Text>
          ) : null}
          {showPurchaseDatePicker ? (
            <View style={styles.datePickerWrap}>
              <DateTimePicker
                value={parseHoldingDate(form.purchaseDate) || new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                maximumDate={new Date()}
                onChange={handlePurchaseDateChange}
              />
              {Platform.OS === 'ios' ? (
                <TouchableOpacity
                  style={styles.datePickerDoneBtn}
                  onPress={() => setShowPurchaseDatePicker(false)}
                >
                  <Text style={styles.datePickerDoneText}>DONE</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.field}>
          <View style={styles.fieldLabelRow}>
            <Text style={styles.fieldLabel}>PURCHASE FROM</Text>
            <TouchableOpacity onPress={() => navigation.navigate('StoreMaster')} style={styles.autofillBtn}>
              <Text style={styles.autofillText}>MANAGE STORES</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.inputRow} onPress={() => setStoreMenuVisible(true)} activeOpacity={0.7}>
            <Text style={[styles.dateInputText, !selectedStore && { color: COLORS.muted }]}>
              {selectedStore?.name || 'Select store (optional)'}
            </Text>
            <Text style={styles.dateFormatHint}>▾</Text>
          </TouchableOpacity>
        </View>

        <InputField
          label="HUID / HALLMARK ID"
          value={form.huid}
          onChange={v => set('huid', v.toUpperCase())}
          placeholder="e.g. HUID1234567890"
        />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>DATE OF HALLMARKING</Text>
          <TouchableOpacity
            style={styles.inputRow}
            onPress={() => setShowHallmarkingDatePicker(current => !current)}
            activeOpacity={0.7}
          >
            <Text style={[styles.dateInputText, !form.hallmarkingDate && { color: COLORS.muted }]}>
              {form.hallmarkingDate || 'Select date (optional)'}
            </Text>
            <Text style={styles.dateFormatHint}>dd/MM/yyyy</Text>
          </TouchableOpacity>
          {showHallmarkingDatePicker ? (
            <View style={styles.datePickerWrap}>
              <DateTimePicker
                value={parseHoldingDate(form.hallmarkingDate) || new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                maximumDate={new Date()}
                onChange={handleHallmarkingDateChange}
              />
              {Platform.OS === 'ios' ? (
                <TouchableOpacity style={styles.datePickerDoneBtn} onPress={() => setShowHallmarkingDatePicker(false)}>
                  <Text style={styles.datePickerDoneText}>DONE</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Purchase Rate */}
        <View style={styles.field} onLayout={setFieldLayout('boughtGramRate')}>
          <View style={styles.fieldLabelRow}>
            <View style={styles.fieldLabelRowLabel}>
              <Text style={styles.fieldLabel}>
                PURCHASE RATE (per gram)<Text style={styles.requiredMark}> *</Text>
              </Text>
            </View>
            {liveRates && (
              <TouchableOpacity onPress={autofillRate} style={styles.autofillBtn}>
                <Text style={styles.autofillText}>USE TODAY'S RATE</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.inputRow}>
            <Text style={styles.inputPrefix}>₹</Text>
            <TextInput
              style={[styles.input, { paddingLeft: 8 }]}
              value={form.boughtGramRate}
              onChangeText={v => setField('boughtGramRate', v)}
              placeholder="e.g. 6500"
              placeholderTextColor={COLORS.muted}
              keyboardType="decimal-pad"
            />
          </View>
          {validationErrors.boughtGramRate ? (
            <Text style={styles.fieldError}>{validationErrors.boughtGramRate}</Text>
          ) : null}
          {liveRates && (
            <Text style={styles.fieldHint}>
              Current {form.carat} rate: {formatINR(getRateForCarat(form.carat))}/g
            </Text>
          )}
        </View>


        {/* Making Charges */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>MAKING CHARGES</Text>
          <View style={styles.toggleRow}>
            {['percent', 'fixed'].map(t => (
              <TouchableOpacity
                key={t}
                style={[styles.toggleBtn, form.makingChargeType === t && styles.toggleBtnActive]}
                onPress={() => set('makingChargeType', t)}
              >
                <Text style={[styles.toggleText, form.makingChargeType === t && styles.toggleTextActive]}>
                  {t === 'percent' ? '% of Gold' : 'Fixed ₹'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {form.makingChargeType === 'percent' ? (
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={form.makingChargePercent}
                onChangeText={v => set('makingChargePercent', v)}
                placeholder="12"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
              />
              <Text style={styles.inputSuffix}>%</Text>
            </View>
          ) : (
            <View style={styles.inputRow}>
              <Text style={styles.inputPrefix}>₹</Text>
              <TextInput
                style={[styles.input, { paddingLeft: 8 }]}
                value={form.makingChargeFixed}
                onChangeText={v => set('makingChargeFixed', v)}
                placeholder="e.g. 2000"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
              />
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>OTHER CHARGES (Optional)</Text>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={form.otherChargesLabel}
              onChangeText={v => set('otherChargesLabel', v)}
              placeholder="e.g. Stone charges, packing, labour"
              placeholderTextColor={COLORS.muted}
            />
          </View>
          <View style={[styles.inputRow, { marginTop: 10 }]}>
            <Text style={styles.inputPrefix}>{'\u20B9'}</Text>
            <TextInput
              style={[styles.input, { paddingLeft: 8 }]}
              value={form.otherChargesAmount}
              onChangeText={v => set('otherChargesAmount', v)}
              placeholder="e.g. 500"
              placeholderTextColor={COLORS.muted}
              keyboardType="decimal-pad"
            />
          </View>
        </View>


        {/* Discount */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>DISCOUNT (Optional)</Text>
          <View style={styles.toggleRow}>
            {['percent', 'fixed'].map(t => (
              <TouchableOpacity
                key={t}
                style={[styles.toggleBtn, form.discountType === t && styles.toggleBtnActive]}
                onPress={() => set('discountType', t)}
              >
                <Text style={[styles.toggleText, form.discountType === t && styles.toggleTextActive]}>
                  {t === 'percent' ? '% Off' : 'Fixed ₹'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {form.discountType === 'percent' ? (
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={form.discountPercent}
                onChangeText={v => set('discountPercent', v)}
                placeholder="0"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
              />
              <Text style={styles.inputSuffix}>%</Text>
            </View>
          ) : (
            <View style={styles.inputRow}>
              <Text style={styles.inputPrefix}>₹</Text>
              <TextInput
                style={[styles.input, { paddingLeft: 8 }]}
                value={form.discountFixed}
                onChangeText={v => set('discountFixed', v)}
                placeholder="e.g. 100"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
              />
            </View>
          )}
          <Text style={styles.fieldLabel} style={{ fontSize: 10, marginTop: 12, marginBottom: 8 }}>Apply Discount On:</Text>
          <View style={styles.toggleRow}>
            {[
              { value: 'baseRate', label: 'Base Rate' },
              { value: 'goldWithMaking', label: 'Gold + Making' },
            ].map(t => (
              <TouchableOpacity
                key={t.value}
                style={[styles.toggleBtn, form.discountAppliedOn === t.value && styles.toggleBtnActive]}
                onPress={() => set('discountAppliedOn', t.value)}
              >
                <Text style={[styles.toggleText, form.discountAppliedOn === t.value && styles.toggleTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {parseFloat(form.boughtGramRate) > 0 && form.discountAppliedOn === 'baseRate' && (
            <Text style={styles.fieldHint}>
              Rate after discount: {formatINR(Math.max(0, parseFloat(form.boughtGramRate) - (form.discountType === 'percent' ? parseFloat(form.boughtGramRate) * (parseFloat(form.discountPercent) || 0) / 100 : parseFloat(form.discountFixed) || 0)))}/g
            </Text>
          )}
        </View>
        
        {/* GST Toggle */}
        <View style={styles.field}>
          <TouchableOpacity
            style={styles.gstToggle}
            onPress={() => set('includeGst', !form.includeGst)}
            activeOpacity={0.7}
          >
            <View style={[styles.checkbox, form.includeGst && styles.checkboxActive]}>
              {form.includeGst && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.gstLabel}>Include GST @ 3%</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.field} onLayout={setFieldLayout('oldJewellery')}>
          <View style={styles.fieldLabelRow}>
            <View style={styles.fieldLabelRowLabel}>
              <Text style={[styles.fieldLabel, styles.exchangeFieldLabel]}>OLD JEWELLERY EXCHANGE</Text>
            </View>
            <TouchableOpacity style={[styles.autofillBtn, styles.addOldJewelleryBtn]} onPress={addOldJewelleryExchange}>
              <Text style={styles.autofillText}>+ ADD</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.fieldHint, { marginTop: -8, marginBottom: 12 }]}>
            Link jewellery used for this purchase. Linked items become old jewellery and are removed from your active portfolio.
          </Text>
          {form.oldJewelleryExchanges.map(exchange => {
            const linkedToThisHolding = new Set(form.oldJewelleryExchanges.map(item => item.holdingId));
            const candidates = holdings.filter(holding =>
              holding.id !== holdingId &&
              // Keep all items linked to this holding visible while editing.
              // Items sold through another holding remain unavailable.
              (!soldHoldingIds.has(holding.id) || linkedToThisHolding.has(holding.id))
            );
            return (
              <OldJewelleryExchangeCard
                key={exchange.id}
                exchange={exchange}
                candidates={candidates}
                onChange={updates => updateExchange(exchange.id, updates)}
                onRemove={() => removeExchange(exchange.id)}
                showDatePicker={exchangeDatePickerId === exchange.id}
                onToggleDatePicker={() => setExchangeDatePickerId(current => current === exchange.id ? null : exchange.id)}
                onDateChange={(event, date) => handleExchangeDateChange(exchange.id, event, date)}
              />
            );
          })}
          {validationErrors.oldJewellery ? (
            <Text style={styles.fieldError}>{validationErrors.oldJewellery}</Text>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>BILLS & PHOTOS</Text>
          <View style={styles.attachmentActionRow}>
            <TouchableOpacity style={styles.attachmentActionBtn} onPress={handlePickBills}>
              <Text style={styles.attachmentActionText}>+ ADD BILLS</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachmentActionBtn} onPress={handlePickJewelleryPhotos}>
              <Text style={styles.attachmentActionText}>+ ADD JEWELLERY PICS</Text>
            </TouchableOpacity>
          </View>
          {form.attachments.length > 0 ? (
            <View style={styles.attachmentList}>
              {form.attachments.map(attachment => (
                <View key={attachment.id} style={styles.attachmentItem}>
                  {isImageAttachment(attachment) ? (
                    <Image
                      source={{ uri: getAttachmentPreviewUri(attachment) }}
                      style={styles.attachmentThumb}
                    />
                  ) : (
                    <View style={styles.attachmentFileBadge}>
                      <Text style={styles.attachmentFileBadgeText}>PDF</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attachmentName}>{attachment.name}</Text>
                    <Text style={styles.attachmentMeta}>
                      {isImageAttachment(attachment) ? 'Jewellery photo' : 'Bill / receipt'}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => removeAttachment(attachment.id)}>
                    <Text style={styles.attachmentRemove}>REMOVE</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.fieldHint}>Attach receipts, bill PDFs, or jewellery photos for future reference.</Text>
          )}
        </View>

        {/* Notes */}
        <InputField
          label="NOTES (Optional)"
          value={form.notes}
          onChange={v => set('notes', v)}
          placeholder="e.g. Purchased from Tanishq, Coimbatore"
        />

        {/* Breakdown */}
        {parseFloat(form.grams) > 0 && parseFloat(form.boughtGramRate) > 0 && (
          <BreakdownCard form={form} computed={c} />
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={storeMenuVisible} transparent animationType="fade" onRequestClose={() => setStoreMenuVisible(false)}>
        <Pressable style={styles.storeModalBackdrop} onPress={() => setStoreMenuVisible(false)}>
          <Pressable style={styles.storeModalCard} onPress={() => {}}>
            <View style={styles.fieldLabelRow}>
              <Text style={styles.storeModalTitle}>SELECT STORE</Text>
              <TouchableOpacity onPress={() => { setStoreMenuVisible(false); navigation.navigate('StoreMaster'); }}>
                <Text style={styles.storeManageLink}>MANAGE</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity style={styles.storeOption} onPress={() => { set('storeId', ''); setStoreMenuVisible(false); }}>
                <Text style={styles.storeOptionText}>No store</Text>
                {!form.storeId ? <Text style={styles.storeSelected}>✓</Text> : null}
              </TouchableOpacity>
              {stores.map(store => (
                <TouchableOpacity key={store.id} style={styles.storeOption} onPress={() => { set('storeId', store.id); setStoreMenuVisible(false); }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storeOptionText}>{store.name}</Text>
                    {store.address ? <Text style={styles.storeOptionMeta}>{store.address}</Text> : null}
                  </View>
                  {form.storeId === store.id ? <Text style={styles.storeSelected}>✓</Text> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.surface, paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  backBtn: { paddingVertical: 6, paddingRight: 12 },
  backBtnText: { color: COLORS.danger, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  topBarTitle: { fontSize: 14, fontWeight: '800', color: COLORS.gold, letterSpacing: 2 },
  saveBtn: {
    backgroundColor: COLORS.gold, borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  saveBtnText: { color: '#000', fontWeight: '800', fontSize: 12, letterSpacing: 0.5 },

  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16 },

  field: { marginBottom: 20 },
  fieldLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.gold,
    letterSpacing: 1.5,
  },
  fieldLabelBlock: { marginBottom: 8 },
  fieldLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  fieldLabelRowLabel: { flex: 1 },
  requiredMark: { color: COLORS.danger },
  fieldError: { color: COLORS.danger, fontSize: 11, fontWeight: '600', marginTop: 4 },
  exchangeFieldLabel: { marginRight: 8 },
  fieldHint: { fontSize: 11, color: COLORS.textSub, marginTop: 6 },

  exchangeCard: {
    backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1,
    borderColor: COLORS.goldDark, padding: 12, marginBottom: 12,
  },
  exchangeHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 14,
  },
  exchangeTitle: { color: COLORS.goldLight, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  exchangeTotalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: COLORS.divider, paddingTop: 12, marginTop: 2,
  },
  exchangeTotalLabel: { color: COLORS.textSub, fontSize: 12, fontWeight: '700' },
  exchangeTotalValue: { color: COLORS.goldLight, fontSize: 17, fontWeight: '800' },

  optionRow: { flexDirection: 'row', gap: 8 },
  optionBtn: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: COLORS.card,
  },
  optionBtnActive: { borderColor: COLORS.gold, backgroundColor: '#1A1500' },
  optionText: { fontSize: 13, color: COLORS.textSub, fontWeight: '600' },
  optionTextActive: { color: COLORS.goldLight },

  inputRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: 10,
    borderWidth: 1, borderColor: COLORS.cardBorder,
  },
  input: {
    flex: 1, color: COLORS.text, fontSize: 16,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  inputPrefix: { fontSize: 16, color: COLORS.textSub, paddingLeft: 14 },
  inputSuffix: { fontSize: 14, color: COLORS.textSub, paddingRight: 14 },
  dateInputText: {
    flex: 1, color: COLORS.text, fontSize: 16,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  dateFormatHint: { fontSize: 12, color: COLORS.muted, paddingRight: 14 },
  datePickerWrap: {
    marginTop: 10, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card, overflow: 'hidden',
  },
  datePickerDoneBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 14, paddingVertical: 10,
  },
  datePickerDoneText: {
    color: COLORS.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.5,
  },

  autofillBtn: {
    borderWidth: 1, borderColor: COLORS.goldMuted,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  storeModalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 28 },
  storeModalCard: { maxHeight: '70%', backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.goldDark, padding: 14 },
  storeModalTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, marginBottom: 8 },
  storeManageLink: { color: COLORS.goldLight, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  storeOption: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.divider },
  storeOptionText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  storeOptionMeta: { color: COLORS.textSub, fontSize: 11, marginTop: 3 },
  storeSelected: { color: COLORS.gold, fontSize: 15, fontWeight: '800', marginLeft: 10 },
  addOldJewelleryBtn: { paddingHorizontal: 8, flexShrink: 0 },
  autofillText: { fontSize: 9, color: COLORS.gold, fontWeight: '700', letterSpacing: 0.5 },

  toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  toggleBtn: {
    flex: 1, borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 8, padding: 10, alignItems: 'center',
    backgroundColor: COLORS.card,
  },
  toggleBtnActive: { borderColor: COLORS.gold, backgroundColor: '#1A1500' },
  toggleText: { fontSize: 13, color: COLORS.textSub, fontWeight: '600' },
  toggleTextActive: { color: COLORS.goldLight },

  gstToggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 1.5, borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center',
  },
  checkboxActive: { borderColor: COLORS.gold, backgroundColor: COLORS.gold },
  checkmark: { fontSize: 13, color: '#000', fontWeight: '800' },
  gstLabel: { fontSize: 14, color: COLORS.text },
  attachmentActionRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  attachmentActionBtn: {
    flex: 1, borderWidth: 1, borderColor: COLORS.goldDark,
    borderRadius: 10, paddingVertical: 12, alignItems: 'center',
    backgroundColor: COLORS.card,
  },
  attachmentActionText: { color: COLORS.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  attachmentList: { gap: 8 },
  attachmentItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
  },
  attachmentThumb: {
    width: 56, height: 56, borderRadius: 8,
    backgroundColor: COLORS.surface,
  },
  attachmentFileBadge: {
    width: 56, height: 56, borderRadius: 8,
    backgroundColor: '#1A1500', borderWidth: 1, borderColor: COLORS.goldDark,
    alignItems: 'center', justifyContent: 'center',
  },
  attachmentFileBadgeText: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  attachmentName: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  attachmentMeta: { color: COLORS.textSub, fontSize: 11, marginTop: 4 },
  attachmentRemove: { color: COLORS.danger, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },

  breakdownCard: {
    backgroundColor: COLORS.card, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.goldDark,
    overflow: 'hidden', marginTop: 8,
  },
  breakdownTitle: {
    fontSize: 11, fontWeight: '800', color: COLORS.gold,
    letterSpacing: 2, padding: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  breakdownRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.divider,
  },
  breakdownHighlight: { backgroundColor: '#1A1500' },
  breakdownLabel: { fontSize: 13, color: COLORS.textSub, flex: 1 },
  breakdownValue: { fontSize: 14, fontWeight: '600', color: COLORS.text },
});
