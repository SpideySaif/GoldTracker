import React, { useState } from 'react';
import {
  Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';

const EMPTY_STORE = {
  name: '', address: '', licenseNo: '', phone: '', email: '', notes: '',
};

function Field({ label, value, onChange, placeholder, keyboardType = 'default', multiline = false }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  );
}

export default function StoreMasterScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { stores, holdings, addStore, updateStore, deleteStore } = useGold();
  const [form, setForm] = useState(EMPTY_STORE);
  const [editingId, setEditingId] = useState(null);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const reset = () => {
    setForm(EMPTY_STORE);
    setEditingId(null);
  };
  const save = async () => {
    if (!form.name.trim()) {
      Alert.alert('Store name required', 'Enter the jeweller or store name.');
      return;
    }
    const store = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    if (editingId) await updateStore(editingId, store);
    else await addStore(store);
    reset();
  };
  const edit = store => {
    setEditingId(store.id);
    setForm({ ...EMPTY_STORE, ...store });
  };
  const remove = store => {
    if (holdings.some(holding => holding.storeId === store.id)) {
      Alert.alert('Store in use', 'This store is linked to a holding. Change the holding first, or edit this store instead.');
      return;
    }
    Alert.alert('Delete store', `Remove “${store.name}”?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteStore(store.id); } catch (error) { Alert.alert('Could not delete store', error.message); }
      } },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>‹ BACK</Text></TouchableOpacity>
        <Text style={styles.title}>STORE MASTER</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Save jeweller details once, then select them when adding a holding.</Text>
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>{editingId ? 'EDIT STORE' : 'ADD STORE'}</Text>
          <Field label="STORE / JEWELLER NAME" value={form.name} onChange={value => set('name', value)} placeholder="e.g. Tanishq" />
          <Field label="ADDRESS" value={form.address} onChange={value => set('address', value)} placeholder="Store address" multiline />
          <Field label="LICENSE NO." value={form.licenseNo} onChange={value => set('licenseNo', value)} placeholder="Optional licence number" />
          <Field label="PHONE" value={form.phone} onChange={value => set('phone', value)} placeholder="Optional phone number" keyboardType="phone-pad" />
          <Field label="EMAIL" value={form.email} onChange={value => set('email', value)} placeholder="Optional email address" keyboardType="email-address" />
          <Field label="OTHER INFORMATION" value={form.notes} onChange={value => set('notes', value)} placeholder="Anything else about this jeweller" multiline />
          <View style={styles.formActions}>
            {editingId ? <TouchableOpacity style={styles.cancelBtn} onPress={reset}><Text style={styles.cancelText}>CANCEL</Text></TouchableOpacity> : null}
            <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveText}>{editingId ? 'UPDATE STORE' : 'SAVE STORE'}</Text></TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionTitle}>SAVED STORES</Text>
        {stores.length === 0 ? <Text style={styles.empty}>No stores saved yet.</Text> : stores.map(store => (
          <View key={store.id} style={styles.storeCard}>
            <TouchableOpacity style={styles.storeInfo} onPress={() => edit(store)}>
              <Text style={styles.storeName}>{store.name}</Text>
              {[store.address, store.licenseNo && `Licence: ${store.licenseNo}`, store.phone].filter(Boolean).map(value => <Text key={value} style={styles.storeMeta}>{value}</Text>)}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => remove(store)} style={styles.deleteBtn}><Text style={styles.deleteText}>DELETE</Text></TouchableOpacity>
          </View>
        ))}
        <View style={{ height: 36 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  back: { color: COLORS.gold, fontSize: 12, fontWeight: '700' }, title: { color: COLORS.gold, fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
  content: { padding: 16 }, intro: { color: COLORS.textSub, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  formCard: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.cardBorder, padding: 14 },
  formTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 14 },
  field: { marginBottom: 13 }, label: { color: COLORS.gold, fontSize: 10, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6 },
  input: { color: COLORS.text, fontSize: 14, backgroundColor: COLORS.surface, borderRadius: 8, borderWidth: 1, borderColor: COLORS.cardBorder, paddingHorizontal: 12, paddingVertical: 10 }, inputMultiline: { minHeight: 72 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 }, cancelBtn: { paddingHorizontal: 12, paddingVertical: 10 }, cancelText: { color: COLORS.textSub, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, saveText: { color: '#000', fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginTop: 22, marginBottom: 10 }, empty: { color: COLORS.textSub, fontSize: 13 },
  storeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder, padding: 13, marginBottom: 8 }, storeInfo: { flex: 1 }, storeName: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 4 }, storeMeta: { color: COLORS.textSub, fontSize: 12, marginTop: 2 },
  deleteBtn: { paddingLeft: 12, paddingVertical: 8 }, deleteText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
});
