import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { fetchAuthConfig } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { bhkColors } from '../theme/tokens';

interface GoogleSignInButtonProps {
  role?: 'seeker' | 'owner';
  onSuccess: () => void;
  onError: (msg: string) => void;
}

export function GoogleSignInButton({
  role = 'seeker',
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { loginWithGoogle } = useAuth();
  const [clientId, setClientId] = useState<string>(
    () => (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '').trim()
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (clientId) return;
    fetchAuthConfig()
      .then((cfg) => {
        if (cfg.google_client_id) setClientId(cfg.google_client_id.trim());
      })
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    const handleUrl = async (event: { url: string }) => {
      const hash = event.url.split('#')[1] || '';
      const query = event.url.split('?')[1]?.split('#')[0] || '';
      const params = new URLSearchParams(hash || query);
      const accessToken = params.get('access_token');
      const idToken = params.get('id_token');
      if (!accessToken && !idToken) return;

      setLoading(true);
      try {
        await loginWithGoogle({
          id_token: idToken || undefined,
          access_token: accessToken || undefined,
          role,
        });
        onSuccess();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        setLoading(false);
      }
    };

    const sub = Linking.addEventListener('url', (e) => {
      void handleUrl(e);
    });
    return () => sub.remove();
  }, [loginWithGoogle, onError, onSuccess, role]);

  const handlePress = async () => {
    if (!clientId) {
      onError(
        'Google Sign-In needs GOOGLE_OAUTH_CLIENT_ID configured on the backend / EXPO_PUBLIC_GOOGLE_CLIENT_ID.'
      );
      return;
    }
    const redirectUri = Linking.createURL('auth');
    const authUrl =
      'https://accounts.google.com/o/oauth2/v2/auth?' +
      new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'token',
        scope: 'openid email profile',
        prompt: 'select_account',
      }).toString();

    try {
      await Linking.openURL(authUrl);
    } catch {
      onError('Could not open browser for Google Sign-In.');
    }
  };

  return (
    <Pressable style={styles.btn} onPress={() => void handlePress()} disabled={loading}>
      <Ionicons name="logo-google" size={17} color={bhkColors.textPrimary} />
      <Text style={styles.btnText}>{loading ? 'Signing in...' : 'Continue with Google'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '600',
    color: bhkColors.textPrimary,
  },
});
