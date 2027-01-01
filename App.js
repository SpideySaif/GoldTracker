import React from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoldProvider } from './src/context/GoldContext';
import DashboardScreen from './src/screens/DashboardScreen';
import PortfolioScreen from './src/screens/PortfolioScreen';
import AddHoldingScreen from './src/screens/AddHoldingScreen';
import HoldingDetailScreen from './src/screens/HoldingDetailScreen';
import LiveRatesScreen from './src/screens/LiveRatesScreen';
import InflationScreen from './src/screens/InflationScreen';
import BackupScreen from './src/screens/BackupScreen';
import StoreMasterScreen from './src/screens/StoreMasterScreen';
import TypeMasterScreen from './src/screens/TypeMasterScreen';
import PrivacyPolicyScreen from './src/screens/PrivacyPolicyScreen';
import { AppMenuProvider } from './src/components/AppMenu';
import { COLORS } from './src/utils/theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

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

export default function App() {
  return (
    <SafeAreaProvider>
      <GoldProvider>
        <NavigationContainer ref={navigationRef}>
          <AppMenuProvider navigationRef={navigationRef}>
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
              <Stack.Screen
                name="StoreMaster"
                component={StoreMasterScreen}
              />
              <Stack.Screen
                name="TypeMaster"
                component={TypeMasterScreen}
              />
              <Stack.Screen
                name="PrivacyPolicy"
                component={PrivacyPolicyScreen}
              />
            </Stack.Navigator>
          </AppMenuProvider>
        </NavigationContainer>
      </GoldProvider>
    </SafeAreaProvider>
  );
}
