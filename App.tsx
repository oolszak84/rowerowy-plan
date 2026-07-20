import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, EmptyState } from './src/components/ui';
import { AppProvider, useApp } from './src/context/AppContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { ProductsScreen } from './src/screens/ProductsScreen';
import { RideScreen } from './src/screens/RideScreen';
import { colors, radius, spacing } from './src/theme';
import { AppTab } from './src/types';

const tabs: Array<{
  id: AppTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: 'home', label: 'Start', icon: 'home-outline', activeIcon: 'home' },
  { id: 'plan', label: 'Plan', icon: 'map-outline', activeIcon: 'map' },
  { id: 'ride', label: 'Jazda', icon: 'bicycle-outline', activeIcon: 'bicycle' },
  { id: 'products', label: 'Zapasy', icon: 'basket-outline', activeIcon: 'basket' },
  { id: 'more', label: 'Więcej', icon: 'grid-outline', activeIcon: 'grid' },
];

function LoadingScreen() {
  return (
    <View style={styles.loading}>
      <View style={styles.loadingLogo}>
        <Ionicons color={colors.white} name="bicycle" size={42} />
      </View>
      <Text style={styles.loadingTitle}>Rowerowy Plan</Text>
      <Text style={styles.loadingText}>Przygotowujemy Twoją jazdę…</Text>
    </View>
  );
}

function BottomBar({ current, onChange }: { current: AppTab; onChange: (tab: AppTab) => void }) {
  const insets = useSafeAreaInsets();
  const { activeSession } = useApp();
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((tab) => {
        const selected = tab.id === current;
        const isRide = tab.id === 'ride';
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            key={tab.id}
            onPress={() => onChange(tab.id)}
            style={styles.tab}
          >
            <View style={[isRide && styles.rideTabIcon, isRide && selected && styles.rideTabIconActive]}>
              <Ionicons
                color={isRide ? colors.white : selected ? colors.primary : colors.muted}
                name={selected ? tab.activeIcon : tab.icon}
                size={isRide ? 25 : 22}
              />
              {isRide && activeSession ? <View style={styles.liveDot} /> : null}
            </View>
            <Text style={[styles.tabLabel, selected && styles.tabLabelActive, isRide && styles.rideLabel]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function AppShell() {
  const { loading, error, refresh, activeSession } = useApp();
  const [tab, setTab] = useState<AppTab>(activeSession ? 'ride' : 'home');

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab === 'home') return false;
      setTab('home');
      return true;
    });
    return () => subscription.remove();
  }, [tab]);

  if (loading) return <LoadingScreen />;
  if (error) {
    return (
      <View style={styles.errorScreen}>
        <Card>
          <EmptyState
            icon="warning"
            title="Nie udało się otworzyć aplikacji"
            description={error}
            action={<Button label="Spróbuj ponownie" onPress={() => void refresh()} />}
          />
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.app}>
      {tab === 'home' ? <HomeScreen setTab={setTab} /> : null}
      {tab === 'plan' ? <PlanScreen setTab={setTab} /> : null}
      {tab === 'ride' ? <RideScreen setTab={setTab} /> : null}
      {tab === 'products' ? <ProductsScreen /> : null}
      {tab === 'more' ? <MoreScreen /> : null}
      <BottomBar current={tab} onChange={setTab} />
      <StatusBar style="dark" />
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.app}>
      <SafeAreaProvider>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, gap: spacing.sm },
  loadingLogo: { width: 82, height: 82, borderRadius: 27, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  loadingTitle: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  loadingText: { color: colors.muted, fontSize: 13 },
  errorScreen: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.background },
  tabBar: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    minHeight: 68,
    paddingTop: 8,
    paddingHorizontal: 3,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  tabLabelActive: { color: colors.primary, fontWeight: '900' },
  rideLabel: { marginTop: 1 },
  rideTabIcon: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center', marginTop: -20 },
  rideTabIconActive: { backgroundColor: colors.accent },
  liveDot: { position: 'absolute', top: -2, right: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#F95050', borderWidth: 2, borderColor: colors.white },
});
