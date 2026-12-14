import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandIntroOverlay } from '../src/components/BrandIntroOverlay';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { bhkColors } from '../src/theme/tokens';

function RootGate() {
  const { isLoading } = useAuth();
  const [introDone, setIntroDone] = useState(false);

  return (
    <>
      <StatusBar style={introDone ? 'dark' : 'light'} />

      {isLoading ? (
        <View style={styles.gateScreen}>
          <ActivityIndicator color={bhkColors.primary} />
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
          <Stack.Screen name="flats/index" />
          <Stack.Screen name="flats/[id]" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="owner" />
          <Stack.Screen name="admin" />
        </Stack>
      )}

      {!introDone && <BrandIntroOverlay onFinish={() => setIntroDone(true)} />}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gateScreen: {
    flex: 1,
    backgroundColor: bhkColors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
