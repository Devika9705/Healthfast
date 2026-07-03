// Diagnostic script — run with: node checkOrphanedDoctors.js
// Requires the same MONGODB_URI / MONGO_URI env var your backend uses.
// This ONLY reads and reports. It does not delete anything.

import 'dotenv/config'
import mongoose from 'mongoose'
import { Doctor } from './models/Doctor.js'
import { User } from './models/User.js'

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI

if (!MONGO_URI) {
  console.error('No MONGODB_URI / MONGO_URI found in your .env file.')
  process.exit(1)
}

async function run() {
  await mongoose.connect(MONGO_URI)
  console.log('Connected to MongoDB.\n')

  const doctors = await Doctor.find()
  console.log(`Total Doctor documents: ${doctors.length}\n`)

  const orphaned = []
  const healthy = []

  for (const doctor of doctors) {
    const user = await User.findById(doctor.user)

    if (!user) {
      orphaned.push(doctor)
    } else {
      healthy.push({ doctor, user })
    }
  }

  console.log(`Healthy doctors (linked user exists): ${healthy.length}`)
  healthy.forEach(({ doctor, user }) => {
    console.log(`  - ${user.name} (${user.email}) — ${doctor.specialisation}`)
  })

  console.log(`\nOrphaned doctors (linked user MISSING): ${orphaned.length}`)
  orphaned.forEach((doctor) => {
    console.log(`  - Doctor _id: ${doctor._id}, specialisation: ${doctor.specialisation}, missing user _id: ${doctor.user}`)
  })

  if (orphaned.length > 0) {
    console.log('\nThese orphaned records are almost certainly your "dummy" doctors.')
    console.log('Re-run this script with --delete to remove them:')
    console.log('  node checkOrphanedDoctors.js --delete')
  }

  if (process.argv.includes('--delete') && orphaned.length > 0) {
    const ids = orphaned.map((doctor) => doctor._id)
    const result = await Doctor.deleteMany({ _id: { $in: ids } })
    console.log(`\nDeleted ${result.deletedCount} orphaned Doctor document(s).`)
  }

  await mongoose.disconnect()
}

run().catch((error) => {
  console.error('Script failed:', error)
  process.exit(1)
})