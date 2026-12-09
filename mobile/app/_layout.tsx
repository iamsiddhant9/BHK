import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthPromptModal } from '../src/components/AuthPromptModal';
import { BrandIntroOverlay } from '../src/components/BrandIntroOverlay';
import { AuthProvider } from '../src/context/AuthContext';

export default function RootLayout() {
  const [introDone, setIntroDone] = useState(false);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style={introDone ? 'dark' : 'light'} />
        <AuthPromptModal ready={introDone} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
          <Stack.Screen name="flats/index" />
          <Stack.Screen name="flats/[id]" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="owner" />
          <Stack.Screen name="admin" />
        </Stack>
        {!introDone && <BrandIntroOverlay onFinish={() => setIntroDone(true)} />}
      </AuthProvider>
    </SafeAreaProvider>
  );
}
