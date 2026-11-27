import { Capacitor } from '@capacitor/core'
import { isNative } from './platform.js'
import { makeNonce } from './nonce.js'

// Google sign-in inside the apps, with Google's own native sheet instead of
// the redirect through Supabase's callback — so Google's screen names the app,
// not "lqafmjidqbshssqrxmkr.supabase.co".
//
// Android uses Credential Manager (the account picker that slides up from the
// bottom) and identifies the app by package name + signing SHA-1, registered as
// Android OAuth clients in Google Cloud; the token's audience is the *web*
// client id. iOS uses the GoogleSignIn SDK with its own iOS client id, which
// must also be in the Supabase Google provider's Client IDs, and its reversed
// form as a URL scheme in Info.plist (added by the iOS release workflow).
//
// Off — so the redirect is used — until the client id for that platform is
// built in. docs/google-sign-in-domain.md, "Native apps".

const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID

export function hasNativeGoogle() {
  if (!isNative()) return false
  return Capacitor.getPlatform() === 'ios' ? Boolean(IOS_CLIENT_ID) : Boolean(WEB_CLIENT_ID)
}

let initialised = null

async function plugin() {
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  initialised ??= SocialLogin.initialize({
    google: {
      webClientId: WEB_CLIENT_ID,
      iOSClientId: IOS_CLIENT_ID,
      iOSServerClientId: WEB_CLIENT_ID,
      mode: 'online',
      // Stock BridgeActivity cannot route the extra authorisation step that
      // would fetch an access token; we only need the ID token.
      skipAuthOnlyAuthorizationAfterSignIn: true,
    },
  }).catch(err => { initialised = null; throw err })
  await initialised
  return SocialLogin
}

// Resolves to { idToken, rawNonce }, or null if the person closed the sheet.
export async function nativeGoogleIdToken() {
  const SocialLogin = await plugin()
  // Google is given the hash and embeds it in the token; Supabase is given the
  // original. See makeNonce().
  const nonce = await makeNonce()
  try {
    const res = await SocialLogin.login({ provider: 'google', options: { nonce: nonce.hashed } })
    const idToken = res?.result?.idToken
    if (!idToken) throw new Error('Google did not return an ID token')
    return { idToken, rawNonce: nonce.raw }
  } catch (err) {
    if (isGoogleCancellation(err)) return null
    throw err
  }
}

// Closing the sheet rejects rather than resolving. Android reports it as a
// cancellation (12501 on older stacks), iOS's GoogleSignIn as code -5.
export function isGoogleCancellation(err) {
  const code = String(err?.code ?? '')
  if (code === '-5' || code === '12501') return true
  return String(err?.message ?? err ?? '').toLowerCase().includes('cancel')
}
