// WhatsOn? staff: reviewing venues and managing staff. Website only.
//
// Nothing here is trusted for security. Every staff action is checked again
// by the database (require_staff in migration 018): the caller must be on the
// staff list and signed in with a second factor. This module only decides
// what to show.
import { supabase } from '../lib/supabase.js'

// 'owner' | 'reviewer' | null
export async function myStaffRole() {
  const { data, error } = await supabase.rpc('my_staff_role')
  if (error) return null
  return data || null
}

// ── Two-step sign-in (TOTP authenticator app) ───────────────────────────────

// 'verified' — this session has passed the second step (aal2)
// 'needs-code' — an authenticator is set up; ask for its code
// 'needs-setup' — no authenticator yet; set one up
export async function twoStepState() {
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel === 'aal2') return { state: 'verified' }
  const { data } = await supabase.auth.mfa.listFactors()
  const factor = (data?.totp || []).find(f => f.status === 'verified')
  return factor ? { state: 'needs-code', factorId: factor.id } : { state: 'needs-setup' }
}

// Start setting up an authenticator: returns the QR code to scan and the
// secret to type in instead. Any half-finished earlier attempt is cleared
// first, or Supabase refuses a second one with the same name.
export async function startTwoStepSetup() {
  const { data: list } = await supabase.auth.mfa.listFactors()
  for (const f of list?.all || []) {
    if (f.factor_type === 'totp' && f.status !== 'verified') {
      await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {})
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: `WhatsOn staff ${new Date().toISOString().slice(0, 10)}`,
    issuer: 'WhatsOn?',
  })
  if (error) throw error
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

// Check a 6-digit code. On success the session is upgraded to aal2.
export async function verifyTwoStep(factorId, code) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') })
  if (error) {
    throw new Error(/invalid|expired/i.test(error.message)
      ? "That code didn't work. Codes change every 30 seconds — try the current one."
      : error.message)
  }
}

// ── Reviewing ───────────────────────────────────────────────────────────────

export async function fetchReviewQueue({ includeDecided = false } = {}) {
  const { data, error } = await supabase.rpc('staff_review_queue', { include_decided: includeDecided })
  if (error) throw friendly(error)
  return data || []
}

// Through the staff-review function, so the venue is emailed too. That
// function calls the database as you, so the same checks apply.
export async function reviewVenue(venueId, decision, note) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  const res = await fetch('/.netlify/functions/staff-review', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ venueId, decision, note }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw friendly(body)
  return body
}

export async function fetchAudit() {
  const { data, error } = await supabase.rpc('staff_audit', { lim: 100 })
  if (error) throw friendly(error)
  return data || []
}

export async function fetchFeedback() {
  const { data, error } = await supabase.rpc('staff_feedback', { lim: 200 })
  if (error) throw friendly(error)
  return data || []
}

// Reports from users ("Report this event / venue"), open ones first.
export async function fetchReports() {
  const { data, error } = await supabase.rpc('staff_reports', { lim: 200 })
  if (error) throw friendly(error)
  return data || []
}

// Close a report once dealt with (content removed, or nothing wrong).
export async function resolveReport(id, note) {
  const { error } = await supabase.rpc('staff_resolve_report', { rid: id, note: note || null })
  if (error) throw friendly(error)
}

// ── Managing staff (owner) ──────────────────────────────────────────────────

export async function fetchStaff() {
  const { data, error } = await supabase.rpc('staff_list')
  if (error) throw friendly(error)
  return data || []
}

export async function addStaff(email, role) {
  const { error } = await supabase.rpc('staff_add', { member_email: email, member_role: role })
  if (error) throw friendly(error)
}

export async function removeStaff(userId) {
  const { error } = await supabase.rpc('staff_remove', { member: userId })
  if (error) throw friendly(error)
}

function friendly(err) {
  const code = err?.code
  const msg = err?.message || err?.error || 'Something went wrong.'
  if (code === 'P0010') return new Error('Your two-step sign-in has lapsed. Reload the page and enter a new code.')
  if (code === 'P0002' && /account/i.test(msg)) return new Error("There's no WhatsOn? account with that email. Ask them to sign up first.")
  return new Error(msg)
}
