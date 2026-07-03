import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import { connectDB } from './config/db.js'
import { startMedicationReminderJob } from './jobs/medicationReminderJob.js'
import { adminRouter } from './routes/adminRoutes.js'
import { authRouter } from './routes/authRoutes.js'
import { doctorRouter } from './routes/doctorRoutes.js'
import { googleCalendarRouter } from './routes/googleCalendarRoutes.js'
import { patientRouter } from './routes/patientRoutes.js'
import { protectedRouter } from './routes/protectedRoutes.js'

dotenv.config()

const app = express()
const port = process.env.PORT || 5000
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  }),
)
app.use(express.json())

app.use('/api/auth', authRouter)
app.use('/api', protectedRouter)
app.use('/api/admin', adminRouter)
app.use('/api/doctor', doctorRouter)
app.use('/api/google/calendar', googleCalendarRouter)
app.use('/api/patient', patientRouter)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.get('/', (_req, res) => {
  res.json({ message: 'Healthcare API is running' })
})

async function startServer() {
  try {
    await connectDB()

    app.listen(port, () => {
      console.log(`Server running on port ${port}`)
    })

    // Dummy background job — see jobs/medicationReminderJob.js for details
    // on what it does and doesn't do.
    startMedicationReminderJob()
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()