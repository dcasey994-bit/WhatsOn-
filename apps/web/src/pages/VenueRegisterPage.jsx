import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { venuePath, VENUE_HOME } from '../data/appMode.js'
import { registerVenue, normalizeWebsite, notifyVenueSubmitted, uploadEventImage } from '../data/eventsStore.js'
import AddressPicker from '../components/AddressPicker.jsx'
import { VENUE_TYPES } from '../data/venueTypes.js'
import Header from '../components/Header.jsx'
import './VenuePage.css'

const BLANK_VENUE = {
  name: '', address: '',
  phone: '', website: '', capacity: '', type: 'Pub', role: '', cover_image_url: '',
}

// What the person registering does at the venue. Shown to WhatsOn? staff when
// they check the venue; values match venues_submitter_role_check.
const ROLES = [
  ['owner', 'Owner'],
  ['manager', 'Manager'],
  ['staff', 'I work there'],
  ['promoter', 'Promoter / I run events there'],
  ['other', 'Other'],
]

export default function VenueRegisterPage() {
  const navigate = useNavigate()
  const [venueForm, setVenueForm] = useState(BLANK_VENUE)
  const [geocoded, setGeocoded] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [uploadingCover, setUploadingCover] = useState(false)

  function setV(field) {
    return e => setVenueForm(f => ({ ...f, [field]: e.target.value }))
  }

  async function handleCoverUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingCover(true)
    setError(null)
    try {
      const url = await uploadEventImage(file)
      setVenueForm(f => ({ ...f, cover_image_url: url }))
    } catch {
      setError('Could not upload the photo. Please try a smaller JPG or PNG.')
    }
    setUploadingCover(false)
  }

  async function handleRegisterVenue(e) {
    e.preventDefault()
    if (!geocoded) { setError('Find your address and confirm the pin first.'); return }
    setSaving(true)
    setError(null)
    try {
      const v = await registerVenue({
        name: venueForm.name,
        address: venueForm.address,
        lat: geocoded.lat,
        lng: geocoded.lng,
        phone: venueForm.phone || null,
        website: normalizeWebsite(venueForm.website),
        capacity: venueForm.capacity ? Number(venueForm.capacity) : null,
        type: venueForm.type,
        submitter_role: venueForm.role || null,
        cover_image_url: venueForm.cover_image_url || null,
      })
      // Staff check every venue before it goes on the map; tell them this one
      // is waiting. Best effort — it is in their queue regardless.
      await notifyVenueSubmitted(v)
      navigate(venuePath(v.id), { replace: true })
    } catch (err) {
      console.error('registerVenue failed', err)
      setError('Could not register venue. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div className="venue-page">
      <Header title="Add a venue" />
      <div className="add-event-form">
        <button className="vp-back-link" onClick={() => navigate(VENUE_HOME)}>← My Venues</button>
        <p className="venue-intro">
          Add your venue and start posting events — free while we launch. The WhatsOn? team checks every venue before it goes on the map, usually within a day.
        </p>
        {error && <p className="form-error">{error}</p>}
        <form onSubmit={handleRegisterVenue}>
          <label>
            Venue name
            <input required value={venueForm.name} onChange={setV('name')} placeholder="e.g. The Crooked Lantern" />
          </label>
          <AddressPicker
            address={venueForm.address}
            onAddressChange={next => setVenueForm(f => ({ ...f, address: next }))}
            value={geocoded}
            onChange={setGeocoded}
          />
          <label>
            Venue type
            <select value={venueForm.type} onChange={setV('type')}>
              {VENUE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>
            Your role at the venue
            <select required value={venueForm.role} onChange={setV('role')}>
              <option value="" disabled>Choose one</option>
              {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Venue phone number
            <input required type="tel" value={venueForm.phone} onChange={setV('phone')} placeholder="e.g. 020 7946 0000" />
            <span className="form-hint">The venue's own number. We may call it to check it's you.</span>
          </label>
          <div className="form-row">
            <label>
              Capacity (optional)
              <input type="number" min="1" value={venueForm.capacity} onChange={setV('capacity')} placeholder="e.g. 200" />
            </label>
          </div>
          <label>
            Website (optional)
            <input value={venueForm.website} onChange={setV('website')} placeholder="e.g. example.com" />
          </label>
          <label>
            Venue photo (optional)
            {venueForm.cover_image_url && (
              <div className="image-preview" style={{ backgroundImage: `url(${venueForm.cover_image_url})` }}>
                <button type="button" className="image-remove" onClick={() => setVenueForm(f => ({ ...f, cover_image_url: '' }))}>
                  Remove
                </button>
              </div>
            )}
            <input type="file" accept="image/*" onChange={handleCoverUpload} disabled={uploadingCover} />
            {uploadingCover && <span className="upload-hint">Uploading…</span>}
            <span className="form-hint">Shown at the top of your venue page. A photo of the bar or the front works well.</span>
          </label>
          <button type="submit" className="post-btn" disabled={saving || !geocoded || uploadingCover}>
            {saving ? 'Registering…' : 'Register venue'}
          </button>
        </form>
      </div>
    </div>
  )
}
