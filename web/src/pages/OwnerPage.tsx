import {
  Camera,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { parseListingWithAI } from '../api/aiHunter';
import {
  fetchEnquiries,
  updateEnquiryStatus,
  type PropertyEnquiryItem,
} from '../api/messaging';
import { reconfirmProperty, requestVerification } from '../api/moderation';
import {
  createProperty,
  fetchAmenities,
  fetchLocalities,
  fetchMyProperties,
  formatBhkLabel,
  formatINR,
  updatePropertyStatus,
  uploadPropertyImage,
  uploadPropertyVideo,
  type Locality,
  type PropertyAmenity,
  type PropertyItem,
} from '../api/properties';

const BHK_OPTIONS: Array<{ value: PropertyItem['bhk_type']; label: string }> = [
  { value: 'pg', label: 'PG / Hostel' },
  { value: '1rk', label: '1 RK' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
  { value: '4bhk_plus', label: '4+ BHK' },
];

const GENDER_OPTIONS: Array<{ value: 'any' | 'female' | 'male'; label: string }> = [
  { value: 'any', label: 'Anyone' },
  { value: 'female', label: 'For Females' },
  { value: 'male', label: 'For Males' },
];

const QUICK_RULES = [
  'No smoking or drinking',
  'Veg / Non-veg flexible',
  'Vegetarian preferred',
  'Keep common spaces clean',
];

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function OwnerPage() {
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [enquiries, setEnquiries] = useState<PropertyEnquiryItem[]>([]);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [amenities, setAmenities] = useState<PropertyAmenity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Step 1: Description & AI Extraction
  const [description, setDescription] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  // Step 2: Mandatory fields
  const [localitySlug, setLocalitySlug] = useState('kharghar');
  const [bhkType, setBhkType] = useState('2bhk');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [rentBasis, setRentBasis] = useState<'per_room' | 'entire_flat'>('per_room');
  const [preferredGender, setPreferredGender] = useState<'any' | 'female' | 'male'>('any');
  const [addressLine, setAddressLine] = useState('');
  const [title, setTitle] = useState('');
  const [titleEditedManually, setTitleEditedManually] = useState(false);

  // Step 3: Media uploads
  const [draftPhotos, setDraftPhotos] = useState<File[]>([]);
  const [draftVideo, setDraftVideo] = useState<File | null>(null);

  // Collapsible optional details (auto-filled by AI or optional)
  const [showOptional, setShowOptional] = useState(false);
  const [propertyType, setPropertyType] = useState('apartment');
  const [furnishingStatus, setFurnishingStatus] = useState('semi_furnished');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [maintenanceMonthly, setMaintenanceMonthly] = useState('');
  const [brokerageAmount, setBrokerageAmount] = useState('');
  const [electricityArrangement, setElectricityArrangement] = useState('actual_meter');
  const [availableRooms, setAvailableRooms] = useState('1');
  const [totalRooms, setTotalRooms] = useState('2');
  const [maxOccupants, setMaxOccupants] = useState('2');
  const [preferredTenantType, setPreferredTenantType] = useState('any');
  const [availableFrom, setAvailableFrom] = useState('');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [houseRules, setHouseRules] = useState<string[]>([]);
  const [customRule, setCustomRule] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [publishStage, setPublishStage] = useState<string>('Publish listing');

  const photoPreviews = useMemo(
    () => draftPhotos.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [draftPhotos]
  );

  const videoPreviewUrl = useMemo(
    () => (draftVideo ? URL.createObjectURL(draftVideo) : null),
    [draftVideo]
  );

  useEffect(() => {
    return () => {
      photoPreviews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [photoPreviews]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  // Auto-generate clean listing title if the owner hasn't typed a custom one
  useEffect(() => {
    if (titleEditedManually) return;
    const locName =
      localities.find((l) => l.slug === localitySlug)?.name ||
      localitySlug.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const bhkText = formatBhkLabel(bhkType);
    const addr = addressLine.trim();
    if (addr && !addr.toLowerCase().includes(locName.toLowerCase())) {
      setTitle(`${bhkText} in ${addr}, ${locName}`.slice(0, 160));
    } else if (addr) {
      setTitle(`${bhkText} in ${addr}`.slice(0, 160));
    } else {
      setTitle(`${bhkText} in ${locName}`);
    }
  }, [addressLine, bhkType, localitySlug, localities, titleEditedManually]);

  const loadOwnerData = async () => {
    setLoading(true);
    try {
      const [mine, enqs, locs, ams] = await Promise.all([
        fetchMyProperties(),
        fetchEnquiries(),
        fetchLocalities(),
        fetchAmenities(),
      ]);
      setListings(mine.results);
      setEnquiries(enqs);
      setLocalities(locs);
      setAmenities(ams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load owner dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOwnerData();
  }, []);

  const toggleAmenity = (slug: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const toggleRule = (rule: string) => {
    setHouseRules((prev) =>
      prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule]
    );
  };

  const handleAddCustomRule = () => {
    const trimmed = customRule.trim();
    if (!trimmed) return;
    if (!houseRules.includes(trimmed)) {
      setHouseRules((prev) => [...prev, trimmed]);
    }
    setCustomRule('');
  };

  const handleSelectPhotos = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const oversized = files.find((f) => f.size > MAX_IMAGE_BYTES);
    if (oversized) {
      setError(`Photo "${oversized.name}" exceeds the 5 MB limit.`);
      return;
    }

    setError(null);
    setDraftPhotos((prev) => [...prev, ...files].slice(0, 6));
  };

  const handleSelectVideo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_VIDEO_BYTES) {
      setError(`Video "${file.name}" exceeds the 25 MB limit.`);
      return;
    }

    setError(null);
    setDraftVideo(file);
  };

  const handleExtractFromDescription = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 8) {
      setError('Write or paste a quick flat description first (at least a few words).');
      return;
    }

    setExtracting(true);
    setError(null);
    setAiSummary(null);

    try {
      const { extracted } = await parseListingWithAI(trimmed);
      const summaryParts: string[] = [];

      if (extracted.locality_slug) {
        setLocalitySlug(extracted.locality_slug);
        const locName =
          localities.find((l) => l.slug === extracted.locality_slug)?.name ||
          extracted.locality_slug;
        summaryParts.push(locName);
      }
      if (extracted.bhk_type) {
        setBhkType(extracted.bhk_type);
        summaryParts.push(formatBhkLabel(extracted.bhk_type));
      }
      if (extracted.property_type) setPropertyType(extracted.property_type);
      if (extracted.furnishing_status) setFurnishingStatus(extracted.furnishing_status);

      if (extracted.monthly_rent) {
        setMonthlyRent(String(extracted.monthly_rent));
        const basis = extracted.rent_basis || 'per_room';
        setRentBasis(basis);
        summaryParts.push(
          `${formatINR(extracted.monthly_rent)}/${basis === 'per_room' ? 'person' : 'flat'}`
        );
      } else if (extracted.rent_basis) {
        setRentBasis(extracted.rent_basis);
      }

      if (extracted.security_deposit !== null) {
        setSecurityDeposit(String(extracted.security_deposit));
        summaryParts.push(`Deposit ${formatINR(extracted.security_deposit)}`);
      }
      if (extracted.brokerage_amount !== null) {
        setBrokerageAmount(String(extracted.brokerage_amount));
        summaryParts.push(
          extracted.brokerage_amount === 0
            ? 'Zero brokerage'
            : `Brokerage ${formatINR(extracted.brokerage_amount)}`
        );
      }
      if (extracted.maintenance_monthly !== null) {
        setMaintenanceMonthly(String(extracted.maintenance_monthly));
      }
      if (extracted.electricity_arrangement) {
        setElectricityArrangement(extracted.electricity_arrangement);
      }
      if (extracted.available_rooms) {
        setAvailableRooms(String(extracted.available_rooms));
      }
      if (extracted.total_rooms) {
        setTotalRooms(String(extracted.total_rooms));
      }
      if (extracted.max_occupants) {
        setMaxOccupants(String(extracted.max_occupants));
      }
      if (extracted.preferred_gender) {
        setPreferredGender(extracted.preferred_gender);
        if (extracted.preferred_gender === 'female') summaryParts.push('For Females');
        if (extracted.preferred_gender === 'male') summaryParts.push('For Males');
      }
      if (extracted.preferred_tenant_type) {
        setPreferredTenantType(extracted.preferred_tenant_type);
      }
      if (extracted.available_from) setAvailableFrom(extracted.available_from);
      if (extracted.address_line) setAddressLine(extracted.address_line);
      if (extracted.nearby_landmark) setNearbyLandmark(extracted.nearby_landmark);

      if (extracted.title) {
        setTitle(extracted.title);
        setTitleEditedManually(false);
      }
      if (extracted.amenity_slugs && extracted.amenity_slugs.length > 0) {
        setSelectedAmenities(extracted.amenity_slugs);
        summaryParts.push(`${extracted.amenity_slugs.length} amenities`);
      }
      if (extracted.house_rules && extracted.house_rules.length > 0) {
        setHouseRules(extracted.house_rules);
      }

      setAiSummary(
        summaryParts.length > 0
          ? `Extracted: ${summaryParts.join(' · ')} — review mandatory fields below.`
          : 'Parsed description. Check the mandatory fields below before publishing.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const resetForm = () => {
    setDescription('');
    setAiSummary(null);
    setMonthlyRent('');
    setAddressLine('');
    setTitle('');
    setTitleEditedManually(false);
    setDraftPhotos([]);
    setDraftVideo(null);
    setSecurityDeposit('');
    setMaintenanceMonthly('');
    setBrokerageAmount('');
    setNearbyLandmark('');
    setSelectedAmenities([]);
    setHouseRules([]);
    setAvailableFrom('');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!monthlyRent || Number(monthlyRent) < 1000) {
      setError('Enter a valid monthly rent (at least ₹1,000).');
      return;
    }

    setSubmitting(true);
    setPublishStage('Publishing listing...');
    setError(null);
    setSuccess(null);

    const parsedAvailableRooms = Math.max(1, Number(availableRooms || 1));
    const parsedTotalRooms = Math.max(parsedAvailableRooms, Number(totalRooms || 1));
    const parsedMaxOccupants = Math.max(parsedAvailableRooms, Number(maxOccupants || 2));

    let created: PropertyItem;
    try {
      created = await createProperty({
        title: title.trim(),
        description: description.trim(),
        property_type: bhkType === 'pg' ? 'pg_coliving' : propertyType,
        bhk_type: bhkType,
        furnishing_status: furnishingStatus,
        monthly_rent: Number(monthlyRent),
        rent_basis: rentBasis,
        security_deposit: Number(securityDeposit || 0),
        maintenance_monthly: Number(maintenanceMonthly || 0),
        brokerage_amount: Number(brokerageAmount || 0),
        electricity_arrangement: electricityArrangement,
        available_rooms: parsedAvailableRooms,
        total_rooms: parsedTotalRooms,
        max_occupants: parsedMaxOccupants,
        preferred_gender: preferredGender,
        preferred_tenant_type: preferredTenantType,
        ...(availableFrom ? { available_from: availableFrom } : {}),
        house_rules: houseRules,
        locality_slug: localitySlug,
        address_line: addressLine.trim(),
        nearby_landmark: nearbyLandmark.trim(),
        amenity_slugs: selectedAmenities,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create listing.');
      setSubmitting(false);
      setPublishStage('Publish listing');
      return;
    }

    const mediaWarnings: string[] = [];

    if (draftPhotos.length > 0) {
      const uploadedImages = [];
      for (let idx = 0; idx < draftPhotos.length; idx += 1) {
        setPublishStage(`Uploading photo ${idx + 1} of ${draftPhotos.length}...`);
        try {
          const img = await uploadPropertyImage(created.id, draftPhotos[idx], idx === 0);
          uploadedImages.push(img);
        } catch (imgErr) {
          mediaWarnings.push(
            imgErr instanceof Error ? imgErr.message : `Photo ${idx + 1} failed to upload.`
          );
        }
      }
      created = { ...created, images: uploadedImages };
    }

    if (draftVideo) {
      setPublishStage('Uploading walkthrough video...');
      try {
        created = await uploadPropertyVideo(created.id, draftVideo);
      } catch (vidErr) {
        mediaWarnings.push(
          vidErr instanceof Error ? vidErr.message : 'Video tour upload failed.'
        );
      }
    }

    setListings((prev) => [created, ...prev]);
    resetForm();
    setSubmitting(false);
    setPublishStage('Publish listing');

    if (mediaWarnings.length > 0) {
      setError(`Listing created, but some media failed: ${mediaWarnings.join(' ')}`);
    } else {
      const mediaNotes: string[] = [];
      if (created.images.length > 0) mediaNotes.push(`${created.images.length} photo(s)`);
      if (created.video_url) mediaNotes.push('walkthrough video');
      setSuccess(
        mediaNotes.length > 0
          ? `Listing published with ${mediaNotes.join(' & ')}!`
          : 'Listing published!'
      );
    }
  };

  const handleImageUpload = async (propertyId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    try {
      const img = await uploadPropertyImage(propertyId, file, true);
      setListings((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, images: [img, ...p.images] } : p))
      );
      setSuccess('Property photo uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleVideoUpload = async (propertyId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    try {
      const updated = await uploadPropertyVideo(propertyId, file);
      setListings((prev) => prev.map((p) => (p.id === propertyId ? updated : p)));
      setSuccess('Walkthrough video uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video upload failed.');
    }
  };

  const handleStatusChange = async (
    propertyId: string,
    status: PropertyItem['availability_status']
  ) => {
    try {
      const updated = await updatePropertyStatus(propertyId, status);
      setListings((prev) => prev.map((p) => (p.id === propertyId ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const optionalSummary = useMemo(() => {
    const items: string[] = [];
    if (securityDeposit) items.push(`Deposit ${formatINR(Number(securityDeposit))}`);
    if (brokerageAmount !== '') {
      items.push(
        Number(brokerageAmount) === 0
          ? 'Zero brokerage'
          : `Brokerage ${formatINR(Number(brokerageAmount))}`
      );
    }
    if (selectedAmenities.length > 0) items.push(`${selectedAmenities.length} amenities`);
    if (houseRules.length > 0) items.push(`${houseRules.length} rules`);
    return items.length > 0 ? items.join(' · ') : 'Deposit, brokerage, furnishing, rules & amenities';
  }, [brokerageAmount, houseRules.length, securityDeposit, selectedAmenities.length]);

  return (
    <section className="bhk-stack">
      <div className="bhk-add-header">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 26 }}>Add a flat listing</h1>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--bhk-text-secondary)' }}>
            Paste a short description to auto-fill details with AI, review the essentials, and add
            photos or a video tour.
          </p>
        </div>
      </div>

      {success && <div className="bhk-alert bhk-alert-success">{success}</div>}
      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      <form onSubmit={handleCreate} className="bhk-add-form">
        {/* Step 1: Description + AI Auto-Extract */}
        <div className="bhk-card bhk-add-step-card">
          <div className="bhk-add-step-head">
            <span className="bhk-add-step-badge">1</span>
            <div>
              <h2>
                Describe your flat or paste details <span className="bhk-req">*</span>
              </h2>
              <p>
                Write naturally or paste a WhatsApp flatmate message — AI extracts locality, rent,
                deposit, gender preference, rules, and amenities.
              </p>
            </div>
          </div>

          <textarea
            className="bhk-prompt-box bhk-add-desc-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              'Example: 2 BHK in Sector 3 Kharghar near Bharati Vidyapeeth. Female preferred, rent ₹8,500 per person, deposit ₹20,000, zero brokerage. Fridge, washing machine, geyser, wifi included. No smoking/drinking.'
            }
            required
          />

          <div className="bhk-add-ai-bar">
            <button
              type="button"
              className="bhk-add-ai-btn"
              disabled={extracting || description.trim().length < 8}
              onClick={() => void handleExtractFromDescription()}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>{extracting ? 'Extracting details...' : 'Auto-fill fields with AI'}</span>
            </button>
            <span className="bhk-add-ai-hint">Fills mandatory &amp; optional fields below</span>
          </div>

          {aiSummary && (
            <div className="bhk-inline-success" style={{ marginTop: 10 }}>
              {aiSummary}
            </div>
          )}
        </div>

        {/* Step 2: Mandatory Fields */}
        <div className="bhk-card bhk-add-step-card">
          <div className="bhk-add-step-head">
            <span className="bhk-add-step-badge">2</span>
            <div>
              <h2>Mandatory details</h2>
              <p>Only the core details seekers need to discover and filter your home.</p>
            </div>
          </div>

          <div className="bhk-form-grid">
            <label className="bhk-field">
              <span className="bhk-label">
                Area / Locality <span className="bhk-req">*</span>
              </span>
              <select
                className="bhk-input"
                value={localitySlug}
                onChange={(e) => setLocalitySlug(e.target.value)}
                required
              >
                {localities.length > 0 ? (
                  localities.map((loc) => (
                    <option key={loc.slug} value={loc.slug}>
                      {loc.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="kharghar">Kharghar</option>
                    <option value="nerul">Nerul</option>
                    <option value="seawoods">Seawoods</option>
                    <option value="cbd-belapur">CBD Belapur</option>
                    <option value="vashi">Vashi</option>
                    <option value="sanpada">Sanpada</option>
                    <option value="juinagar">Juinagar</option>
                  </>
                )}
              </select>
            </label>

            <div className="bhk-field">
              <span className="bhk-label">
                Monthly Rent (₹) <span className="bhk-req">*</span>
              </span>
              <div className="bhk-add-rent-row">
                <input
                  type="number"
                  className="bhk-input"
                  min={1000}
                  max={500000}
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(e.target.value)}
                  placeholder="e.g. 8500"
                  required
                />
                <div className="bhk-add-seg" role="group" aria-label="Rent pricing basis">
                  <button
                    type="button"
                    className={rentBasis === 'per_room' ? 'active' : ''}
                    onClick={() => setRentBasis('per_room')}
                  >
                    Per person
                  </button>
                  <button
                    type="button"
                    className={rentBasis === 'entire_flat' ? 'active' : ''}
                    onClick={() => setRentBasis('entire_flat')}
                  >
                    Entire flat
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bhk-field" style={{ marginTop: 14 }}>
            <span className="bhk-label">
              Flat Type <span className="bhk-req">*</span>
            </span>
            <div className="bhk-add-pill-row">
              {BHK_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`bhk-chip ${bhkType === opt.value ? 'selected' : ''}`}
                  onClick={() => setBhkType(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bhk-field" style={{ marginTop: 14 }}>
            <span className="bhk-label">
              Preferred Gender <span className="bhk-req">*</span>
            </span>
            <div className="bhk-add-pill-row">
              {GENDER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`bhk-chip ${preferredGender === opt.value ? 'selected' : ''}`}
                  onClick={() => setPreferredGender(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bhk-form-grid" style={{ marginTop: 14 }}>
            <label className="bhk-field">
              <span className="bhk-label">
                Sector / Building Address <span className="bhk-req">*</span>
              </span>
              <input
                type="text"
                className="bhk-input"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder="e.g. Sector 3, Belpada, Kharghar"
                required
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">
                Listing Title <span className="bhk-req">*</span>
              </span>
              <input
                type="text"
                className="bhk-input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleEditedManually(true);
                }}
                placeholder="e.g. 2 BHK in Sector 3, Kharghar"
                required
              />
            </label>
          </div>

          {/* Collapsible Optional Details */}
          <div className="bhk-add-optional-wrap">
            <button
              type="button"
              className="bhk-add-optional-toggle"
              aria-expanded={showOptional}
              onClick={() => setShowOptional((prev) => !prev)}
            >
              <div>
                <strong>More details</strong>
                <span>{optionalSummary}</span>
              </div>
              {showOptional ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {showOptional && (
              <div className="bhk-add-optional-body">
                <div className="bhk-form-grid">
                  <label className="bhk-field">
                    <span className="bhk-label">Furnishing</span>
                    <select
                      className="bhk-input"
                      value={furnishingStatus}
                      onChange={(e) => setFurnishingStatus(e.target.value)}
                    >
                      <option value="fully_furnished">Fully furnished</option>
                      <option value="semi_furnished">Semi-furnished</option>
                      <option value="unfurnished">Unfurnished</option>
                    </select>
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Tenant preference</span>
                    <select
                      className="bhk-input"
                      value={preferredTenantType}
                      onChange={(e) => setPreferredTenantType(e.target.value)}
                    >
                      <option value="any">Students or Working</option>
                      <option value="students">Students preferred</option>
                      <option value="working_professionals">Working professionals</option>
                      <option value="family">Family</option>
                    </select>
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Security deposit (₹)</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={0}
                      value={securityDeposit}
                      onChange={(e) => setSecurityDeposit(e.target.value)}
                      placeholder="e.g. 20000"
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Brokerage (₹, 0 if none)</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={0}
                      value={brokerageAmount}
                      onChange={(e) => setBrokerageAmount(e.target.value)}
                      placeholder="0"
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Society maintenance (₹/mo)</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={0}
                      value={maintenanceMonthly}
                      onChange={(e) => setMaintenanceMonthly(e.target.value)}
                      placeholder="0"
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Electricity</span>
                    <select
                      className="bhk-input"
                      value={electricityArrangement}
                      onChange={(e) => setElectricityArrangement(e.target.value)}
                    >
                      <option value="actual_meter">Actual meter bill</option>
                      <option value="included">Included in rent</option>
                      <option value="shared_split">Shared equally</option>
                    </select>
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Rooms / vacancies open</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={1}
                      value={availableRooms}
                      onChange={(e) => setAvailableRooms(e.target.value)}
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Total rooms</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={1}
                      value={totalRooms}
                      onChange={(e) => setTotalRooms(e.target.value)}
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Max occupants</span>
                    <input
                      type="number"
                      className="bhk-input"
                      min={1}
                      value={maxOccupants}
                      onChange={(e) => setMaxOccupants(e.target.value)}
                    />
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Available from</span>
                    <input
                      type="date"
                      className="bhk-input"
                      value={availableFrom}
                      onChange={(e) => setAvailableFrom(e.target.value)}
                    />
                  </label>
                </div>

                <label className="bhk-field" style={{ marginTop: 12 }}>
                  <span className="bhk-label">Nearby college or station</span>
                  <input
                    type="text"
                    className="bhk-input"
                    value={nearbyLandmark}
                    onChange={(e) => setNearbyLandmark(e.target.value)}
                    placeholder="e.g. 5 mins walk to Bharati Vidyapeeth & Kharghar station"
                  />
                </label>

                {amenities.length > 0 && (
                  <div className="bhk-field" style={{ marginTop: 12 }}>
                    <span className="bhk-label">Amenities</span>
                    <div className="bhk-chips-row" style={{ margin: 0 }}>
                      {amenities.map((amenity) => {
                        const selected = selectedAmenities.includes(amenity.slug);
                        return (
                          <button
                            key={amenity.slug}
                            type="button"
                            className={`bhk-chip ${selected ? 'selected' : ''}`}
                            onClick={() => toggleAmenity(amenity.slug)}
                          >
                            {amenity.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="bhk-field" style={{ marginTop: 12 }}>
                  <span className="bhk-label">House rules</span>
                  <div className="bhk-chips-row" style={{ margin: '0 0 8px' }}>
                    {Array.from(new Set([...QUICK_RULES, ...houseRules])).map((rule) => (
                      <button
                        key={rule}
                        type="button"
                        className={`bhk-chip ${houseRules.includes(rule) ? 'selected' : ''}`}
                        onClick={() => toggleRule(rule)}
                      >
                        {rule}
                      </button>
                    ))}
                  </div>
                  <div className="bhk-add-rule-row">
                    <input
                      type="text"
                      className="bhk-input"
                      value={customRule}
                      onChange={(e) => setCustomRule(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomRule();
                        }
                      }}
                      placeholder="Add another rule (e.g. Visitors allowed till 9 PM)"
                    />
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={handleAddCustomRule}
                    >
                      Add rule
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Step 3: Photos & Video Upload */}
        <div className="bhk-card bhk-add-step-card">
          <div className="bhk-add-step-head">
            <span className="bhk-add-step-badge">3</span>
            <div>
              <h2>Photos &amp; walkthrough video</h2>
              <p>Listings with real room photos and a quick video tour get verified much faster.</p>
            </div>
          </div>

          <div className="bhk-add-media-grid">
            <div className="bhk-add-media-box">
              <div className="bhk-add-media-top">
                <span className="bhk-add-media-title">
                  <Camera size={16} aria-hidden="true" />
                  Room &amp; Flat Photos ({draftPhotos.length}/6)
                </span>
                <span className="bhk-add-media-sub">JPG, PNG, WebP · max 5 MB each</span>
              </div>

              <label className="bhk-add-upload-trigger">
                <Upload size={16} aria-hidden="true" />
                <span>{draftPhotos.length > 0 ? 'Add more photos' : 'Choose photos'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={handleSelectPhotos}
                  hidden
                />
              </label>

              {photoPreviews.length > 0 && (
                <div className="bhk-add-thumb-grid">
                  {photoPreviews.map((item, idx) => (
                    <div key={`${item.file.name}-${idx}`} className="bhk-add-thumb-item">
                      <img src={item.url} alt={`Selected room ${idx + 1}`} />
                      {idx === 0 && <span className="bhk-add-cover-badge">Cover</span>}
                      <button
                        type="button"
                        className="bhk-add-remove-btn"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() =>
                          setDraftPhotos((prev) => prev.filter((_, fileIdx) => fileIdx !== idx))
                        }
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bhk-add-media-box">
              <div className="bhk-add-media-top">
                <span className="bhk-add-media-title">
                  <Video size={16} aria-hidden="true" />
                  Walkthrough Video {draftVideo ? '(1/1)' : '(Optional)'}
                </span>
                <span className="bhk-add-media-sub">MP4, MOV, WEBM · max 25 MB</span>
              </div>

              {!draftVideo ? (
                <label className="bhk-add-upload-trigger">
                  <Video size={16} aria-hidden="true" />
                  <span>Upload video tour</span>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    onChange={handleSelectVideo}
                    hidden
                  />
                </label>
              ) : (
                <div className="bhk-add-video-preview">
                  {videoPreviewUrl && (
                    <video src={videoPreviewUrl} controls playsInline preload="metadata" />
                  )}
                  <div className="bhk-add-video-meta">
                    <div>
                      <strong>{draftVideo.name}</strong>
                      <span>{(draftVideo.size / (1024 * 1024)).toFixed(1)} MB</span>
                    </div>
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() => setDraftVideo(null)}
                    >
                      Remove video
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bhk-add-submit-bar">
            <button type="submit" className="bhk-btn-primary" disabled={submitting}>
              {publishStage}
            </button>
            <span className="bhk-add-submit-note">
              Published right away · Our team checks photos/videos before marking Verified.
            </span>
          </div>
        </div>
      </form>

      {/* Existing Listings */}
      <div className="bhk-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Your listings ({listings.length})</h2>
        {loading ? (
          <p style={{ color: 'var(--bhk-text-secondary)' }}>Loading your properties...</p>
        ) : listings.length === 0 ? (
          <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
            You haven&apos;t published any properties yet.
          </p>
        ) : (
          <div className="bhk-stack">
            {listings.map((item) => (
              <div key={item.id} className="bhk-owner-listing-row">
                <div>
                  <Link to={`/flats/${item.id}`} style={{ fontWeight: 700, fontSize: 15 }}>
                    {item.title}
                  </Link>
                  <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 2 }}>
                    {formatBhkLabel(item.bhk_type)} · {item.locality.name} ·{' '}
                    {formatINR(item.monthly_rent)}/
                    {item.rent_basis === 'per_room' ? 'person' : 'mo'} ·{' '}
                    <strong>{item.availability_status}</strong> ·{' '}
                    {item.images.length} photo(s) ·{' '}
                    {item.video_url ? 'Video uploaded' : 'No video'} ·{' '}
                    {item.is_verified ? 'Verified' : 'Pending verification'}
                  </div>
                </div>

                <div className="bhk-inline-badges">
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    onClick={() =>
                      void reconfirmProperty(item.id)
                        .then((updated) => {
                          setListings((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
                          setSuccess(`Confirmed availability for "${item.title}".`);
                        })
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : 'Reconfirm failed.')
                        )
                    }
                  >
                    Confirm available
                  </button>
                  {!item.is_verified && (
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() =>
                        void requestVerification(item.id, 'document', 'Submitted by owner')
                          .then(() =>
                            setSuccess(`Verification request submitted for "${item.title}".`)
                          )
                          .catch((err) =>
                            setError(err instanceof Error ? err.message : 'Request failed.')
                          )
                      }
                    >
                      Request verification
                    </button>
                  )}
                  <label className="bhk-btn-outline" style={{ cursor: 'pointer' }}>
                    Add photo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleImageUpload(item.id, e)}
                      hidden
                    />
                  </label>
                  <label className="bhk-btn-outline" style={{ cursor: 'pointer' }}>
                    {item.video_url ? 'Replace video' : 'Add video'}
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm"
                      onChange={(e) => void handleVideoUpload(item.id, e)}
                      hidden
                    />
                  </label>
                  {item.availability_status === 'active' ? (
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() => void handleStatusChange(item.id, 'paused')}
                    >
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() => void handleStatusChange(item.id, 'active')}
                    >
                      Activate
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Received Enquiries */}
      <div className="bhk-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Received enquiries ({enquiries.length})</h2>
        {enquiries.length === 0 ? (
          <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
            No enquiries received yet.
          </p>
        ) : (
          enquiries.map((enq) => (
            <div key={enq.id} className="bhk-owner-listing-row">
              <div>
                <strong>{enq.seeker_name}</strong> on <em>{enq.property_title}</em> ·{' '}
                <span className="bhk-tag-warm">{enq.status}</span>
                <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
                  {enq.message}
                </div>
              </div>
              <div className="bhk-inline-badges">
                {enq.conversation_id && (
                  <Link
                    to={`/chats?conversation=${enq.conversation_id}`}
                    className="bhk-btn-primary"
                    style={{ padding: '8px 14px' }}
                  >
                    Open chat
                  </Link>
                )}
                <button
                  type="button"
                  className="bhk-btn-outline"
                  onClick={() =>
                    void updateEnquiryStatus(enq.id, 'visit_scheduled').then((updated) =>
                      setEnquiries((prev) => prev.map((e) => (e.id === enq.id ? updated : e)))
                    )
                  }
                >
                  Schedule visit
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
