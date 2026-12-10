// backend/scripts/seed-demo-users.js
//
// Creates 12 ready-to-use demo accounts in Supabase Auth in one run.
// Accounts are created already email-confirmed, so there is no OTP step.
// The handle_new_user() trigger in schema.sql creates each profile row.
//
// Run from the backend folder:
//   node scripts/seed-demo-users.js            -> create the accounts
//   node scripts/seed-demo-users.js --delete   -> remove them again
//
// Optional: set DEMO_PASSWORD in backend/.env (default below, min 8 chars).

import 'dotenv/config'
import { supabase } from '../src/config/supabase.js'

const PASSWORD = process.env.DEMO_PASSWORD || 'Demo@12345'
const DOMAIN = 'syncdup.test'

const USERS = [
  { name: 'Jay Tan', email: `jay@${DOMAIN}`, matric: 'DEMO0001' },
  { name: 'Adam Lim', email: `adam@${DOMAIN}`, matric: 'DEMO0002' },
  { name: 'Mia Wong', email: `mia@${DOMAIN}`, matric: 'DEMO0003' },
  { name: 'Ken Lee', email: `ken@${DOMAIN}`, matric: 'DEMO0004' },
  { name: 'Sara Ahmad', email: `sara@${DOMAIN}`, matric: 'DEMO0005' },
  { name: 'Daniel Ng', email: `daniel@${DOMAIN}`, matric: 'DEMO0006' },
  { name: 'Aisha Rahman', email: `aisha@${DOMAIN}`, matric: 'DEMO0007' },
  { name: 'Ryan Chong', email: `ryan@${DOMAIN}`, matric: 'DEMO0008' },
  { name: 'Nur Aina', email: `aina@${DOMAIN}`, matric: 'DEMO0009' },
  { name: 'Hafiz Ismail', email: `hafiz@${DOMAIN}`, matric: 'DEMO0010' },
  { name: 'Chloe Teo', email: `chloe@${DOMAIN}`, matric: 'DEMO0011' },
  { name: 'Farid Hakim', email: `farid@${DOMAIN}`, matric: 'DEMO0012' },
]

if (!supabase) {
  console.error('Supabase is not configured. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env')
  process.exit(1)
}

async function createAll() {
  let created = 0
  let skipped = 0
  let failed = 0

  for (const u of USERS) {
    const { error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: PASSWORD,
      email_confirm: true, // skips the OTP / confirmation email
      user_metadata: {
        full_name: u.name,
        matric_number: u.matric,
        major: 'Computer Science',
      },
    })

    if (!error) {
      created += 1
      console.log(`created  ${u.email}`)
    } else if (/already|registered|exists/i.test(error.message)) {
      skipped += 1
      console.log(`skipped  ${u.email} (already exists)`)
    } else {
      failed += 1
      console.error(`FAILED   ${u.email}: ${error.message}`)
    }
  }

  console.log(`\nDone. created: ${created}, skipped: ${skipped}, failed: ${failed}`)
  console.log(`Sign in with any email above and password: ${PASSWORD}`)
}

async function deleteAll() {
  const emails = USERS.map((u) => u.email)
  const { data: rows, error } = await supabase.from('profiles').select('id, email').in('email', emails)
  if (error) {
    console.error('Could not look up profiles:', error.message)
    process.exit(1)
  }

  for (const row of rows || []) {
    const { error: delErr } = await supabase.auth.admin.deleteUser(row.id)
    console.log(delErr ? `FAILED   ${row.email}: ${delErr.message}` : `deleted  ${row.email}`)
  }
  console.log('\nDone. Profiles are removed automatically (ON DELETE CASCADE).')
}

if (process.argv.includes('--delete')) await deleteAll()
else await createAll()
