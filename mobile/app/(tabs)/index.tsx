import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  type PropertyItem,
} from '../../src/api/properties';
import {
  isIntroFinished,
  subscribeIntroFinished,
} from '../../src/components/BrandIntroOverlay';
import { BudgetSlider } from '../../src/components/BudgetSlider';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

const HERO_HEADLINE = 'Find your space.\nFeel your place.';
let heroTypedOnce = false;

const SIH_BANNER_SLIDES = [
  {
    id: 'launch',
    bgImage: require('../../assets/navi-mumbai-hero.jpg'),
    kicker: 'NAVI MUMBAI HOUSING · VERIFIED LISTINGS',
    isMainHeadline: true,
    headline: HERO_HEADLINE,
    description:
      'Verified flats, PGs, and shared apartments across Kharghar, Seawoods, Nerul, and Vashi with real room videos.',
    ctaLabel: 'Explore Verified Flats →',
    ctaRoute: '/flats' as const,
    ctaParams: undefined,
    cardTitle: 'Verified Listing Spotlight',
    cardMeta: 'Sector 3, Kharghar · 2 BHK · ₹8,000/person',
  },
  {
    id: 'calculator',
    bgImage: require('../../assets/hero-living.jpg'),
    kicker: 'TRANSPARENT RENTAL CALCULATOR',
    isMainHeadline: false,
    headline: 'Know your true monthly\nand move-in cost upfront.',
    description:
      'Rent, security deposit, brokerage, Wi-Fi, and electricity split transparently per flatmate before visiting.',
    ctaLabel: 'Compare Flat Costs →',
    ctaRoute: '/flats' as const,
    ctaParams: undefined,
    cardTitle: 'Per-Person Move-In Ledger',
    cardMeta: 'Rent share · Deposit share · Utilities split upfront',
  },
  {
    id: 'females',
    bgImage: require('../../assets/bento-seekers.jpg'),
    kicker: 'FOR FEMALES · VERIFIED ROOMMATES',
    isMainHeadline: false,
    headline: 'Flats for females and\nroommates you click with.',
    description:
      'Filter For-Females listings in one tap and connect with roommates matching your routine and budget.',
    ctaLabel: 'See For-Females Flats →',
    ctaRoute: '/flats' as const,
    ctaParams: { preferred_gender: 'female' },
    cardTitle: 'Sector 13, Kharghar · 1 BHK',
    cardMeta: 'Aanya Height · ₹12,000/person · For Females',
  },
  {
    id: 'ai-chat',
    bgImage: require('../../assets/bento-flatmates.jpg'),
    kicker: 'SMART SEARCH & DIRECT CALLS',
    isMainHeadline: false,
    headline: 'Search in plain words.\nCall or message directly.',
    description:
      'Type your locality, budget, or college and reach verified property contacts right inside the app.',
    ctaLabel: 'Try Smart Search →',
    ctaRoute: '/flats' as const,
    ctaParams: { ai: '1', q: 'Flat in Kharghar for females' },
    cardTitle: 'Belpada, Kharghar · 1 BHK',
    cardMeta: '2 Hall Vacancies · ₹6,000/person · For Females',
  },
];

type HomeIntent = 'flats' | 'flatmates' | 'owner';

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & Station', image: require('../../assets/localities/nerul.jpg') },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central', image: require('../../assets/localities/seawoods.jpg') },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT', image: require('../../assets/localities/kharghar.jpg') },
  { slug: 'cbd-belapur', name: 'Belapur', hint: 'CBD & Station', image: require('../../assets/localities/cbd-belapur.jpg') },
  { slug: 'vashi', name: 'Vashi', hint: 'Sector 17 Hub', image: require('../../assets/localities/vashi.jpg') },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach', image: require('../../assets/localities/sanpada.jpg') },
  { slug: 'juinagar', name: 'Juinagar', hint: 'DY Patil Area', image: require('../../assets/localities/juinagar.jpg') },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [intent, setIntent] = useState<HomeIntent>('flats');
  const [selectedLocality, setSelectedLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [femalesOnly, setFemalesOnly] = useState(false);
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [introReady, setIntroReady] = useState(isIntroFinished);
  const [typedHeadline, setTypedHeadline] = useState(heroTypedOnce ? HERO_HEADLINE : '');
  const [isTyping, setIsTyping] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [sliderWidth, setSliderWidth] = useState(0);
  const sliderRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlideIdx((prev) => {
        const next = (prev + 1) % SIH_BANNER_SLIDES.length;
        if (sliderWidth > 0) {
          sliderRef.current?.scrollTo({ x: next * sliderWidth, animated: true });
        }
        return next;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [sliderWidth]);

  const selectSlide = (idx: number) => {
    setActiveSlideIdx(idx);
    if (sliderWidth > 0) {
      sliderRef.current?.scrollTo({ x: idx * sliderWidth, animated: true });
    }
  };

  useEffect(() => {
    if (introReady) return;
    return subscribeIntroFinished(() => setIntroReady(true));
  }, [introReady]);

  useEffect(() => {
    if (!introReady || heroTypedOnce) return;
    setIsTyping(true);
    let idx = 0;
    const timer = setInterval(() => {
      idx += 1;
      setTypedHeadline(HERO_HEADLINE.slice(0, idx));
      if (idx >= HERO_HEADLINE.length) {
        clearInterval(timer);
        heroTypedOnce = true;
        setIsTyping(false);
      }
    }, 38);
    return () => clearInterval(timer);
  }, [introReady]);

  useEffect(() => {
    fetchProperties()
      .then((res) => setFeatured(res.results))
      .catch(() => {});
  }, []);

  const openFilterSearch = () => {
    const params: Record<string, string> = {};
    if (selectedLocality) params.locality = selectedLocality;
    if (selectedBhk) params.bhk_type = selectedBhk;
    if (femalesOnly) params.preferred_gender = 'female';
    if (maxBudget !== null && maxBudget < 100000) params.max_rent = String(maxBudget);
    if (searchQuery.trim()) params.q = searchQuery.trim();
    router.push({ pathname: '/flats', params });
  };

  const openAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk === 'pg' ? 'PG' : selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      selectedLocality ? `in ${selectedLocality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      maxBudget !== null && maxBudget < 100000
        ? `under ₹${maxBudget}`
        : 'budget ₹10000 per person',
      femalesOnly ? 'for females only' : '',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    router.push({ pathname: '/flats', params: { ai: '1', q } });
  };

  const openOwnerFlow = () => {
    if (user?.role === 'owner' || user?.role === 'admin') {
      router.push('/owner');
      return;
    }
    router.push('/auth');
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Top App Bar */}
        <View style={styles.topBar}>
          <Image
            source={require('../../assets/logo-horizontal.png')}
            style={styles.logoImg}
            resizeMode="contain"
            accessibilityLabel="findmeflats."
          />
          <View style={styles.topRight}>
            <View style={styles.cityPill}>
              <Ionicons name="location" size={12} color={bhkColors.primary} />
              <Text style={styles.cityPillText}>Navi Mumbai</Text>
            </View>
            <Pressable
              style={styles.profileChip}
              onPress={() => router.push(user ? '/(tabs)/profile' : '/auth')}
              accessibilityLabel="Account"
            >
              <Ionicons name="person-outline" size={15} color={bhkColors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* 1. SIH-Style Full-Width Banner Carousel + Clean Search Card */}
        <View
          style={styles.sihCarousel}
          onLayout={(e) => {
            const w = Math.floor(e.nativeEvent.layout.width);
            if (w > 0 && w !== sliderWidth) setSliderWidth(w);
          }}
        >
          <ScrollView
            ref={sliderRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              if (sliderWidth > 0) {
                const next = Math.round(e.nativeEvent.contentOffset.x / sliderWidth);
                if (next >= 0 && next < SIH_BANNER_SLIDES.length) {
                  setActiveSlideIdx(next);
                }
              }
            }}
          >
            {SIH_BANNER_SLIDES.map((slide) => {
              const headlineText = slide.isMainHeadline ? typedHeadline : slide.headline;
              return (
                <View
                  key={slide.id}
                  style={[
                    styles.sihSlide,
                    styles.sihSlideNavy,
                    sliderWidth ? { width: sliderWidth } : null,
                  ]}
                >
                  <Image source={slide.bgImage} style={styles.sihBgImg} />
                  <View style={styles.sihScrim} />
                  <View style={styles.sihContent}>
                    <View style={styles.sihKickerPill}>
                      <Text style={styles.sihKicker}>{slide.kicker}</Text>
                    </View>
                    <Text style={[styles.sihTitle, { color: '#FFFFFF' }]}>
                      {headlineText}
                      {slide.isMainHeadline && isTyping ? (
                        <Text style={{ color: bhkColors.primary }}>|</Text>
                      ) : null}
                    </Text>
                    <Text style={[styles.sihDesc, { color: 'rgba(255,255,255,0.9)' }]}>
                      {slide.description}
                    </Text>

                    <View style={[styles.sihBoard, styles.sihBoardLight]}>
                      <Text style={[styles.sihBoardTitle, { color: '#0F2442' }]}>
                        {slide.cardTitle}
                      </Text>
                      <Text style={[styles.sihBoardMeta, { color: bhkColors.textSecondary }]}>
                        {slide.cardMeta}
                      </Text>
                    </View>

                    <Pressable
                      style={styles.sihCtaBtn}
                      onPress={() =>
                        router.push(
                          slide.ctaParams
                            ? { pathname: slide.ctaRoute, params: slide.ctaParams }
                            : slide.ctaRoute
                        )
                      }
                    >
                      <Text style={styles.sihCtaText}>{slide.ctaLabel}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.sihDots}>
            {SIH_BANNER_SLIDES.map((slide, idx) => {
              const selected = idx === activeSlideIdx;
              return (
                <Pressable
                  key={slide.id}
                  onPress={() => selectSlide(idx)}
                  style={[styles.sihDot, selected && styles.sihDotActive]}
                  accessibilityLabel={`Slide ${idx + 1}`}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.searchCard}>
          <View style={styles.tabsRow}>
            {(
              [
                { key: 'flats', label: 'Find Flats' },
                { key: 'flatmates', label: 'Find Flatmates' },
                { key: 'owner', label: 'List Your Flat' },
              ] as const
            ).map((tab) => {
              const active = intent === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                  onPress={() => setIntent(tab.key)}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {intent === 'flats' && (
            <View style={styles.searchBody}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.areaPillsRow}
              >
                <Pressable
                  style={[styles.areaPill, selectedLocality === '' && styles.areaPillActive]}
                  onPress={() => setSelectedLocality('')}
                >
                  <Text
                    style={[
                      styles.areaPillText,
                      selectedLocality === '' && styles.areaPillTextActive,
                    ]}
                  >
                    All Areas
                  </Text>
                </Pressable>
                {NEIGHBOURHOODS.map((loc) => {
                  const active = selectedLocality === loc.slug;
                  return (
                    <Pressable
                      key={loc.slug}
                      style={[styles.areaPill, active && styles.areaPillActive]}
                      onPress={() => setSelectedLocality(active ? '' : loc.slug)}
                    >
                      <Text style={[styles.areaPillText, active && styles.areaPillTextActive]}>
                        {loc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.inputRow}>
                <Ionicons name="search" size={16} color={bhkColors.textSecondary} />
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Try '2BHK near DY Patil Nerul under ₹18k'"
                  placeholderTextColor={bhkColors.textSecondary}
                  returnKeyType="search"
                  onSubmitEditing={openFilterSearch}
                />
              </View>

              <View style={styles.bhkSegment}>
                {[
                  { value: '', label: 'Any' },
                  { value: 'pg', label: 'PG' },
                  { value: '1bhk', label: '1BHK' },
                  { value: '2bhk', label: '2BHK' },
                  { value: '3bhk', label: '3BHK' },
                ].map((opt) => {
                  const active = selectedBhk === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      style={[styles.bhkSegBtn, active && styles.bhkSegBtnActive]}
                      onPress={() => setSelectedBhk(opt.value)}
                    >
                      <Text style={[styles.bhkSegText, active && styles.bhkSegTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <BudgetSlider value={maxBudget} onChange={setMaxBudget} compact />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  style={[styles.areaPill, femalesOnly && styles.areaPillActive]}
                  onPress={() => setFemalesOnly((prev) => !prev)}
                >
                  <Text style={[styles.areaPillText, femalesOnly && styles.areaPillTextActive]}>
                    Females only
                  </Text>
                </Pressable>
              </View>

              <View style={styles.ctaRow}>
                <Pressable style={styles.aiOutlineBtn} onPress={openAiSearch}>
                  <Text style={styles.aiOutlineText}>Ask AI</Text>
                </Pressable>
                <Pressable style={styles.searchBtn} onPress={openFilterSearch}>
                  <Text style={styles.ctaBtnText}>Search Flats</Text>
                </Pressable>
              </View>

              <Pressable style={styles.browseAllInline} onPress={() => router.push('/flats')}>
                <Text style={styles.browseAllInlineText}>View all verified flats →</Text>
              </Pressable>
            </View>
          )}

          {intent === 'flatmates' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Gender-Safe, Habit-Matched Flatmates</Text>
              <Text style={styles.intentDesc}>
                Profiles scored on sleep schedule, cleanliness, dietary habits, and budget.
              </Text>
              <View style={styles.ctaRow}>
                <Pressable
                  style={styles.aiOutlineBtn}
                  onPress={() => router.push(user ? '/(tabs)/profile' : '/auth')}
                >
                  <Text style={styles.aiOutlineText}>
                    {user ? 'Edit Habits' : 'Set Habits'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.searchBtn}
                  onPress={() => router.push('/(tabs)/matches')}
                >
                  <Text style={styles.ctaBtnText}>Browse Flatmates</Text>
                </Pressable>
              </View>
            </View>
          )}

          {intent === 'owner' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Post Your Property With 0% Brokerage</Text>
              <Text style={styles.intentDesc}>
                Add photos, publish transparent monthly splits, and chat directly with seekers.
              </Text>
              <Pressable style={styles.searchBtn} onPress={openOwnerFlow}>
                <Text style={styles.ctaBtnText}>
                  {user?.role === 'owner' || user?.role === 'admin'
                    ? 'Open Owner Dashboard'
                    : 'Sign In as Flat Owner'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 2. The FindMeFlats Promise & Bento Showcase */}
        <View style={styles.promiseShowcase}>
          <Text style={styles.promiseEyebrow}>◆ THE FINDMEFLATS PROMISE ◆</Text>
          <View style={styles.promisePillarsRow}>
            <View style={styles.promisePillar}>
              <View style={styles.promiseIconBox}>
                <Ionicons name="cash-outline" size={16} color={bhkColors.primary} />
              </View>
              <Text style={styles.promisePillarSub}>Pricing</Text>
              <Text style={styles.promisePillarTitle}>No hidden charges</Text>
            </View>
            <View style={styles.promisePillar}>
              <View style={styles.promiseIconBox}>
                <Ionicons name="shield-checkmark-outline" size={16} color={bhkColors.primary} />
              </View>
              <Text style={styles.promisePillarSub}>Trust</Text>
              <Text style={styles.promisePillarTitle}>Verified listers</Text>
            </View>
            <View style={styles.promisePillar}>
              <View style={styles.promiseIconBox}>
                <Ionicons name="people-outline" size={16} color={bhkColors.primary} />
              </View>
              <Text style={styles.promisePillarSub}>Matching</Text>
              <Text style={styles.promisePillarTitle}>Flatmates who fit</Text>
            </View>
          </View>

          <View style={styles.bentoGrid}>
            <Pressable style={styles.bentoCard} onPress={() => router.push('/flats')}>
              <Image source={require('../../assets/hero-living.jpg')} style={styles.bentoImg} />
              <View style={styles.bentoOverlay}>
                <Text style={styles.bentoTitle}>Flats</Text>
                <Text style={styles.bentoSub}>Verified homes &amp; video tours</Text>
              </View>
            </Pressable>

            <Pressable style={styles.bentoCard} onPress={() => router.push('/(tabs)/matches')}>
              <Image source={require('../../assets/bento-flatmates.jpg')} style={styles.bentoImg} />
              <View style={styles.bentoOverlay}>
                <Text style={styles.bentoTitle}>Flatmates</Text>
                <Text style={styles.bentoSub}>Matched on lifestyle &amp; chats</Text>
              </View>
            </Pressable>

            <Pressable
              style={styles.bentoCard}
              onPress={() =>
                router.push({ pathname: '/flats', params: { ai: '1', q: 'Flat in Kharghar for females' } })
              }
            >
              <Image source={require('../../assets/bento-seekers.jpg')} style={styles.bentoImg} />
              <View style={styles.bentoNewPill}>
                <Text style={styles.bentoNewText}>NEW</Text>
              </View>
              <View style={styles.bentoOverlay}>
                <Text style={styles.bentoTitle}>Find seekers</Text>
                <Text style={styles.bentoSub}>AI Hunter &amp; For-Females picks</Text>
              </View>
            </Pressable>

            <Pressable style={styles.bentoCard} onPress={openOwnerFlow}>
              <Image source={require('../../assets/hero-bedroom.jpg')} style={styles.bentoImg} />
              <View style={styles.bentoOverlay}>
                <Text style={styles.bentoTitle}>My listings</Text>
                <Text style={styles.bentoSub}>Your ads, views, enquiries</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 3. All Verified Flats Right on Landing Page */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>All verified flats &amp; PGs</Text>
            <Text style={styles.sectionRowSub}>
              Direct from owners, all-in costs split upfront
            </Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>Filters &amp; map →</Text>
          </Pressable>
        </View>

        {featured.length > 0 && (
          <View style={{ gap: 16 }}>
            {featured.map((item, idx) => {
              const primary = item.images.find((i) => i.is_primary) || item.images[0];
              const fallback =
                idx % 2 === 0
                  ? require('../../assets/hero-living.jpg')
                  : require('../../assets/hero-bedroom.jpg');
              return (
                <Pressable
                  key={item.id}
                  style={styles.allFlatCard}
                  onPress={() => router.push(`/flats/${item.id}`)}
                >
                  <Image
                    source={primary ? { uri: primary.image_url } : fallback}
                    style={styles.allFlatImg}
                  />
                  <View style={styles.spaciousFlatBody}>
                    <View style={styles.spaciousFlatTop}>
                      <Text style={styles.spaciousFlatTitle} numberOfLines={1}>
                        {formatBhkLabel(item.bhk_type)} in {item.locality.name}
                      </Text>
                      <Text style={styles.spaciousFlatPrice}>
                        {formatINR(item.cost_summary.monthly_rent_share)}/mo
                      </Text>
                    </View>
                    <Text style={styles.spaciousFlatSub} numberOfLines={1}>
                      {formatFurnishingLabel(item.furnishing_status)} ·{' '}
                      {item.nearby_landmark || item.display_address}
                    </Text>
                    <Text style={styles.spaciousFlatAllIn}>
                      Est. {formatINR(item.cost_summary.total_estimated_monthly_per_person)}/mo
                      all-in per person
                    </Text>
                    {(item.preferred_gender === 'female' || item.preferred_gender === 'male') && (
                      <View style={styles.genderPill}>
                        <Text style={styles.genderPillText}>
                          {item.preferred_gender === 'female' ? 'For Females' : 'For Males'}
                        </Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* 3. Spacious Neighbourhoods Rail */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Explore Navi Mumbai neighbourhoods</Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>All areas</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.spaciousRow}>
            {NEIGHBOURHOODS.map((loc) => (
              <Pressable
                key={loc.slug}
                style={styles.localityCard}
                onPress={() =>
                  router.push({ pathname: '/flats', params: { locality: loc.slug } })
                }
              >
                <Image source={loc.image} style={styles.localityImg} />
                <Text style={styles.localityName}>{loc.name}</Text>
                <Text style={styles.localityHint}>{loc.hint}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* 4. Deep Navy Bottom Value Banner */}
        <Pressable style={styles.bottomBanner} onPress={() => router.push('/flats')}>
          <Text style={styles.bottomBannerTitle}>
            Save a full month&apos;s brokerage, every time.
          </Text>
          <Text style={styles.bottomBannerSub}>
            Every findmeflats home splits rent, deposit, Wi-Fi, electricity, and maid share per person
            before you even message the owner.
          </Text>
          <View style={styles.bottomBannerBtn}>
            <Text style={styles.ctaBtnText}>Explore Verified Homes →</Text>
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 18, paddingBottom: 40 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  logoImg: { width: 132, height: 25 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cityPillText: { color: bhkColors.textPrimary, fontSize: 12, fontWeight: '700' },
  profileChip: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sihCarousel: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: bhkColors.border,
  },
  sihSlide: {
    position: 'relative',
    overflow: 'hidden',
  },
  sihBgImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  sihScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 36, 66, 0.78)',
  },
  sihContent: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 42,
    gap: 10,
  },
  sihKickerPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(230, 90, 36, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255, 156, 115, 0.45)',
  },
  sihSlideNavy: {
    backgroundColor: '#0F2442',
  },
  sihKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#FFB08F',
  },
  sihTitle: {
    minHeight: 62,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
  },
  sihDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  sihBoard: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 3,
    marginTop: 2,
  },
  sihBoardLight: {
    backgroundColor: '#FFFFFF',
  },
  sihBoardDark: {
    backgroundColor: '#0F2442',
  },
  sihBoardTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  sihBoardMeta: {
    fontSize: 11.5,
  },
  sihCtaBtn: {
    alignSelf: 'flex-start',
    marginTop: 2,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sihCtaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  sihDots: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 24, 38, 0.35)',
  },
  sihDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  sihDotActive: {
    width: 22,
    backgroundColor: bhkColors.primary,
  },
  searchCard: {
    marginTop: 14,
    marginHorizontal: 2,
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 13,
    gap: 11,
    shadowColor: '#0F2442',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceCard,
    borderRadius: 9,
    padding: 3,
    gap: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 7,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: bhkColors.surface,
    shadowColor: '#0F2442',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  tabTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
  searchBody: { gap: 10 },
  areaPillsRow: { flexDirection: 'row', gap: 6 },
  areaPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surfaceCard,
  },
  areaPillActive: {
    backgroundColor: bhkColors.textPrimary,
    borderColor: bhkColors.textPrimary,
  },
  areaPillText: { fontSize: 11, fontWeight: '600', color: bhkColors.textSecondary },
  areaPillTextActive: { color: bhkColors.onPrimary },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: bhkColors.textPrimary,
    paddingVertical: 0,
  },
  filterControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bhkSegment: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 6,
    backgroundColor: bhkColors.surfaceCard,
    overflow: 'hidden',
  },
  bhkSegBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
  },
  bhkSegBtnActive: {
    backgroundColor: bhkColors.surface,
  },
  bhkSegText: { fontSize: 12, fontWeight: '500', color: bhkColors.textSecondary },
  bhkSegTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
  budgetBoxBtn: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surface,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  budgetBoxBtnActive: {
    backgroundColor: bhkColors.primarySoft,
    borderColor: bhkColors.primary,
  },
  budgetBoxText: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  budgetBoxTextActive: { color: bhkColors.primary },
  browseAllInline: {
    alignSelf: 'flex-end',
    paddingTop: 2,
  },
  browseAllInlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: bhkColors.primary,
  },
  ctaRow: { flexDirection: 'row', gap: 8 },
  aiOutlineBtn: {
    flex: 0.75,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  aiOutlineText: { color: bhkColors.textPrimary, fontSize: 13, fontWeight: '700' },
  searchBtn: {
    flex: 1.35,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  ctaBtnText: { color: bhkColors.onPrimary, fontSize: 13, fontWeight: '700' },
  intentTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  intentDesc: { fontSize: 12, lineHeight: 18, color: bhkColors.textSecondary },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 28,
    marginBottom: 12,
  },
  sectionHeadCopy: { flex: 1, gap: 2 },
  sectionRowTitle: { fontSize: 17, fontWeight: '700', color: bhkColors.textPrimary },
  sectionRowSub: { fontSize: 12, color: bhkColors.textSecondary },
  seeAllText: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
  spaciousRow: { flexDirection: 'row', gap: 14 },
  spaciousFlatCard: {
    width: 256,
    gap: 9,
  },
  allFlatCard: {
    width: '100%',
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 16,
    padding: 10,
    gap: 10,
  },
  allFlatImg: {
    width: '100%',
    height: 176,
    borderRadius: 12,
    backgroundColor: bhkColors.surfaceMuted,
  },
  promiseShowcase: {
    marginTop: 22,
    backgroundColor: '#F5F7FA',
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderTopWidth: 4,
    borderTopColor: bhkColors.textPrimary,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  promiseEyebrow: {
    textAlign: 'center',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: bhkColors.textPrimary,
  },
  promisePillarsRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15,36,66,0.08)',
  },
  promisePillar: { flex: 1, gap: 2 },
  promiseIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFF1EB',
    borderWidth: 1,
    borderColor: 'rgba(230, 90, 36, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  promisePillarSub: { fontSize: 10, fontWeight: '600', color: bhkColors.primary },
  promisePillarTitle: { fontSize: 11.5, fontWeight: '800', color: bhkColors.textPrimary },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  bentoCard: {
    width: '48.2%',
    height: 152,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: bhkColors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  bentoImg: { width: '100%', height: '100%' },
  bentoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bentoTitle: { fontSize: 15, fontWeight: '800', color: '#0F2442' },
  bentoSub: { fontSize: 10.5, fontWeight: '500', color: '#4A5B75' },
  bentoNewPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: bhkColors.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  bentoNewText: { fontSize: 9.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.6 },
  spaciousFlatImg: {
    width: '100%',
    height: 154,
    borderRadius: 14,
    backgroundColor: bhkColors.surfaceMuted,
  },
  spaciousFlatBody: { gap: 3, paddingHorizontal: 2 },
  spaciousFlatTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  spaciousFlatTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  spaciousFlatPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: bhkColors.primary,
  },
  spaciousFlatSub: { fontSize: 12, color: bhkColors.textSecondary },
  spaciousFlatAllIn: { fontSize: 11, color: bhkColors.textSecondary },
  genderPill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    backgroundColor: bhkColors.primarySoft,
    borderWidth: 1.5,
    borderColor: bhkColors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  genderPillText: { fontSize: 11, fontWeight: '800', color: bhkColors.textPrimary },
  localityCard: {
    width: 168,
    gap: 6,
  },
  localityImg: {
    width: '100%',
    height: 104,
    borderRadius: 12,
    backgroundColor: bhkColors.surfaceMuted,
  },
  localityName: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  localityHint: { fontSize: 11, color: bhkColors.textSecondary },
  bottomBanner: {
    marginTop: 32,
    backgroundColor: '#0F2442',
    borderWidth: 1,
    borderColor: '#0F2442',
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  bottomBannerTitle: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  bottomBannerSub: { fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.84)' },
  bottomBannerBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: bhkColors.primary,
    borderRadius: 9,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
});
