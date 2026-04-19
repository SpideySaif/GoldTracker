import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { formatINR } from '../utils/formatters';
import { formatHoldingDate, parseHoldingDate } from '../utils/holdingDates';

const CARATS = ['24K', '22K', '18K', '14K'];
const JEWELRY_TYPES = ['Necklace', 'Ring', 'Earrings', 'Bracelet', 'Bangle', 'Anklet', 'Pendant', 'Coin', 'Bar', 'Other'];
const GST_RATE = 3; // India gold GST

function OptionPicker({ label, options, value, onChange }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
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
    </View>
  );
}

function InputField({ label, value, onChange, placeholder, keyboardType = 'default', prefix, suffix }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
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
      { label: 'Subtotal (Gold + Making)', value: computed.subtotal },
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
  const { addHolding, updateHolding, holdings, liveRates, getRateForCarat } = useGold();

  const today = formatHoldingDate(new Date());

  const existingHolding = holdingId ? holdings.find(h => h.id === holdingId) : null;
  const isEditing = !!existingHolding;

  const [form, setForm] = useState({
    name: existingHolding?.name || '',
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
    includeGst: existingHolding?.includeGst ?? true,
    notes: existingHolding?.notes || '',
  });
  const [showPurchaseDatePicker, setShowPurchaseDatePicker] = useState(false);

  const set = useCallback((key, val) => setForm(f => ({ ...f, [key]: val })), []);

  const handlePurchaseDateChange = useCallback((event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowPurchaseDatePicker(false);
    }

    if (event.type === 'dismissed' || !selectedDate) {
      return;
    }

    set('purchaseDate', formatHoldingDate(selectedDate));
  }, [set]);

  // Auto-fill current rate
  const autofillRate = useCallback(() => {
    const rate = getRateForCarat(form.carat);
    if (rate) set('boughtGramRate', rate.toString());
  }, [form.carat, getRateForCarat, set]);

  // Computed breakdown
  const computed = useCallback(() => {
    const grams = parseFloat(form.grams) || 0;
    const gramRate = parseFloat(form.boughtGramRate) || 0;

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

    const subtotal = form.discountAppliedOn === 'goldWithMaking' ? goldValue : (goldValue + makingAmount);
    const gstAmount = form.includeGst ? subtotal * GST_RATE / 100 : 0;
    const total = subtotal + gstAmount;

    return {
      gramRate,
      goldValueBeforeMaking,
      makingAmount,
      discountAmount,
      rateAfterDiscount,
      goldValue,
      subtotal,
      gstAmount,
      total,
    };
  }, [form]);

  const handleSave = useCallback(async () => {
    if (!form.name.trim()) return Alert.alert('Required', 'Please enter a name for this holding');
    if (!form.grams || parseFloat(form.grams) <= 0) return Alert.alert('Required', 'Please enter weight in grams');
    if (!form.boughtGramRate || parseFloat(form.boughtGramRate) <= 0) return Alert.alert('Required', 'Please enter purchase rate per gram');
    if (!parseHoldingDate(form.purchaseDate)) return Alert.alert('Required', 'Please select a valid purchase date');

    const c = computed();
    const holding = {
      name: form.name.trim(),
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
      includeGst: form.includeGst,
      notes: form.notes.trim(),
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
  }, [form, computed, isEditing, holdingId, updateHolding, addHolding, navigation]);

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

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Name */}
        <InputField
          label="NAME / DESCRIPTION"
          value={form.name}
          onChange={v => set('name', v)}
          placeholder="e.g. Mangalsutra, Gold Coin 5g"
        />

        {/* Carat */}
        <OptionPicker label="CARAT / PURITY" options={CARATS} value={form.carat} onChange={v => set('carat', v)} />

        {/* Jewelry Type */}
        <OptionPicker label="TYPE" options={JEWELRY_TYPES} value={form.jewelryType} onChange={v => set('jewelryType', v)} />

        {/* Weight */}
        <InputField
          label="WEIGHT"
          value={form.grams}
          onChange={v => set('grams', v)}
          placeholder="e.g. 10.5"
          keyboardType="decimal-pad"
          suffix="grams"
        />

        {/* Purchase Date */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>DATE OF PURCHASE</Text>
          <TouchableOpacity
            style={styles.inputRow}
            onPress={() => setShowPurchaseDatePicker(current => !current)}
            activeOpacity={0.7}
          >
            <Text style={styles.dateInputText}>{form.purchaseDate}</Text>
            <Text style={styles.dateFormatHint}>dd/MM/yyyy</Text>
          </TouchableOpacity>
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

        {/* Purchase Rate */}
        <View style={styles.field}>
          <View style={styles.fieldLabelRow}>
            <Text style={styles.fieldLabel}>PURCHASE RATE (per gram)</Text>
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
              onChangeText={v => set('boughtGramRate', v)}
              placeholder="e.g. 6500"
              placeholderTextColor={COLORS.muted}
              keyboardType="decimal-pad"
            />
          </View>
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
    letterSpacing: 1.5, marginBottom: 8,
  },
  fieldLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  fieldHint: { fontSize: 11, color: COLORS.textSub, marginTop: 6 },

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
