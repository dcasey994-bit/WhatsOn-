// Venue features and event tags (migration 023). A fixed list we choose, so
// filters stay clean and nothing needs moderating. The database refuses any
// key not in known_venue_features() / known_event_tags() — add a new one there
// and here together.
import { CATEGORIES, getCategory } from './events.js'

// `words`: other things people type that should find it in the search box.
export const VENUE_FEATURES = [
  { key: 'beer_garden',       label: 'Beer garden',        icon: '🌳', group: 'venue', words: ['garden', 'outdoor', 'outside', 'terrace'] },
  { key: 'dog_friendly',      label: 'Dog friendly',       icon: '🐶', group: 'venue', words: ['dog', 'dogs', 'pet'] },
  { key: 'family_friendly',   label: 'Family friendly',    icon: '👨‍👩‍👧', group: 'venue', words: ['kids', 'children', 'family'] },
  { key: 'big_screens',       label: 'Big screens',        icon: '📺', group: 'venue', words: ['screen', 'sky', 'tnt', 'football'] },
  { key: 'pool_darts',        label: 'Pool / darts',       icon: '🎱', group: 'venue', words: ['pool', 'darts', 'snooker', 'games'] },
  { key: 'function_room',     label: 'Function room',      icon: '🚪', group: 'venue', words: ['private hire', 'party room', 'function'] },
  { key: 'late_licence',      label: 'Late licence',       icon: '🌙', group: 'venue', words: ['late'] },
  { key: 'sunday_roast',      label: 'Sunday roast',       icon: '🍖', group: 'food',  words: ['roast', 'sunday lunch'] },
  { key: 'vegan',             label: 'Vegan options',      icon: '🌱', group: 'food',  words: ['vegan', 'vegetarian', 'plant based'] },
  { key: 'craft_beer',        label: 'Craft beer',         icon: '🍺', group: 'food',  words: ['ale', 'craft', 'ipa'] },
  { key: 'cocktails',         label: 'Cocktails',          icon: '🍸', group: 'food',  words: ['cocktail'] },
  { key: 'step_free',         label: 'Step-free access',   icon: '♿', group: 'access', words: ['wheelchair', 'accessible', 'disabled', 'step free'] },
  { key: 'accessible_toilet', label: 'Accessible toilet',  icon: '🚻', group: 'access', words: ['wheelchair', 'accessible', 'disabled'] },
]

export const FEATURE_GROUPS = [
  { key: 'venue',  label: 'The venue' },
  { key: 'food',   label: 'Food & drink' },
  { key: 'access', label: 'Access' },
]

// `category`: the event category the tag belongs to; null = any category.
export const EVENT_TAGS = [
  { key: 'covers',         label: 'Covers band',       icon: '🎤', category: 'music',  words: ['cover', 'covers'] },
  { key: 'tribute',        label: 'Tribute act',       icon: '⭐', category: 'music',  words: ['tribute'] },
  { key: 'acoustic',       label: 'Acoustic',          icon: '🪕', category: 'music',  words: ['acoustic', 'unplugged'] },
  { key: 'open_mic',       label: 'Open mic',          icon: '🎙', category: 'music',  words: ['open mic', 'openmic'] },
  { key: 'dj',             label: 'DJ',                icon: '🎧', category: 'music',  words: ['dj', 'dance', 'club night'] },
  { key: 'jazz',           label: 'Jazz',              icon: '🎷', category: 'music',  words: ['jazz', 'blues', 'swing'] },
  { key: 'indie_rock',     label: 'Indie / rock',      icon: '🎸', category: 'music',  words: ['indie', 'rock', 'band'] },
  { key: 'standup',        label: 'Stand-up',          icon: '😂', category: 'comedy', words: ['stand up', 'standup', 'comedy', 'comedian'] },
  { key: 'drag',           label: 'Drag',              icon: '👑', category: 'comedy', words: ['drag', 'queen'] },
  { key: 'karaoke',        label: 'Karaoke',           icon: '🎤', category: 'comedy', words: ['karaoke', 'singalong'] },
  { key: 'cabaret',        label: 'Cabaret',           icon: '💃', category: 'comedy', words: ['cabaret', 'burlesque'] },
  { key: 'general_quiz',   label: 'General knowledge', icon: '🧠', category: 'quiz',   words: ['trivia', 'general knowledge'] },
  { key: 'music_bingo',    label: 'Music bingo',       icon: '🎵', category: 'quiz',   words: ['bingo', 'music bingo'] },
  { key: 'premier_league', label: 'Premier League',    icon: '⚽', category: 'sports', words: ['football', 'premier league', 'prem', 'epl', 'soccer'] },
  { key: 'rugby',          label: 'Rugby',             icon: '🏉', category: 'sports', words: ['rugby', 'six nations'] },
  { key: 'f1',             label: 'F1',                icon: '🏎', category: 'sports', words: ['f1', 'formula 1', 'formula one', 'grand prix'] },
  { key: 'boxing',         label: 'Boxing',            icon: '🥊', category: 'sports', words: ['boxing', 'fight', 'ufc'] },
  { key: 'darts',          label: 'Darts',             icon: '🎯', category: 'sports', words: ['darts'] },
  { key: 'tasting',        label: 'Tasting',           icon: '🥃', category: 'food',   words: ['tasting', 'whisky', 'whiskey', 'wine', 'gin', 'beer tasting'] },
  { key: 'supper_club',    label: 'Supper club',       icon: '🍽', category: 'food',   words: ['supper club', 'dinner', 'supper'] },
  { key: 'meet_brewer',    label: 'Meet the brewer',   icon: '🍺', category: 'food',   words: ['brewer', 'tap takeover', 'brewery', 'craft beer'] },
  { key: 'cooking_class',  label: 'Cooking class',     icon: '👩‍🍳', category: 'food',   words: ['cooking', 'class', 'masterclass', 'workshop', 'cocktail class'] },
  { key: 'food_popup',     label: 'Food pop-up',       icon: '🌮', category: 'food',   words: ['pop up', 'popup', 'market', 'street food', 'residency'] },
  { key: 'food_festival',  label: 'Food festival',     icon: '🎪', category: 'food',   words: ['festival', 'beer festival', 'oktoberfest'] },
  { key: 'pairing_dinner', label: 'Pairing dinner',    icon: '🍷', category: 'food',   words: ['pairing', 'wine dinner', 'tasting menu'] },
  { key: 'adults_only',    label: '18+',               icon: '🔞', category: null,     words: ['18', 'adults'] },
  { key: 'family',         label: 'Family friendly',   icon: '👨‍👩‍👧', category: null,     words: ['kids', 'children', 'family'] },
]

export const MAX_EVENT_TAGS = 5

const FEATURE_BY_KEY = Object.fromEntries(VENUE_FEATURES.map(f => [f.key, f]))
const TAG_BY_KEY = Object.fromEntries(EVENT_TAGS.map(t => [t.key, t]))

export const featureInfo = key => FEATURE_BY_KEY[key] || null
export const tagInfo = key => TAG_BY_KEY[key] || null

// The current key for an event's category ('karaoke' → 'comedy').
export function categoryKey(key) {
  const cat = getCategory(key)
  return Object.keys(CATEGORIES).find(k => CATEGORIES[k] === cat)
}

// Tags a venue can pick for an event of this category.
export function tagsForCategory(category) {
  const k = categoryKey(category)
  return EVENT_TAGS.filter(t => t.category === k || t.category === null)
}

// Known keys only, in list order — anything retired is dropped quietly.
export function cleanFeatures(list) {
  const set = new Set(list || [])
  return VENUE_FEATURES.filter(f => set.has(f.key)).map(f => f.key)
}

export function cleanTags(list, category) {
  const set = new Set(list || [])
  return tagsForCategory(category).filter(t => set.has(t.key)).map(t => t.key).slice(0, MAX_EVENT_TAGS)
}

// Everything the search box should match for a list of keys.
export function searchText(tagKeys = [], featureKeys = []) {
  const parts = []
  for (const k of tagKeys) { const t = TAG_BY_KEY[k]; if (t) parts.push(t.label, ...t.words) }
  for (const k of featureKeys) { const f = FEATURE_BY_KEY[k]; if (f) parts.push(f.label, ...f.words) }
  return parts.join(' ').toLowerCase()
}
