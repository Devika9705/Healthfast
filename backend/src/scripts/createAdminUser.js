// One-off bootstrap script — run manually, it is NOT an HTTP route.
//
// Usage:
//   ADMIN_NAME="Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="changeme123" node scripts/createAdminUser.js
//
// This exists because /api/auth/signup now hard-locks new accounts to the
// 'patient' role (see routes/authRoutes.js) — doctor accounts are created
// by an admin via /api/admin/doctors, but the very first admin has to be
// created some other way. Run this once against your DB, then log in
// through the normal login screen.

import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import { connectDB } from '../config/db.js'
import { User } from '../models/User.js'

dotenv.config()

async function main() {
  const name = process.env.ADMIN_NAME || 'Admin'
  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD

  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables before running this script.')
    process.exit(1)
  }

  await connectDB()

  const normalizedEmail = String(email).toLowerCase().trim()
  const existing = await User.findOne({ email: normalizedEmail })

  if (existing) {
    console.log(`A user with email ${normalizedEmail} already exists (role: ${existing.role}). Nothing to do.`)
    process.exit(0)
  }

  const hashedPassword = await bcrypt.hash(String(password), 10)

  await User.create({
    name,
    email: normalizedEmail,
    password: hashedPassword,
    role: 'admin',
  })

  console.log(`Admin account created for ${normalizedEmail}.`)
  process.exit(0)
}

main().catch((error) => {
  console.error('Failed to create admin user:', error.message)
  process.exit(1)
})