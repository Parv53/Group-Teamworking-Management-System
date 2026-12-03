import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  console.warn('Supabase keys missing. Fill in frontend/.env')
}

// Browser client (anon key only). Used for login and live chat (Realtime).
export const supabase = url && key ? createClient(url, key) : null
