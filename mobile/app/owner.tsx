import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchEnquiries,
  updateEnquiryStatus,
  type PropertyEnquiryItem,
} from '../src/api/messaging';
import { reconfirmProperty, requestVerification } from '../src/api/moderation';
import {
  createProperty,
  fetchAmenities,
  fetchLocalities,
  fetchMyProperties,
  formatBhkLabel,
  formatINR,
  updatePropertyStatus,
  uploadPropertyImage,
  type Locality,
  type PropertyAmenity,
  type PropertyItem,
} from '../src/api/properties';
import { bhkColors } from '../src/theme/tokens';

const BHK_OPTIONS = ['pg', '1rk', '1bhk', '2bhk', '3bhk'];
const FURNISHING_OPTIONS: { key: string; label: string }[] = [
  { key: 'fully_furnished', label: 'Fully furnished' },
  { key: 'semi_furnished', label: 'Semi-furnished' },
  { key: 'unfurnished', label: 'Unfurnished' },
];

export default function OwnerListingsScreen() {
  const router = useRouter();
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [enquiries, setEnquiries] = useState<PropertyEnquiryItem[]>([]);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [amenities, setAmenities] = useState<PropertyAmenity[]>([]);

  const [title, setTitle] = useState('');
  const [localitySlug, setLocalitySlug] = useState('nerul');
  const [bhkType, setBhkType] = useState('2bhk');
  const [furnishingStatus, setFurnishingStatus] = useState('semi_furnished');
  const [monthlyRent, setMonthlyRent] = useState('20000');
  const [securityDeposit, setSecurityDeposit] = useState('45000');
  const [maintenanceMonthly, setMaintenanceMonthly] = useState('1500');
  const [availableRooms, setAvailableRooms] = useState('1');
  const [addressLine, setAddressLine] = useState('');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [description, setDescription] = useState('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(['wifi']);
  const [uploadingPropId, setUploadingPropId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchMyProperties(),
      fetchEnquiries(),
      fetchLocalities(),
      fetchAmenities(),
    ])
      .then(([mine, enqs, locs, ams]) => {
        setListings(mine.results);
        setEnquiries(enqs);
        setLocalities(locs);
        setAmenities(ams);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const toggleAmenity = (slug: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const handleCreate = async () => {
    setError(null);
    setNotice(null);
    if (!title.trim() || !addressLine.trim()) {
      setError('Enter both a listing title and street address.');
      return;
    }
    try {
      const created = await createProperty({
        title: title.trim(),
        description: description.trim() || 'Well-maintained flat in Navi Mumbai.',
        bhk_type: bhkType,
        furnishing_status: furnishingStatus,
        locality_slug: localitySlug,
        address_line: addressLine.trim(),
        nearby_landmark: nearbyLandmark.trim(),
        monthly_rent: Number(monthlyRent) || 20000,
        security_deposit: Number(securityDeposit) || 0,
        maintenance_monthly: Number(maintenanceMonthly) || 0,
        available_rooms: Number(availableRooms) || 1,
        amenity_slugs: selectedAmenities,
      });
      setListings((prev) => [created, ...prev]);
      setTitle('');
      setAddressLine('');
      setNearbyLandmark('');
      setDescription('');
      setNotice('Property listing published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish listing.');
    }
  };

  const handleUploadPhoto = async (propertyId: string, hasImages: boolean) => {
    setError(null);
    setNotice(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setUploadingPropId(propertyId);
    try {
      const img = await uploadPropertyImage(
        propertyId,
        {
          uri: asset.uri,
          name: asset.fileName || 'property.jpg',
          mimeType: asset.mimeType || 'image/jpeg',
        },
        !hasImages
      );
      setListings((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, images: [...p.images, img] } : p))
      );
      setNotice('Property photo uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingPropId(null);
    }
  };

  const handleToggle = async (item: PropertyItem) => {
    const next = item.availability_status === 'active' ? 'paused' : 'active';
    const updated = await updatePropertyStatus(item.id, next);
    setListings((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
  };

  const handleEnquiryStatus = async (
    enquiryId: string,
    status: PropertyEnquiryItem['status']
  ) => {
    try {
      const updated = await updateEnquiryStatus(enquiryId, status);
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update enquiry.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: bhkColors.textPrimary, fontWeight: '700' }}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Owner dashboard</Text>
        {notice && (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>{notice}</Text>
          </View>
        )}
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.heading}>Publish a flat</Text>
          <TextInput
            style={styles.input}
            placeholder="Title (e.g. Palm Grove, Nerul)"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Locality</Text>
          <View style={styles.chipsWrap}>
            {(localities.length > 0
              ? localities
              : [
                  { slug: 'nerul', name: 'Nerul' },
                  { slug: 'seawoods', name: 'Seawoods' },
                  { slug: 'kharghar', name: 'Kharghar' },
                  { slug: 'cbd-belapur', name: 'CBD Belapur' },
                  { slug: 'vashi', name: 'Vashi' },
                ]
            ).map((loc) => {
              const active = localitySlug === loc.slug;
              return (
                <Pressable
                  key={loc.slug}
                  style={[styles.chip, active && styles.chipSelected]}
                  onPress={() => setLocalitySlug(loc.slug)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                    {loc.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>BHK configuration</Text>
          <View style={styles.chipsWrap}>
            {BHK_OPTIONS.map((b) => {
              const active = bhkType === b;
              return (
                <Pressable
                  key={b}
                  style={[styles.chip, active && styles.chipSelected]}
                  onPress={() => setBhkType(b)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                    {formatBhkLabel(b)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Furnishing</Text>
          <View style={styles.chipsWrap}>
            {FURNISHING_OPTIONS.map((opt) => {
              const active = furnishingStatus === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.chip, active && styles.chipSelected]}
                  onPress={() => setFurnishingStatus(opt.key)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Rent (₹/mo)</Text>
              <TextInput
                style={styles.input}
                value={monthlyRent}
                onChangeText={setMonthlyRent}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Deposit (₹)</Text>
              <TextInput
                style={styles.input}
                value={securityDeposit}
                onChangeText={setSecurityDeposit}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Maintenance (₹/mo)</Text>
              <TextInput
                style={styles.input}
                value={maintenanceMonthly}
                onChangeText={setMaintenanceMonthly}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Rooms open</Text>
              <TextInput
                style={styles.input}
                value={availableRooms}
                onChangeText={setAvailableRooms}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Street address"
            value={addressLine}
            onChangeText={setAddressLine}
          />
          <TextInput
            style={styles.input}
            placeholder="Nearby landmark (e.g. 0.7 km from Nerul Station)"
            value={nearbyLandmark}
            onChangeText={setNearbyLandmark}
          />
          <TextInput
            style={styles.input}
            placeholder="Short description"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          {amenities.length > 0 && (
            <>
              <Text style={styles.label}>Amenities</Text>
              <View style={styles.chipsWrap}>
                {amenities.slice(0, 10).map((am) => {
                  const active = selectedAmenities.includes(am.slug);
                  return (
                    <Pressable
                      key={am.slug}
                      style={[styles.chip, active && styles.chipSelected]}
                      onPress={() => toggleAmenity(am.slug)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                        {am.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <Pressable style={styles.primaryBtn} onPress={() => void handleCreate()}>
            <Text style={styles.primaryBtnText}>Publish property</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>Visit Enquiries ({enquiries.length})</Text>
          {enquiries.length === 0 ? (
            <Text style={{ color: bhkColors.textSecondary, fontSize: 13 }}>
              No visit enquiries received yet.
            </Text>
          ) : (
            enquiries.map((enq) => (
              <View key={enq.id} style={styles.enquiryBox}>
                <Text style={styles.itemTitle}>
                  {enq.seeker_name} · {enq.property_title}
                </Text>
                <Text style={{ color: bhkColors.textSecondary, fontSize: 12 }}>
                  Status: {enq.status}
                  {enq.preferred_visit_date ? ` · Visit: ${enq.preferred_visit_date}` : ''}
                </Text>
                <Text style={{ color: bhkColors.textPrimary, fontSize: 13 }}>{enq.message}</Text>
                <View style={styles.row}>
                  {enq.conversation_id && (
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1, paddingVertical: 8 }]}
                      onPress={() => router.push(`/chat/${enq.conversation_id}`)}
                    >
                      <Text style={styles.primaryBtnText}>Chat</Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => void handleEnquiryStatus(enq.id, 'visit_scheduled')}
                  >
                    <Text style={styles.outlineBtnText}>Schedule visit</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => void handleEnquiryStatus(enq.id, 'declined')}
                  >
                    <Text style={styles.outlineBtnText}>Decline</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>

        {listings.map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.heading}>{item.title}</Text>
            <Text style={{ color: bhkColors.textSecondary, fontSize: 13 }}>
              {formatBhkLabel(item.bhk_type)} · {item.locality.name} · {formatINR(item.monthly_rent)}
              /mo · {item.availability_status} · {item.images.length} photo(s)
            </Text>
            <Pressable
              style={styles.outlineBtn}
              onPress={() => void handleUploadPhoto(item.id, item.images.length > 0)}
              disabled={uploadingPropId === item.id}
            >
              <Text style={styles.outlineBtnText}>
                {uploadingPropId === item.id ? 'Uploading photo...' : 'Upload property photo'}
              </Text>
            </Pressable>
            <Pressable style={styles.outlineBtn} onPress={() => void handleToggle(item)}>
              <Text style={styles.outlineBtnText}>
                {item.availability_status === 'active' ? 'Pause listing' : 'Activate listing'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.outlineBtn}
              onPress={() =>
                void reconfirmProperty(item.id).then((updated) =>
                  setListings((prev) => prev.map((p) => (p.id === item.id ? updated : p)))
                )
              }
            >
              <Text style={styles.outlineBtnText}>Confirm available</Text>
            </Pressable>
            {!item.is_verified && (
              <Pressable
                style={styles.outlineBtn}
                onPress={() =>
                  void requestVerification(item.id)
                    .then(() => setNotice(`Verification requested for ${item.title}.`))
                    .catch((err: Error) => setError(err.message))
                }
              >
                <Text style={styles.outlineBtnText}>Request verification</Text>
              </Pressable>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', color: bhkColors.textPrimary },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 14,
    gap: 10,
  },
  heading: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  itemTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  label: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  row: { flexDirection: 'row', gap: 8 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  chipSelected: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  chipText: { fontSize: 12, color: bhkColors.textPrimary, fontWeight: '500' },
  chipTextSelected: { color: bhkColors.onPrimary, fontWeight: '700' },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  enquiryBox: {
    borderTopWidth: 1,
    borderColor: bhkColors.border,
    paddingTop: 10,
    gap: 6,
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  outlineBtnText: { color: bhkColors.textPrimary, fontWeight: '600', fontSize: 13 },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 8, padding: 10 },
  successText: { color: bhkColors.verifiedText, fontSize: 13, fontWeight: '600' },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 8, padding: 10 },
  errorText: { color: bhkColors.dangerText, fontSize: 13, fontWeight: '600' },
});
