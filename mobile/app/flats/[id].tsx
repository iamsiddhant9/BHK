import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createPropertyEnquiry } from '../../src/api/messaging';
import { fetchCostBreakdown, submitPropertyReport } from '../../src/api/moderation';
import {
  DEFAULT_CONTACT_PHONE,
  fetchPropertyDetail,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  toggleSavedProperty,
  type CostSummary,
  type PropertyItem,
} from '../../src/api/properties';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [costBreakdown, setCostBreakdown] = useState<CostSummary | null>(null);
  const [splitCount, setSplitCount] = useState(2);
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchPropertyDetail(id)
      .then((data) => {
        setProperty(data);
        setCostBreakdown(data.cost_summary);
        setSplitCount(data.cost_summary.occupant_divisor || 1);
        setActiveIdx(0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSplitChange = async (count: number) => {
    setSplitCount(count);
    if (!property) return;
    try {
      const updated = await fetchCostBreakdown(property.id, count);
      setCostBreakdown(updated);
    } catch {
      // Ignore transient error
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator color={bhkColors.primary} />
      </SafeAreaView>
    );
  }

  if (error || !property) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.card}>
          <Text style={styles.title}>Listing unavailable</Text>
          <Text style={styles.subtitle}>{error}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const activeImg = property.images[activeIdx] || property.images[0];

  const handleBookmark = async () => {
    if (!user) {
      router.push('/auth');
      return;
    }
    const nextSaved = await toggleSavedProperty(property.id, property.is_saved);
    setProperty((prev) => (prev ? { ...prev, is_saved: nextSaved } : prev));
  };

  const handleEnquiry = async () => {
    if (!user) {
      router.push('/auth');
      return;
    }
    try {
      const created = await createPropertyEnquiry(
        property.id,
        `Hi, I am interested in ${property.title} and would like to schedule a visit.`
      );
      if (created.conversation_id) {
        router.push(`/chat/${created.conversation_id}`);
      } else {
        setNotice('Enquiry sent to property owner.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not send enquiry.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <Pressable
            style={styles.circleBtn}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/flats');
              }
            }}
          >
            <Text style={{ fontSize: 16 }}>←</Text>
          </Pressable>
          <Text style={styles.topTitle}>Property details</Text>
          <Pressable style={styles.circleBtn} onPress={() => void handleBookmark()}>
            <Ionicons
              name={property.is_saved ? 'heart' : 'heart-outline'}
              size={18}
              color={property.is_saved ? bhkColors.primary : bhkColors.textPrimary}
            />
          </Pressable>
        </View>

        <View style={styles.heroBox}>
          {activeImg ? (
            <Pressable style={styles.heroBox} onPress={() => setLightboxOpen(true)}>
              <Image source={{ uri: activeImg.image_url }} style={styles.heroImg} />
              <View style={styles.expandBadge}>
                <Text style={styles.expandBadgeText}>
                  Tap for full photo
                  {property.images.length > 1 ? ` (${activeIdx + 1}/${property.images.length})` : ''}
                </Text>
              </View>
            </Pressable>
          ) : (
            <View style={styles.heroPlaceholder}>
              <Text style={styles.subtitle}>{property.title}</Text>
            </View>
          )}
        </View>

        {property.images.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.thumbRow}>
              {property.images.map((img, idx) => (
                <Pressable
                  key={img.id}
                  onPress={() => setActiveIdx(idx)}
                  style={[styles.thumbBox, idx === activeIdx && styles.thumbActive]}
                >
                  <Image source={{ uri: img.image_url }} style={styles.thumbImg} />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        )}

        {(property.preferred_gender === 'female' || property.preferred_gender === 'male') && (
          <View style={styles.genderPill}>
            <Text style={styles.genderPillText}>
              {property.preferred_gender === 'female' ? 'For Females' : 'For Males'}
            </Text>
          </View>
        )}

        {property.video_url && (
          <Pressable
            style={[styles.warmPill, { alignSelf: 'flex-start' }]}
            onPress={() => {
              if (property.video_url) {
                void Linking.openURL(property.video_url);
              }
            }}
          >
            <Text style={styles.warmPillText}>▶ Watch walkthrough video</Text>
          </Pressable>
        )}

        <View style={styles.statusRow}>
          {property.is_verified ? (
            <View style={styles.verifiedBadge}>
              <Text style={styles.verifiedText}>✓ Owner &amp; address verified</Text>
            </View>
          ) : (
            <View style={styles.warmPill}>
              <Text style={styles.warmPillText}>Active listing</Text>
            </View>
          )}
          <Text style={styles.subtitle}>
            {property.available_rooms} room(s) in {formatBhkLabel(property.bhk_type)}
          </Text>
        </View>

        <Text style={styles.title}>{property.title}</Text>
        <Text style={styles.subtitle}>
          {property.display_address} · {property.locality.city}
        </Text>

        <View style={styles.card}>
          {property.video_url && (
          <Pressable
            style={[styles.warmPill, { alignSelf: 'flex-start' }]}
            onPress={() => {
              if (property.video_url) {
                void Linking.openURL(property.video_url);
              }
            }}
          >
            <Text style={styles.warmPillText}>▶ Watch walkthrough video</Text>
          </Pressable>
        )}

        <View style={styles.statusRow}>
            <Text style={styles.cardHeading}>Complete rental cost</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3, 4].map((count) => (
                <Pressable
                  key={count}
                  onPress={() => void handleSplitChange(count)}
                  style={[
                    styles.warmPill,
                    splitCount === count && { backgroundColor: bhkColors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.warmPillText,
                      splitCount === count && { color: bhkColors.onPrimary, fontWeight: '700' },
                    ]}
                  >
                    {count}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          {costBreakdown && (
            <>
              <View style={styles.costRow}>
                <Text style={styles.costLabel}>Your rent share</Text>
                <Text style={styles.costVal}>{formatINR(costBreakdown.monthly_rent_share)}</Text>
              </View>
              <View style={styles.costRow}>
                <Text style={styles.costLabel}>Society maintenance</Text>
                <Text style={styles.costVal}>{formatINR(costBreakdown.maintenance_share)}</Text>
              </View>
              <View style={styles.costRow}>
                <Text style={styles.costLabel}>Wi-Fi &amp; electricity (est.)</Text>
                <Text style={styles.costVal}>
                  {formatINR(costBreakdown.utilities_estimate_share)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.costRow}>
                <Text style={styles.costTotalLabel}>Total estimated monthly</Text>
                <Text style={styles.costTotalLabel}>
                  {formatINR(costBreakdown.total_estimated_monthly_per_person)}/mo
                </Text>
              </View>
              <View style={styles.costRow}>
                <Text style={styles.subtitle}>Security deposit (your share)</Text>
                <Text style={styles.subtitle}>{formatINR(costBreakdown.deposit_share)}</Text>
              </View>
              <View style={styles.costRow}>
                <Text style={styles.subtitle}>Brokerage &amp; moving (your share)</Text>
                <Text style={styles.subtitle}>
                  {formatINR(costBreakdown.brokerage_share + costBreakdown.moving_and_other_share)}
                </Text>
              </View>
              <View style={styles.costRow}>
                <Text style={styles.costTotalLabel}>Total upfront move-in</Text>
                <Text style={styles.costTotalLabel}>
                  {formatINR(costBreakdown.total_initial_payment_per_person)}
                </Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>Amenities &amp; furnishing</Text>
          <Text style={styles.subtitle}>
            {formatFurnishingLabel(property.furnishing_status)}
            {property.amenities.length > 0
              ? ` · ${property.amenities.map((a) => a.name).join(', ')}`
              : ''}
          </Text>

          <View style={styles.divider} />
          <Text style={styles.cardHeading}>House rules</Text>
          <Text style={styles.subtitle}>
            {property.house_rules.length > 0
              ? property.house_rules.join(' · ')
              : property.description}
          </Text>

          <View style={styles.divider} />
          <Text style={styles.cardHeading}>Nearby transport &amp; college</Text>
          <Text style={styles.subtitle}>
            {property.nearby_landmark || `${property.locality.name}, ${property.locality.city}`}
          </Text>
          <Pressable
            style={[styles.warmPill, { alignSelf: 'flex-start', marginTop: 6 }]}
            onPress={() => {
              const q = encodeURIComponent(`${property.latitude},${property.longitude} (${property.title})`);
              void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
            }}
          >
            <Text style={styles.warmPillText}>Open in Google Maps ↗</Text>
          </Pressable>
        </View>

        <View style={styles.ownerCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardHeading}>
              {property.owner_summary.is_verified ? 'Verified property owner' : 'Property owner'}
            </Text>
            <Text style={styles.subtitle}>
              Contact: {property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Pressable
              style={styles.warmPill}
              onPress={() => {
                const phone = (property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE).replace(
                  /\s+/g,
                  ''
                );
                void Linking.openURL(`tel:${phone}`);
              }}
            >
              <Text style={styles.warmPillText}>
                Call {property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}
              </Text>
            </Pressable>
            <Pressable
              style={styles.warmPill}
              onPress={() => void handleEnquiry()}
            >
              <Text style={styles.warmPillText}>Message</Text>
            </Pressable>
          </View>
        </View>

        {notice && (
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedText}>{notice}</Text>
          </View>
        )}

        <Pressable
          style={styles.primaryBtn}
          onPress={() => void handleEnquiry()}
        >
          <Text style={styles.primaryBtnText}>Schedule visit</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (!user) {
              router.push('/auth');
              return;
            }
            void submitPropertyReport(property.id, 'Reported from mobile listing detail').then(
              () => setNotice('Listing reported for admin review.')
            );
          }}
          style={{ alignItems: 'center', marginTop: 4 }}
        >
          <Text style={{ fontSize: 12, color: bhkColors.textPrimary, fontWeight: '600' }}>
            Last confirmed {new Date(property.last_confirmed_at).toLocaleDateString('en-IN')} ·
            Report listing
          </Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={lightboxOpen && Boolean(activeImg)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxOpen(false)}
      >
        <View style={styles.lightboxBackdrop}>
          <SafeAreaView style={styles.lightboxSafe}>
            <View style={styles.lightboxHeader}>
              <Text style={styles.lightboxCounter}>
                {activeIdx + 1} / {property.images.length}
              </Text>
              <Pressable style={styles.lightboxCloseBtn} onPress={() => setLightboxOpen(false)}>
                <Text style={styles.lightboxCloseText}>✕ Close</Text>
              </Pressable>
            </View>
            {activeImg && (
              <Image
                source={{ uri: activeImg.image_url }}
                style={styles.lightboxImg}
                resizeMode="contain"
              />
            )}
            {property.images.length > 1 && (
              <View style={styles.lightboxNavRow}>
                <Pressable
                  style={styles.lightboxNavBtn}
                  onPress={() =>
                    setActiveIdx(
                      (idx) => (idx - 1 + property.images.length) % property.images.length
                    )
                  }
                >
                  <Text style={styles.lightboxNavText}>← Prev</Text>
                </Pressable>
                <Pressable
                  style={styles.lightboxNavBtn}
                  onPress={() => setActiveIdx((idx) => (idx + 1) % property.images.length)}
                >
                  <Text style={styles.lightboxNavText}>Next →</Text>
                </Pressable>
              </View>
            )}
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, backgroundColor: bhkColors.canvas, alignItems: 'center', justifyContent: 'center' },
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topTitle: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBox: { height: 220, borderRadius: 16, overflow: 'hidden', backgroundColor: bhkColors.surfaceMuted },
  heroImg: { width: '100%', height: '100%' },
  expandBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(11, 18, 32, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  expandBadgeText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  heroPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  thumbRow: { flexDirection: 'row', gap: 8 },
  thumbBox: { width: 76, height: 54, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: bhkColors.primary },
  thumbImg: { width: '100%', height: '100%' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  verifiedBadge: { backgroundColor: bhkColors.verifiedBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  verifiedText: { color: bhkColors.verifiedText, fontSize: 12, fontWeight: '600' },
  warmPill: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  warmPillText: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
  genderPill: {
    alignSelf: 'flex-start',
    backgroundColor: bhkColors.primarySoft,
    borderWidth: 1.5,
    borderColor: bhkColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  genderPillText: { fontSize: 12, fontWeight: '800', color: bhkColors.textPrimary },
  title: { fontSize: 21, fontWeight: '700', color: bhkColors.textPrimary },
  subtitle: { fontSize: 13, color: bhkColors.textSecondary, lineHeight: 19 },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 16,
    gap: 8,
  },
  cardHeading: { fontSize: 15, fontWeight: '700', color: bhkColors.textPrimary },
  costRow: { flexDirection: 'row', justifyContent: 'space-between' },
  costLabel: { fontSize: 13, color: bhkColors.textPrimary },
  costVal: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary },
  costTotalLabel: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  divider: { height: 1, backgroundColor: bhkColors.border, marginVertical: 4 },
  ownerCard: {
    backgroundColor: bhkColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontSize: 15, fontWeight: '700' },
  lightboxBackdrop: { flex: 1, backgroundColor: 'rgba(7, 13, 24, 0.96)' },
  lightboxSafe: { flex: 1, justifyContent: 'space-between', padding: 16 },
  lightboxHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lightboxCounter: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  lightboxCloseBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  lightboxCloseText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  lightboxImg: { flex: 1, width: '100%' },
  lightboxNavRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 10 },
  lightboxNavBtn: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingVertical: 11,
    borderRadius: 10,
  },
  lightboxNavText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
});
