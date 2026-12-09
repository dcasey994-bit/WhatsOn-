// Free-text matching for the search bar. Kept out of the component file so it
// can be imported without dragging a component along with it.
//
// Every word typed has to match something, so "quiz balham" finds quizzes in
// Balham. Tags and features match by name and by the everyday words for them
// ("dogs" finds Dog friendly) — see `words` in tags.js.
import { resolveVenueType } from './venueTypes.js'
import { getCategory } from './events.js'
import { searchText } from './tags.js'
import { areaFromAddress } from '../lib/area.js'
import { specialsSearchText } from './specials.js'

function words(query) {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

function matchesAll(haystack, query) {
  const ws = words(query)
  if (!ws.length) return true
  // The whole phrase first, so "open mic" or "beer garden" match as one.
  const q = ws.join(' ')
  if (haystack.includes(q)) return true
  return ws.every(w => haystack.includes(w))
}

// Match a venue against a free-text query (name, address, area, type,
// features). The type is resolved first so searching "pub" still finds a venue
// whose stored type was retired.
// `specials`: the venue's Food & Drink Specials, so "happy hour" finds it.
export function matchesVenueQuery(venue, query, specials = null) {
  if (!query.trim()) return true
  const haystack = [
    venue.name, venue.address, areaFromAddress(venue.address),
    resolveVenueType(venue.type), searchText([], venue.features), specialsSearchText(specials),
  ].filter(Boolean).join(' ').toLowerCase()
  return matchesAll(haystack, query)
}

// Match an event against a free-text query (name, venue, area, category,
// tags, the venue's features)
export function matchesQuery(event, query, specials = null) {
  if (!query.trim()) return true
  const haystack = [
    event.name, event.venue, areaFromAddress(event.address),
    getCategory(event.category).label, event.category,
    resolveVenueType(event.venueType), searchText(event.tags, event.features), specialsSearchText(specials),
  ].filter(Boolean).join(' ').toLowerCase()
  return matchesAll(haystack, query)
}
