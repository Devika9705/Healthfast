import { Router } from 'express'
import { requireRole, verifyToken } from '../middleware/authMiddleware.js'

const protectedRouter = Router()

protectedRouter.get('/patient-only', verifyToken, requireRole('patient'), (_req, res) => {
  res.json({ message: 'Patient-only route' })
})

protectedRouter.get('/doctor-only', verifyToken, requireRole('doctor'), (_req, res) => {
  res.json({ message: 'Doctor-only route' })
})

protectedRouter.get('/admin-only', verifyToken, requireRole('admin'), (_req, res) => {
  res.json({ message: 'Admin-only route' })
})

export { protectedRouter }
