import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bhkColors } from '../../src/theme/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: bhkColors.primary,
        tabBarInactiveTintColor: bhkColors.textSecondary,
        tabBarStyle: {
          backgroundColor: bhkColors.surface,
          borderTopColor: bhkColors.border,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
          height: 58 + Math.max(insets.bottom, 8),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={focused ? bhkColors.primary : bhkColors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="flats"
        options={{
          title: 'Flats',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'business' : 'business-outline'}
              size={21}
              color={focused ? bhkColors.primary : bhkColors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Flatmates',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'people' : 'people-outline'}
              size={22}
              color={focused ? bhkColors.primary : bhkColors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          href: null,
          title: 'Chats',
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={21}
              color={focused ? bhkColors.primary : bhkColors.textSecondary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
