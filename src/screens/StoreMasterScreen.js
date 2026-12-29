import React, { useState } from 'react';
import {
  Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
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
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [nameError, setNameError] = useState('');
  const [dialog, setDialog] = useState(null);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const reset = () => {
    setForm(EMPTY_STORE);
    setEditingId(null);
    setNameError('');
  };
  const closeForm = () => {
    reset();
    setFormModalVisible(false);
  };
  const create = () => {
    reset();
    setFormModalVisible(true);
  };
  const save = async () => {
    if (!form.name.trim()) {
      setNameError('Store / jeweller name is required.');
      return;
    }
    const wasEditing = !!editingId;
    const store = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    try {
      if (editingId) await updateStore(editingId, store);
      else await addStore(store);
      closeForm();
      setDialog({
        title: wasEditing ? 'Store updated' : 'Store added',
        message: wasEditing ? 'The store was updated successfully.' : 'The store was added successfully.',
      });
    } catch (error) {
      setDialog({ title: 'Could not save store', message: error.message || 'Please try again.' });
    }
  };
  const edit = store => {
    setEditingId(store.id);
    setForm({ ...EMPTY_STORE, ...store });
    setFormModalVisible(true);
  };
  const remove = store => {
    if (holdings.some(holding => holding.storeId === store.id)) {
      setDialog({ title: 'Store in use', message: 'This store is linked to a holding. Change the holding first, or edit this store instead.' });
      return;
    }
    setDialog({
      kind: 'confirm',
      title: 'Delete store?',
      message: `Remove “${store.name}”?`,
      store,
    });
  };

  const confirmDelete = async () => {
    const store = dialog?.store;
    setDialog(null);
    if (!store) return;

    try {
      await deleteStore(store.id);
      if (editingId === store.id) closeForm();
      setDialog({ title: 'Store deleted', message: 'The store was deleted successfully.' });
    } catch (error) {
      setDialog({ title: 'Could not delete store', message: error.message || 'Please try again.' });
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>‹ BACK</Text></TouchableOpacity>
        <Text style={styles.title}>STORE MASTER</Text>
        <TouchableOpacity style={styles.headerAddBtn} onPress={create}><Text style={styles.headerAddText}>+ ADD</Text></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Save jeweller details once, then select them when adding a holding.</Text>
        <Text style={styles.sectionTitle}>SAVED STORES ({stores.length})</Text>
        {stores.length === 0 ? <Text style={styles.empty}>No stores saved yet. Tap Add Store to create one.</Text> : stores.map(store => (
          <View key={store.id} style={styles.storeCard}>
            <View style={styles.storeInfo}>
              <Text style={styles.storeName}>{store.name}</Text>
              {[store.address, store.licenseNo && `Licence: ${store.licenseNo}`, store.phone].filter(Boolean).map(value => <Text key={value} style={styles.storeMeta}>{value}</Text>)}
            </View>
            <TouchableOpacity onPress={() => edit(store)} style={styles.editBtn}><Text style={styles.editText}>EDIT</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => remove(store)} style={styles.deleteBtn}><Text style={styles.deleteText}>DELETE</Text></TouchableOpacity>
          </View>
        ))}
        <View style={{ height: 36 }} />
      </ScrollView>
      <Modal visible={formModalVisible} transparent animationType="slide" onRequestClose={closeForm}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.formTitle}>{editingId ? 'EDIT STORE' : 'ADD STORE'}</Text>
              <View style={styles.field}>
                <Text style={styles.label}>STORE / JEWELLER NAME <Text style={styles.requiredMark}>*</Text></Text>
                <TextInput
                  style={[styles.input, nameError && styles.inputError]}
                  value={form.name}
                  onChangeText={value => { set('name', value); setNameError(''); }}
                  placeholder="e.g. Tanishq"
                  placeholderTextColor={COLORS.muted}
                />
                {nameError ? <Text style={styles.fieldError}>{nameError}</Text> : null}
              </View>
              <Field label="ADDRESS" value={form.address} onChange={value => set('address', value)} placeholder="Store address" multiline />
              <Field label="LICENSE NO." value={form.licenseNo} onChange={value => set('licenseNo', value)} placeholder="Optional licence number" />
              <Field label="PHONE" value={form.phone} onChange={value => set('phone', value)} placeholder="Optional phone number" keyboardType="phone-pad" />
              <Field label="EMAIL" value={form.email} onChange={value => set('email', value)} placeholder="Optional email address" keyboardType="email-address" />
              <Field label="OTHER INFORMATION" value={form.notes} onChange={value => set('notes', value)} placeholder="Anything else about this jeweller" multiline />
              <View style={styles.formActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={closeForm}><Text style={styles.cancelText}>CANCEL</Text></TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveText}>{editingId ? 'UPDATE STORE' : 'SAVE STORE'}</Text></TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  back: { color: COLORS.gold, fontSize: 12, fontWeight: '700' }, title: { color: COLORS.gold, fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
  content: { padding: 16 }, intro: { color: COLORS.textSub, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  headerAddBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 }, headerAddText: { color: '#000', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  formTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 14 },
  field: { marginBottom: 13 }, label: { color: COLORS.gold, fontSize: 10, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6 },
  requiredMark: { color: COLORS.danger },
  input: { color: COLORS.text, fontSize: 14, backgroundColor: COLORS.surface, borderRadius: 8, borderWidth: 1, borderColor: COLORS.cardBorder, paddingHorizontal: 12, paddingVertical: 10 }, inputError: { borderColor: COLORS.danger }, inputMultiline: { minHeight: 72 },
  fieldError: { color: COLORS.danger, fontSize: 11, fontWeight: '600', marginTop: 5 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 }, cancelBtn: { paddingHorizontal: 12, paddingVertical: 10 }, cancelText: { color: COLORS.textSub, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, saveText: { color: '#000', fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 10 }, empty: { color: COLORS.textSub, fontSize: 13 },
  storeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder, padding: 13, marginBottom: 8 }, storeInfo: { flex: 1 }, storeName: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 4 }, storeMeta: { color: COLORS.textSub, fontSize: 12, marginTop: 2 },
  editBtn: { paddingLeft: 12, paddingVertical: 8 }, editText: { color: COLORS.gold, fontSize: 10, fontWeight: '800' },
  deleteBtn: { paddingLeft: 12, paddingVertical: 8 }, deleteText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { maxHeight: '88%', backgroundColor: COLORS.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: COLORS.goldDark, padding: 18 },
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
});
