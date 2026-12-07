// Unfinished forms kept on this device, so going back, switching apps or the
// app being closed does not lose them. A draft lives only in this browser /
// app install — nothing is sent anywhere until the form is submitted.
//
// Keys include the signed-in user, so a shared device never shows one
// person's draft to another. Drafts older than MAX_AGE are dropped.

const PREFIX = 'whatson.draft.'
const MAX_AGE = 30 * 24 * 60 * 60 * 1000

export function loadDraft(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const { savedAt, data } = JSON.parse(raw)
    if (!savedAt || Date.now() - savedAt > MAX_AGE) {
      localStorage.removeItem(PREFIX + key)
      return null
    }
    return data
  } catch {
    return null
  }
}

export function saveDraft(key, data) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }))
  } catch {
    // Storage full or blocked (private browsing): the form still works, it
    // just is not kept.
  }
}

export function clearDraft(key) {
  try { localStorage.removeItem(PREFIX + key) } catch { /* see saveDraft */ }
}

// True when a form differs from its blank state in any field a person typed.
export function hasContent(form, blank) {
  return Object.keys(form).some(k => (form[k] ?? '') !== (blank[k] ?? ''))
}
