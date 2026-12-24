import { useState, useEffect, useMemo, useCallback } from 'react'
import { useEvents, useEventsError, useEventsLoading, useReloadEvents } from '../data/EventsContext.jsx'
import { fetchAllVenues } from '../data/eventsStore.js'
import { todayKey } from '../data/dateFilter.js'
import { resolveVenueType, VENUE_TYPES } from '../data/venueTypes.js'
import { useView, useSwitchView } from '../data/appMode.js'
import Header from '../components/Header.jsx'
import ViewToggle from '../components/ViewToggle.jsx'
import CategoryFilter from '../components/CategoryFilter.jsx'
import VenueTypeFilter from '../components/VenueTypeFilter.jsx'
import DayStrip from '../components/DayStrip.jsx'
import EventCard from '../components/EventCard.jsx'
import VenueCard from '../components/VenueCard.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { matchesQuery, matchesVenueQuery } from '../data/search.js'
import ErrorBanner from '../components/ErrorBanner.jsx'
import './BrowsePage.css'
import { useWithoutHidden } from '../data/hiddenVenuesStore.js'
import { useAdvanced, matchEvent, matchVenue, ownsDates, activeCount, updateAdvanced, resetAdvanced } from '../data/advancedSearch.js'
import { useUserLocation } from '../data/location.js'
import { areaFromAddress } from '../lib/area.js'
import AdvancedSearch, { AdvancedButton, AdvancedSummary } from '../components/AdvancedSearch.jsx'
import { track } from '../lib/analytics.js'
import { useSpecialsByVenue } from '../data/specials.js'

export default function BrowsePage() {
  const events = useEvents()
  const eventsError = useEventsError()
  const eventsLoading = useEventsLoading()
  const reloadEvents = useReloadEvents()
  const mode = useView()
  const switchView = useSwitchView()
  const [category, setCategory] = useState('all')
  const [venueType, setVenueType] = useState('all')
  const [day, setDay] = useState(() => todayKey())
  const [query, setQuery] = useState('')
  const [allVenues, setVenues] = useState([])
  // Minus any the person has hidden ("Hide this venue").
  const venues = useWithoutHidden(allVenues, 'id')
  const [venuesError, setVenuesError] = useState(false)
  const [venuesLoading, setVenuesLoading] = useState(true)
  const adv = useAdvanced()
  const specials = useSpecialsByVenue()
  const [advOpen, setAdvOpen] = useState(false)
  const { coords, request: requestLocation } = useUserLocation()

  // Only fetched once the venues view is opened — someone who only ever
  // browses events never pays for it.
  const loadVenues = useCallback(() => {
    fetchAllVenues()
      .then(vs => { setVenues(vs); setVenuesError(false) })
      .catch(() => setVenuesError(true))
      .finally(() => setVenuesLoading(false))
  }, [])

  useEffect(() => { if (mode === 'venues') loadVenues() }, [mode, loadVenues])

  const eventsFor = s => events.filter(e =>
    (category === 'all' || e.category === category) &&
    matchEvent(e, s, { coords, day, specials }) &&
    matchesQuery(e, query, specials.get(String(e.venueId)))
  )
  const filtered = eventsFor(adv)
  const sorted = [...filtered].sort((a, b) =>
    (a.startsAt || a.time).localeCompare(b.startsAt || b.time)
  )

  // Same rule as the map: offer only the types the loaded venues actually
  // use, so no chip empties the list.
  const venueTypesPresent = useMemo(() => {
    const present = new Set(venues.map(v => resolveVenueType(v.type)))
    return VENUE_TYPES.filter(t => present.has(t))
  }, [venues])

  const venuesFor = useCallback(s => venues
    .filter(v => venueType === 'all' || resolveVenueType(v.type) === venueType)
    .filter(v => matchVenue(v, s, { coords, specials }))
    .filter(v => matchesVenueQuery(v, query, specials.get(String(v.id)))),
    [venues, venueType, query, coords, specials]
  )
  const filteredVenues = useMemo(
    () => venuesFor(adv).sort((a, b) => a.name.localeCompare(b.name)),
    [venuesFor, adv]
  )

  // For Advanced search: the areas there is something in.
  const areas = useMemo(() => {
    const list = mode === 'venues' ? venues.map(v => v.address) : events.map(e => e.address)
    return [...new Set(list.map(areaFromAddress).filter(Boolean))].sort()
  }, [mode, venues, events])
  const typesForAdvanced = useMemo(() => {
    const list = mode === 'venues' ? venues.map(v => v.type) : events.map(e => e.venueType)
    const present = new Set(list.filter(Boolean).map(resolveVenueType))
    return VENUE_TYPES.filter(t => present.has(t))
  }, [mode, venues, events])
  const filtering = activeCount(adv, mode) > 0

  // Tapping a day hands the dates back to the day picker.
  function pickDay(d) {
    if (ownsDates(adv)) updateAdvanced({ dates: null, from: '', to: '', weekdays: [] })
    setDay(d)
  }

  // Upcoming events per venue, for the count on each card.
  const eventsPerVenue = useMemo(() => {
    const counts = new Map()
    for (const e of events) if (e.venueId) counts.set(e.venueId, (counts.get(e.venueId) ?? 0) + 1)
    return counts
  }, [events])

  const showingVenues = mode === 'venues'
  const count = showingVenues ? filteredVenues.length : filtered.length

  // That somebody searched and whether it found anything, never what they
  // typed. Waits until they stop typing.
  const searching = query.trim().length > 1 && !eventsLoading && !(showingVenues && venuesLoading)
  const found = count > 0
  useEffect(() => {
    if (!searching) return
    const t = setTimeout(() => track('search_used', { view: mode, found }), 1500)
    return () => clearTimeout(t)
  }, [searching, query, found, mode])

  const noun = showingVenues
    ? (count === 1 ? 'venue' : 'venues')
    : (count === 1 ? 'event' : 'events')

  return (
    <div className="browse-page">
      <Header>
        <span className="event-count">{count} {noun}</span>
      </Header>
      <div className="page-column">
      <ViewToggle mode={mode} onChange={switchView} />
      <div className="search-row">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder={showingVenues ? 'Search venues…' : 'Search events…'}
        />
        <AdvancedButton state={adv} mode={mode} onClick={() => setAdvOpen(true)} />
      </div>

      {showingVenues ? (
        <VenueTypeFilter types={venueTypesPresent} active={venueType} onChange={t => { setVenueType(t); if (t !== 'all') track('filter_used', { filter: 'venue_type', value: t }) }} />
      ) : (
        <>
          <DayStrip active={ownsDates(adv) ? null : day} onChange={pickDay} />
          <CategoryFilter active={category} onChange={c => { setCategory(c); if (c !== 'all') track('filter_used', { filter: 'category', value: c }) }} />
        </>
      )}
      <AdvancedSummary state={adv} mode={mode} />

      {!showingVenues && eventsError && (
        <ErrorBanner message="Couldn't load events. Check your connection." onRetry={reloadEvents} />
      )}
      {showingVenues && venuesError && (
        <ErrorBanner message="Couldn't load venues. Check your connection." onRetry={loadVenues} />
      )}

      <div className="browse-list card-grid">
        {showingVenues ? (
          venuesLoading ? (
            <p className="browse-status">Loading venues…</p>
          ) : filteredVenues.length === 0 && !venuesError ? (
            <div className="browse-empty">
              <p className="browse-empty-title">{filtering ? 'No venues match these filters' : 'No venues found'}</p>
              <p className="browse-empty-sub">
                {query.trim() ? 'Try a different search.' : filtering ? '' : 'Nothing listed here yet.'}
              </p>
              {filtering && <button className="browse-clear" onClick={resetAdvanced}>Clear filters</button>}
            </div>
          ) : (
            filteredVenues.map(venue => (
              <VenueCard key={venue.id} venue={venue} eventCount={eventsPerVenue.get(venue.id) ?? 0} />
            ))
          )
        ) : eventsLoading ? (
          <p className="browse-status">Loading events…</p>
        ) : sorted.length === 0 && !eventsError ? (
          <div className="browse-empty">
            <p className="browse-empty-title">{filtering ? 'Nothing matches these filters' : 'Nothing on this day'}</p>
            <p className="browse-empty-sub">
              {query.trim()
                ? 'Try a different search, or another day.'
                : filtering ? 'Try removing one or two.' : 'Try another day or category.'}
            </p>
            {filtering && <button className="browse-clear" onClick={resetAdvanced}>Clear filters</button>}
          </div>
        ) : (
          sorted.map(event => (
            <EventCard key={event.id} event={event} showDate={ownsDates(adv)} />
          ))
        )}
      </div>
      </div>
      {advOpen && (
        <AdvancedSearch
          mode={mode}
          onClose={() => setAdvOpen(false)}
          countFor={s => (showingVenues ? venuesFor(s) : eventsFor(s)).length}
          areas={areas}
          venueTypes={typesForAdvanced}
          locationOn={Boolean(coords)}
          onRequestLocation={requestLocation}
        />
      )}
    </div>
  )
}
