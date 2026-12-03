import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !key) {
  console.warn('Supabase keys missing. Fill in backend/.env')
}

// Server-side client (service role key: never expose this to the frontend)
export const supabase = url && key ? createClient(url, key) : null
