import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
  type Locality,
  type PropertyAmenity,
  type PropertyItem,
} from '../api/properties';

export function OwnerPage() {
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [enquiries, setEnquiries] = useState<PropertyEnquiryItem[]>([]);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [amenities, setAmenities] = useState<PropertyAmenity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [bhkType, setBhkType] = useState('2bhk');
  const [furnishingStatus, setFurnishingStatus] = useState('fully_furnished');
  const [localitySlug, setLocalitySlug] = useState('nerul');
  const [addressLine, setAddressLine] = useState('');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('20000');
  const [securityDeposit, setSecurityDeposit] = useState('40000');
  const [maintenanceMonthly, setMaintenanceMonthly] = useState('1600');
  const [availableRooms, setAvailableRooms] = useState('1');
  const [totalRooms, setTotalRooms] = useState('2');
  const [maxOccupants, setMaxOccupants] = useState('2');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(['wifi']);
  const [draftPhotos, setDraftPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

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

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      let created = await createProperty({
        title: title.trim(),
        description: description.trim(),
        bhk_type: bhkType,
        furnishing_status: furnishingStatus,
        locality_slug: localitySlug,
        address_line: addressLine.trim(),
        nearby_landmark: nearbyLandmark.trim(),
        monthly_rent: Number(monthlyRent),
        security_deposit: Number(securityDeposit || 0),
        maintenance_monthly: Number(maintenanceMonthly || 0),
        available_rooms: Number(availableRooms || 1),
        total_rooms: Number(totalRooms || 1),
        max_occupants: Number(maxOccupants || 2),
        amenity_slugs: selectedAmenities,
      });
      if (draftPhotos.length > 0) {
        const uploadedImages = [];
        for (let idx = 0; idx < draftPhotos.length; idx += 1) {
          const img = await uploadPropertyImage(created.id, draftPhotos[idx], idx === 0);
          uploadedImages.push(img);
        }
        created = { ...created, images: uploadedImages };
      }
      setListings((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setAddressLine('');
      setNearbyLandmark('');
      setDraftPhotos([]);
      setSuccess(
        draftPhotos.length > 0
          ? `Property listing & ${draftPhotos.length} photo(s) published!`
          : 'Property listing created.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImageUpload = async (propertyId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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

  return (
    <section className="bhk-stack">
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Owner listings</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
          Publish verified-ready Navi Mumbai flats, upload photos, and manage availability.
        </p>
      </div>

      {success && <div className="bhk-alert bhk-alert-success">{success}</div>}
      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      <div className="bhk-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Add a property listing</h2>
        <form onSubmit={handleCreate} className="bhk-form">
          <div className="bhk-form-grid">
            <label className="bhk-field">
              <span className="bhk-label">Listing title</span>
              <input
                type="text"
                className="bhk-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Palm Grove, Nerul Sector 15"
                required
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Locality</span>
              <select
                className="bhk-input"
                value={localitySlug}
                onChange={(e) => setLocalitySlug(e.target.value)}
              >
                {localities.map((loc) => (
                  <option key={loc.slug} value={loc.slug}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="bhk-field">
              <span className="bhk-label">BHK configuration</span>
              <select
                className="bhk-input"
                value={bhkType}
                onChange={(e) => setBhkType(e.target.value)}
              >
                <option value="pg">PG / Hostel</option>
                <option value="1rk">1 RK</option>
                <option value="1bhk">1 BHK</option>
                <option value="2bhk">2 BHK</option>
                <option value="3bhk">3 BHK</option>
                <option value="4bhk_plus">4+ BHK</option>
              </select>
            </label>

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
              <span className="bhk-label">Monthly rent (entire flat, ₹)</span>
              <input
                type="number"
                className="bhk-input"
                min={1000}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                required
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Security deposit (₹)</span>
              <input
                type="number"
                className="bhk-input"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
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
              <span className="bhk-label">Available rooms</span>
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
          </div>

          <label className="bhk-field">
            <span className="bhk-label">Street / building address</span>
            <input
              type="text"
              className="bhk-input"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="e.g. Sector 15, Nerul, Navi Mumbai 400706"
              required
            />
          </label>

          <label className="bhk-field">
            <span className="bhk-label">Nearby college or station</span>
            <input
              type="text"
              className="bhk-input"
              value={nearbyLandmark}
              onChange={(e) => setNearbyLandmark(e.target.value)}
              placeholder="e.g. 0.8 km from Terna College"
            />
          </label>

          <label className="bhk-field">
            <span className="bhk-label">Description</span>
            <textarea
              className="bhk-prompt-box"
              style={{ minHeight: 80 }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share flat layout, sunlight, kitchen setup, and tenant preferences..."
              required
            />
          </label>

          <div className="bhk-field">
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

          <div className="bhk-field">
            <span className="bhk-label">Property photos (JPG, PNG, WebP — saved to cloud storage)</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="bhk-input"
              onChange={(e) => setDraftPhotos(Array.from(e.target.files || []).slice(0, 6))}
            />
            {draftPhotos.length > 0 && (
              <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                {draftPhotos.length} photo(s) ready to upload (1st photo will be cover).
              </span>
            )}
          </div>

          <div>
            <button type="submit" className="bhk-btn-primary" disabled={submitting}>
              {submitting ? 'Publishing...' : 'Publish property'}
            </button>
          </div>
        </form>
      </div>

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
                  <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
                    {formatBhkLabel(item.bhk_type)} · {item.locality.name} ·{' '}
                    {formatINR(item.monthly_rent)}/mo · Status:{' '}
                    <strong>{item.availability_status}</strong> · Confirmed{' '}
                    {new Date(item.last_confirmed_at).toLocaleDateString('en-IN')} ·{' '}
                    {item.is_verified ? 'Verified' : 'Unverified'}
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
