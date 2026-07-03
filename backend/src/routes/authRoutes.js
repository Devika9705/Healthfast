import bcrypt from 'bcryptjs'
import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { getJwtSecret } from '../config/jwt.js'
import { verifyToken } from '../middleware/authMiddleware.js'
import { User } from '../models/User.js'

const authRouter = Router()

function createToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: '7d' },
  )
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    googleCalendarConnected: Boolean(user.googleCalendar?.connected),
  }
}

authRouter.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' })
    }

    const normalizedEmail = email.toLowerCase().trim()
    const existingUser = await User.findOne({ email: normalizedEmail })

    if (existingUser) {
      return res.status(409).json({ message: 'Email is already in use' })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    // FIX: the previous version trusted `role` from the request body,
    // which let anyone self-register as 'doctor' or 'admin' by tweaking
    // the payload. Per the spec, doctor accounts are only ever created by
    // an admin (see adminRoutes.js POST /doctors) and there is no public
    // path to become an admin — so public signup is hard-locked to
    // 'patient' regardless of what the client sends. Use
    // scripts/createAdminUser.js to bootstrap the first admin account.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'patient',
    })

    const token = createToken(user)

    return res.status(201).json({
      message: 'Account created',
      token,
      user: serializeUser(user),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to sign up', error: error.message })
  }
})

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' })
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password')

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' })
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)

    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' })
    }

    const token = createToken(user)

    return res.json({
      message: 'Login successful',
      token,
      user: serializeUser(user),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to log in', error: error.message })
  }
})

authRouter.get('/me', verifyToken, async (req, res) => {
  res.json({
    user: serializeUser(req.user),
  })
})

export { authRouter }