import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';

export default function TypeMasterScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { types, holdings, addType, updateType, deleteType } = useGold();
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [nameError, setNameError] = useState('');
  const [dialog, setDialog] = useState(null);

  const reset = () => {
    setName('');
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
    if (!name.trim()) {
      setNameError('Type name is required.');
      return;
    }

    const wasEditing = !!editingId;
    try {
      if (editingId) await updateType(editingId, name);
      else await addType(name);
      closeForm();
      setDialog({
        title: wasEditing ? 'Type updated' : 'Type added',
        message: wasEditing ? 'The jewellery type was updated successfully.' : 'The jewellery type was added successfully.',
      });
    } catch (error) {
      setDialog({ title: 'Could not save type', message: error.message || 'Please try again.' });
    }
  };

  const edit = type => {
    setEditingId(type.id);
    setName(type.name);
    setFormModalVisible(true);
  };

  const remove = type => {
    if (holdings.some(holding => holding.jewelryType === type.name)) {
      setDialog({ title: 'Type in use', message: 'This type is linked to a holding. Edit it instead, or update those holdings first.' });
      return;
    }
    setDialog({
      kind: 'confirm',
      title: 'Delete type?',
      message: `Remove “${type.name}”?`,
      type,
    });
  };

  const confirmDelete = async () => {
    const type = dialog?.type;
    setDialog(null);
    if (!type) return;

    try {
      await deleteType(type.id);
      if (editingId === type.id) closeForm();
      setDialog({ title: 'Type deleted', message: 'The jewellery type was deleted successfully.' });
    } catch (error) {
      setDialog({ title: 'Could not delete type', message: error.message || 'Please try again.' });
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>‹ BACK</Text></TouchableOpacity>
        <Text style={styles.title}>TYPE MASTER</Text>
        <TouchableOpacity style={styles.headerAddBtn} onPress={create}><Text style={styles.headerAddText}>+ ADD</Text></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Manage the jewellery types shown when you add or edit a holding. The original types are already set up.</Text>
        <Text style={styles.sectionTitle}>SAVED TYPES ({types.length})</Text>
        {types.length === 0 ? <Text style={styles.empty}>No types saved yet. Tap Add Type to create one.</Text> : types.map(type => (
          <View key={type.id} style={styles.typeCard}>
            <View style={styles.typeInfo}>
              <Text style={styles.typeName}>{type.name}</Text>
              {type.isDefault ? <Text style={styles.builtInLabel}>BUILT-IN</Text> : null}
            </View>
            <TouchableOpacity onPress={() => edit(type)} style={styles.actionBtn}><Text style={styles.editText}>EDIT</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => remove(type)} style={styles.actionBtn}><Text style={styles.deleteText}>DELETE</Text></TouchableOpacity>
          </View>
        ))}
        <View style={{ height: 36 }} />
      </ScrollView>
      <Modal visible={formModalVisible} transparent animationType="slide" onRequestClose={closeForm}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.formTitle}>{editingId ? 'EDIT TYPE' : 'ADD TYPE'}</Text>
            <Text style={styles.label}>TYPE NAME <Text style={styles.requiredMark}>*</Text></Text>
            <TextInput
              style={[styles.input, nameError && styles.inputError]}
              value={name}
              onChangeText={value => { setName(value); setNameError(''); }}
              placeholder="e.g. Mangalsutra"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={save}
            />
            {nameError ? <Text style={styles.fieldError}>{nameError}</Text> : null}
            <View style={styles.formActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeForm}><Text style={styles.cancelText}>CANCEL</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveText}>{editingId ? 'UPDATE TYPE' : 'SAVE TYPE'}</Text></TouchableOpacity>
            </View>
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
  label: { color: COLORS.gold, fontSize: 10, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6 },
  requiredMark: { color: COLORS.danger },
  input: { color: COLORS.text, fontSize: 14, backgroundColor: COLORS.surface, borderRadius: 8, borderWidth: 1, borderColor: COLORS.cardBorder, paddingHorizontal: 12, paddingVertical: 10 },
  inputError: { borderColor: COLORS.danger },
  fieldError: { color: COLORS.danger, fontSize: 11, fontWeight: '600', marginTop: 5 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 }, cancelBtn: { paddingHorizontal: 12, paddingVertical: 10 }, cancelText: { color: COLORS.textSub, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, saveText: { color: '#000', fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 10 }, empty: { color: COLORS.textSub, fontSize: 13 },
  typeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder, padding: 13, marginBottom: 8 },
  typeInfo: { flex: 1 }, typeName: { color: COLORS.text, fontSize: 15, fontWeight: '700' }, builtInLabel: { color: COLORS.textSub, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginTop: 3 },
  actionBtn: { paddingLeft: 12, paddingVertical: 8 }, editText: { color: COLORS.gold, fontSize: 10, fontWeight: '800' }, deleteText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: COLORS.goldDark, padding: 18 },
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
