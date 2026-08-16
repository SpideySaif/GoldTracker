import React, { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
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

  const reset = () => {
    setName('');
    setEditingId(null);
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
    try {
      if (editingId) await updateType(editingId, name);
      else await addType(name);
      closeForm();
    } catch (error) {
      Alert.alert('Could not save type', error.message);
    }
  };

  const edit = type => {
    setEditingId(type.id);
    setName(type.name);
    setFormModalVisible(true);
  };

  const remove = type => {
    if (holdings.some(holding => holding.jewelryType === type.name)) {
      Alert.alert('Type in use', 'This type is linked to a holding. Edit it instead, or update those holdings first.');
      return;
    }
    Alert.alert('Delete type', `Remove “${type.name}”?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteType(type.id);
            if (editingId === type.id) closeForm();
          } catch (error) {
            Alert.alert('Could not delete type', error.message);
          }
        },
      },
    ]);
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
              {type.isDefault ? <Text style={styles.defaultLabel}>DEFAULT</Text> : null}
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
            <Text style={styles.label}>TYPE NAME</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Mangalsutra"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={save}
            />
            <View style={styles.formActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeForm}><Text style={styles.cancelText}>CANCEL</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveText}>{editingId ? 'UPDATE TYPE' : 'SAVE TYPE'}</Text></TouchableOpacity>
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
  input: { color: COLORS.text, fontSize: 14, backgroundColor: COLORS.surface, borderRadius: 8, borderWidth: 1, borderColor: COLORS.cardBorder, paddingHorizontal: 12, paddingVertical: 10 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 }, cancelBtn: { paddingHorizontal: 12, paddingVertical: 10 }, cancelText: { color: COLORS.textSub, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, saveText: { color: '#000', fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 10 }, empty: { color: COLORS.textSub, fontSize: 13 },
  typeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder, padding: 13, marginBottom: 8 },
  typeInfo: { flex: 1 }, typeName: { color: COLORS.text, fontSize: 15, fontWeight: '700' }, defaultLabel: { color: COLORS.textSub, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginTop: 3 },
  actionBtn: { paddingLeft: 12, paddingVertical: 8 }, editText: { color: COLORS.gold, fontSize: 10, fontWeight: '800' }, deleteText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: COLORS.goldDark, padding: 18 },
});
