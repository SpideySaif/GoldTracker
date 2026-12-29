import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Linking, Modal, PanResponder, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../utils/theme';

const menuItems = [
  { label: 'Dashboard', route: 'MainTabs', params: { screen: 'Dashboard' } },
  { label: 'Portfolio', route: 'MainTabs', params: { screen: 'Portfolio' } },
  { label: 'Live Rates', route: 'MainTabs', params: { screen: 'Rates' } },
  { label: 'Inflation', route: 'MainTabs', params: { screen: 'Inflation' } },
  { label: 'Backup & Restore', route: 'MainTabs', params: { screen: 'Sync' } },
  { label: 'Store Master', route: 'StoreMaster' },
  { label: 'Type Master', route: 'TypeMaster' },
  { label: 'Privacy Policy', url: 'https://spideysaif.github.io/GoldTracker/privacy-policy.html' },
];

const AppMenuContext = createContext(null);

export function useAppMenu() {
  return useContext(AppMenuContext) || { openMenu: () => {} };
}

export function MenuButton() {
  const { openMenu } = useAppMenu();

  return (
    <TouchableOpacity
      style={styles.menuButton}
      onPress={openMenu}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel="Open side menu"
    >
      <View style={styles.menuLine} />
      <View style={styles.menuLine} />
      <View style={styles.menuLine} />
    </TouchableOpacity>
  );
}

export function AppMenuProvider({ children, navigationRef }) {
  const [visible, setVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const openMenu = useCallback(() => setVisible(true), []);
  const edgeSwipeResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (event, gesture) => (
      gesture.x0 <= 32 && gesture.dx > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy)
    ),
    onPanResponderRelease: (event, gesture) => {
      if (gesture.x0 <= 32 && gesture.dx > 55) setVisible(true);
    },
  }), []);

  const navigate = item => {
    setVisible(false);
    if (item.url) {
      Linking.openURL(item.url);
      return;
    }
    navigationRef.current?.navigate(item.route, item.params);
  };

  return (
    <AppMenuContext.Provider value={{ openMenu }}>
      <View style={styles.appRoot}>
        {children}
        <View style={styles.edgeSwipeArea} {...edgeSwipeResponder.panHandlers} />
      </View>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.modalRoot}>
          <View style={[styles.drawer, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.brandRow}>
              <View>
                <Text style={styles.brand}>GOLD VAULT</Text>
                <Text style={styles.tagline}>Portfolio Tracker</Text>
              </View>
              <TouchableOpacity onPress={() => setVisible(false)} hitSlop={12}>
                <Text style={styles.close}>×</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.divider} />
            {menuItems.map(item => (
              <TouchableOpacity key={item.label} style={styles.item} onPress={() => navigate(item)}>
                <Text style={styles.itemText}>{item.label}</Text>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Pressable style={styles.backdrop} onPress={() => setVisible(false)} />
        </View>
      </Modal>
    </AppMenuContext.Provider>
  );
}

const styles = StyleSheet.create({
  appRoot: { flex: 1 },
  edgeSwipeArea: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 32 },
  menuButton: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.goldDark,
    alignItems: 'center', justifyContent: 'center',
    elevation: 2, marginRight: 10,
  },
  menuLine: {
    width: 16, height: 2, borderRadius: 1,
    backgroundColor: COLORS.goldLight, marginVertical: 2,
  },
  modalRoot: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)' },
  drawer: { width: '82%', maxWidth: 340, backgroundColor: COLORS.surface, paddingHorizontal: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  brand: { color: COLORS.gold, fontSize: 19, fontWeight: '800', letterSpacing: 2 },
  tagline: { color: COLORS.textSub, fontSize: 12, marginTop: 3 },
  close: { color: COLORS.text, fontSize: 30, fontWeight: '300', lineHeight: 32 },
  divider: { height: 1, backgroundColor: COLORS.divider, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 17, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  itemText: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  chevron: { color: COLORS.gold, fontSize: 25, fontWeight: '300' },
});
