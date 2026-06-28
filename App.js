import React, { useEffect, useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  AppState,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';

import { GoldProvider } from './src/context/GoldContext';
import DashboardScreen from './src/screens/DashboardScreen';
import PortfolioScreen from './src/screens/PortfolioScreen';
import AddHoldingScreen from './src/screens/AddHoldingScreen';
import HoldingDetailScreen from './src/screens/HoldingDetailScreen';
import LiveRatesScreen from './src/screens/LiveRatesScreen';
import InflationScreen from './src/screens/InflationScreen';
import BackupScreen from './src/screens/BackupScreen';
import { COLORS } from './src/utils/theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function LockScreen({ status, onUnlockPress, authAvailable }) {
  const statusText = {
    checking: 'Checking device security...',
    prompting: 'Confirm your identity to open GoldVault.',
    failed: authAvailable
      ? 'Unlock failed or was cancelled. Try again with fingerprint, Face ID, or your screen lock.'
      : 'Device authentication is not available on this phone yet.',
  };

  return (
    <View style={styles.lockScreen}>
      <View style={styles.lockCard}>
        <Text style={styles.lockEyebrow}>GOLDVAULT</Text>
        <Text style={styles.lockTitle}>App Locked</Text>
        <Text style={styles.lockBody}>{statusText[status] || statusText.checking}</Text>

        {status !== 'checking' ? (
          <TouchableOpacity style={styles.unlockButton} onPress={onUnlockPress}>
            <Text style={styles.unlockButtonText}>
              {authAvailable ? 'UNLOCK APP' : 'CONTINUE'}
            </Text>
          </TouchableOpacity>
        ) : (
          <ActivityIndicator size="small" color={COLORS.gold} />
        )}
      </View>
    </View>
  );
}

function TabIcon({ name, focused }) {
  const icons = {
    Dashboard: focused ? '◆' : '◇',
    Portfolio: focused ? '▣' : '□',
    Rates: focused ? '▲' : '△',
    Inflation: focused ? '●' : '○',
    Sync: focused ? '◉' : '◎',
  };

  return (
    <Text style={{ fontSize: 18, color: focused ? COLORS.gold : COLORS.muted }}>
      {icons[name]}
    </Text>
  );
}

function TabLabel({ name, focused }) {
  return (
    <Text
      style={{
        fontSize: 10,
        fontWeight: focused ? '700' : '400',
        color: focused ? COLORS.gold : COLORS.muted,
        marginTop: -2,
        letterSpacing: 0.5,
      }}
    >
      {name.toUpperCase()}
    </Text>
  );
}

function MainTabs() {
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopWidth: 0,
          elevation: 0,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.15,
          shadowRadius: 12,
          height: 72 + insets.bottom,
          paddingBottom: 8 + insets.bottom,
          paddingTop: 0,
        },
        tabBarActiveTintColor: COLORS.gold,
        tabBarInactiveTintColor: COLORS.muted,
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarIcon: ({ focused }) => <TabIcon name="Dashboard" focused={focused} />,
          tabBarLabel: ({ focused }) => <TabLabel name="Dashboard" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Portfolio"
        component={PortfolioScreen}
        options={{
          tabBarIcon: ({ focused }) => <TabIcon name="Portfolio" focused={focused} />,
          tabBarLabel: ({ focused }) => <TabLabel name="Portfolio" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Rates"
        component={LiveRatesScreen}
        options={{
          tabBarIcon: ({ focused }) => <TabIcon name="Rates" focused={focused} />,
          tabBarLabel: ({ focused }) => <TabLabel name="Rates" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Inflation"
        component={InflationScreen}
        options={{
          tabBarIcon: ({ focused }) => <TabIcon name="Inflation" focused={focused} />,
          tabBarLabel: ({ focused }) => <TabLabel name="Inflation" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Sync"
        component={BackupScreen}
        options={{
          tabBarIcon: ({ focused }) => <TabIcon name="Sync" focused={focused} />,
          tabBarLabel: ({ focused }) => <TabLabel name="Sync" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

function AppShell() {
  const [lockStatus, setLockStatus] = useState('checking');
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [authAvailable, setAuthAvailable] = useState(false);
  const [lockEnabled, setLockEnabled] = useState(false);
  const appStateRef = useRef(AppState.currentState);
  const authInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const authenticateAsync = async ({ allowFallbackUnlock = true } = {}) => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    setLockStatus('prompting');

    try {
      const [hasHardware, isEnrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);

      if (!hasHardware || !isEnrolled) {
        setAuthAvailable(false);
        setLockEnabled(false);
        setIsUnlocked(true);
        setLockStatus('failed');
        return;
      }

      setLockEnabled(true);
      setAuthAvailable(true);
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock GoldVault',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (result.success) {
        setIsUnlocked(true);
        setLockStatus('prompting');
      } else {
        setIsUnlocked(allowFallbackUnlock);
        setLockStatus('failed');
      }
    } catch (error) {
      console.warn('Local authentication error:', error);
      setLockEnabled(false);
      setAuthAvailable(false);
      setIsUnlocked(true);
      setLockStatus('failed');
    } finally {
      authInFlightRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    const bootstrapAuth = async () => {
      try {
        const [hasHardware, isEnrolled, supportedTypes] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
          LocalAuthentication.supportedAuthenticationTypesAsync(),
        ]);

        if (!mountedRef.current) return;

        const authUsable = hasHardware && isEnrolled && supportedTypes.length > 0;
        setAuthAvailable(authUsable);
        setLockEnabled(authUsable);
        setLockStatus(authUsable ? 'prompting' : 'failed');

        if (!authUsable) {
          setIsUnlocked(true);
          return;
        }

        if (Platform.OS === 'android') {
          setTimeout(() => {
            if (mountedRef.current) {
              setIsUnlocked(false);
              authenticateAsync({ allowFallbackUnlock: true });
            }
          }, 350);
          return;
        }

        setIsUnlocked(false);
        authenticateAsync({ allowFallbackUnlock: true });
      } catch (error) {
        console.warn('Authentication bootstrap error:', error);
        if (mountedRef.current) {
          setLockEnabled(false);
          setAuthAvailable(false);
          setIsUnlocked(true);
          setLockStatus('failed');
        }
      }
    };

    bootstrapAuth();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      if (
        lockEnabled &&
        (previousState === 'background' || previousState === 'inactive') &&
        nextState === 'active'
      ) {
        setIsUnlocked(false);
        authenticateAsync({ allowFallbackUnlock: true });
      }
    });

    return () => subscription.remove();
  }, [lockEnabled]);

  if (lockEnabled && !isUnlocked) {
    return (
      <LockScreen
        status={lockStatus}
        onUnlockPress={() => authenticateAsync({ allowFallbackUnlock: true })}
        authAvailable={authAvailable}
      />
    );
  }

  return (
    <NavigationContainer>
      <StatusBar style="light" />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen
          name="AddHolding"
          component={AddHoldingScreen}
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen
          name="HoldingDetail"
          component={HoldingDetailScreen}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <GoldProvider>
        <AppShell />
      </GoldProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  lockScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  lockCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.goldDark,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  lockEyebrow: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 12,
  },
  lockTitle: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8,
  },
  lockBody: {
    color: COLORS.textSub,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 20,
  },
  unlockButton: {
    width: '100%',
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  unlockButtonText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
