import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Alert, Modal, TextInput,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGold } from '../context/GoldContext';
import { COLORS } from '../utils/theme';
import { MenuButton } from '../components/AppMenu';

function formatSyncTime(value) {
  if (!value) return 'Never';

  try {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

export default function BackupScreen() {
  const insets = useSafeAreaInsets();
  const {
    holdings, stores, types,
    backupLoading,
    backupMeta,
    exportBackupAsync,
    exportBackupToDirectoryAsync,
    exportBackupToFileAsync,
    importBackupAsync,
  } = useGold();
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [customFileName, setCustomFileName] = useState('');

  const defaultFileName = useMemo(() => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return `goldvault-backup-${stamp}.json`;
  }, [saveModalVisible]);

  const handleBackup = useCallback(async () => {
    try {
      const result = await exportBackupAsync();
      Alert.alert(
        'Backup ready',
        `${result.holdingsCount} holdings, ${result.storesCount} stores, and ${result.typesCount} types prepared. Choose Google Drive in the share sheet to save the backup file.`
      );
    } catch (error) {
      Alert.alert('Backup failed', error.message || 'Could not create backup file.');
    }
  }, [exportBackupAsync]);

  const handlePickFolderAndSave = useCallback(async () => {
    try {
      const pickedDirectory = await Directory.pickDirectoryAsync();
      if (!pickedDirectory?.uri) return;

      const chosenName = customFileName.trim() || defaultFileName;
      const result = await exportBackupToDirectoryAsync(pickedDirectory.uri, chosenName);
      setSaveModalVisible(false);
      setCustomFileName('');
      Alert.alert(
        'Backup saved',
        `${result.holdingsCount} holdings, ${result.storesCount} stores, and ${result.typesCount} types exported to ${result.fileName}.`
      );
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Could not save the backup to the selected folder.');
    }
  }, [customFileName, defaultFileName, exportBackupToDirectoryAsync]);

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
                Alert.alert('Restore complete', `${result.holdingsCount} holdings, ${result.storesCount} stores, and ${result.typesCount} types restored from backup.`);
              } catch (error) {
                Alert.alert('Restore failed', error.message || 'Could not restore backup file.');
              }
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert('Restore failed', error.message || 'Could not open backup file.');
    }
  }, [importBackupAsync]);

  const handlePickBackupFileToOverwrite = useCallback(async () => {
    try {
      const pickedFile = await File.pickFileAsync(undefined, 'application/json');
      const fileUri = Array.isArray(pickedFile) ? pickedFile[0]?.uri : pickedFile?.uri;
      if (!fileUri) return;

      Alert.alert(
        'Overwrite selected file',
        'This will replace the contents of the selected backup file with a fresh export.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Overwrite',
            style: 'destructive',
            onPress: async () => {
              try {
                const result = await exportBackupToFileAsync(fileUri);
                Alert.alert(
                  'Backup saved',
                  `${result.holdingsCount} holdings, ${result.storesCount} stores, and ${result.typesCount} types exported into ${result.fileName}.`
                );
              } catch (error) {
                Alert.alert('Save failed', error.message || 'Could not overwrite the selected file.');
              }
            },
          },
        ]
      );
    } catch (error) {
      if (
        error?.message?.toLowerCase?.().includes('cancel') ||
        error?.code === 'ERR_CANCELED' ||
        error?.code === 'DOCUMENT_PICKER_CANCELED'
      ) {
        return;
      }

      Alert.alert('Save failed', error.message || 'Could not open the file picker.');
    }
  }, [exportBackupToFileAsync]);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <MenuButton />
          <Text style={styles.headerTitle}>SYNC & BACKUP</Text>
        </View>
        <Text style={styles.headerSub}>Keep the same data across phones using Google Drive backups</Text>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.cardLabel}>LAST SYNCED</Text>
        <Text style={styles.statusValue}>{formatSyncTime(backupMeta?.lastSyncedAt)}</Text>
        <Text style={styles.statusMeta}>Last backup: {formatSyncTime(backupMeta?.lastBackupAt)}</Text>
        <Text style={styles.statusMeta}>Last restore: {formatSyncTime(backupMeta?.lastRestoreAt)}</Text>
        <Text style={styles.statusMeta}>Holdings in this device: {holdings.length}</Text>
        <Text style={styles.statusMeta}>Stores in this device: {stores.length}</Text>
        <Text style={styles.statusMeta}>Types in this device: {types.length}</Text>
      </View>

      <View style={styles.actionsCard}>
        <Text style={styles.cardLabel}>EXPORT FILE</Text>
        <Text style={styles.cardText}>
          Create a full backup file by choosing a folder plus filename, or pick an existing `.json` backup file and overwrite it directly. Backups include stores, types, photos, old-jewellery exchanges, sale details, and manual rates.
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            setCustomFileName(defaultFileName);
            setSaveModalVisible(true);
          }}
          disabled={backupLoading}
        >
          <Text style={styles.primaryBtnText}>SAVE TO CHOSEN FOLDER</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={handlePickBackupFileToOverwrite}
          disabled={backupLoading}
        >
          <Text style={styles.secondaryBtnText}>CHOOSE BACKUP FILE</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtnAlt}
          onPress={handleBackup}
          disabled={backupLoading}
        >
          <Text style={styles.secondaryBtnText}>{backupLoading ? 'WORKING...' : 'OPEN SHARE SHEET'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtnAlt}
          onPress={handleRestore}
          disabled={backupLoading}
        >
          <Text style={styles.secondaryBtnText}>RESTORE FROM FILE</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.cardLabel}>HOW IT WORKS</Text>
        <Text style={styles.infoLine}>1. Tap `Save to Chosen Folder` to pick a folder and file name for a portable backup file.</Text>
        <Text style={styles.infoLine}>2. Or tap `Choose Backup File` to overwrite an existing backup `.json` file you select.</Text>
        <Text style={styles.infoLine}>3. On another phone, install the app and open this Sync tab.</Text>
        <Text style={styles.infoLine}>4. Tap `Restore from File` and choose the saved backup file.</Text>
        <Text style={styles.infoNote}>
          Restoring replaces the current local app data on the device. The exported file is meant for moving data between phones or keeping a copy in any folder you choose.
        </Text>
      </View>

      <View style={{ height: 32 }} />

      <Modal
        visible={saveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardLabel}>SAVE BACKUP FILE</Text>
            <Text style={styles.cardText}>
              Choose the file name first, then pick the folder where the backup should be saved.
            </Text>
            <TextInput
              value={customFileName}
              onChangeText={setCustomFileName}
              placeholder={defaultFileName}
              placeholderTextColor={COLORS.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.fileNameInput}
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handlePickFolderAndSave}
              disabled={backupLoading}
            >
              <Text style={styles.primaryBtnText}>{backupLoading ? 'WORKING...' : 'CHOOSE FOLDER'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtnAlt}
              onPress={() => setSaveModalVisible(false)}
              disabled={backupLoading}
            >
              <Text style={styles.secondaryBtnText}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: 16 },

  header: { paddingVertical: 20 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.gold, letterSpacing: 3 },
  headerSub: { fontSize: 12, color: COLORS.textSub, marginTop: 4, lineHeight: 18 },

  statusCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.goldDark,
    padding: 16, marginBottom: 12,
  },
  actionsCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 16, marginBottom: 12,
  },
  infoCard: {
    backgroundColor: COLORS.card, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    padding: 16,
  },
  cardLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.gold,
    letterSpacing: 1.5, marginBottom: 8,
  },
  statusValue: { fontSize: 24, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  statusMeta: { fontSize: 12, color: COLORS.textSub, marginBottom: 4 },
  cardText: { fontSize: 12, color: COLORS.textSub, lineHeight: 18, marginBottom: 16 },
  primaryBtn: {
    backgroundColor: COLORS.gold, borderRadius: 10,
    paddingVertical: 13, alignItems: 'center', marginBottom: 10,
  },
  primaryBtnText: { color: '#000', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  secondaryBtn: {
    borderWidth: 1, borderColor: COLORS.goldDark,
    borderRadius: 10, paddingVertical: 13, alignItems: 'center',
    backgroundColor: '#1A1500',
  },
  secondaryBtnAlt: {
    borderWidth: 1, borderColor: COLORS.cardBorder,
    borderRadius: 10, paddingVertical: 13, alignItems: 'center',
    backgroundColor: 'transparent', marginTop: 10,
  },
  secondaryBtnText: { color: COLORS.goldLight, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  infoLine: { fontSize: 12, color: COLORS.textSub, lineHeight: 18, marginBottom: 8 },
  infoNote: { fontSize: 12, color: COLORS.muted, lineHeight: 18, marginTop: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.goldDark,
    padding: 16,
  },
  fileNameInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 10,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 14,
    fontSize: 13,
  },
});
