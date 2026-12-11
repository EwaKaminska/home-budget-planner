// The Supabase client (step 9). Keys come from app/.env (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY; never in git).
// Email links use the implicit flow: the link works in any browser or device, not only where the person registered.
import { createClient } from '@supabase/supabase-js'

/**
 * What an email link brought in the address, read before the client takes it out:
 * type 'signup' (confirm), 'recovery' (reset password), 'email_change' (both links opened); or an error ('otp_expired'…).
 */
const hash = new URLSearchParams(location.hash.slice(1))
const query = new URLSearchParams(location.search)
export const emailLink = {
  type: hash.get('access_token') ? hash.get('type') ?? '' : '',
  error: hash.get('error_code') || hash.get('error') || query.get('error_code') || query.get('error') || '',
  /** The first of the two email-change links (old and new address): Supabase accepts it and sends only a message. */
  halfConfirmed: /confirmation link accepted/i.test(hash.get('message') ?? ''),
}
// An error or message link is not taken out by the client: clean the address so a reload doesn't show it again.
if (emailLink.error || emailLink.halfConfirmed) history.replaceState(null, '', location.pathname)

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
