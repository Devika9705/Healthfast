import { Appointment } from '../models/Appointment.js'
import { sendMedicationReminderEmail } from '../services/emailService.js'

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000 // 6 hours

/**
 * DUMMY background job.
 *
 * A production version of this would track which reminder "doses" have
 * already been sent (e.g. store next-due timestamps per medication,
 * derived from `frequency` + `duration`) and only fire once per dose
 * window, then retry failed sends. Building a real frequency parser and
 * a persisted reminder ledger is out of scope for the dummy pass — this
 * version simply demonstrates the wiring end-to-end: it looks at recently
 * completed visits that have prescriptions and "sends" (logs) a reminder
 * for each medication on every sweep.
 *
 * Swap this out for real scheduling logic once email is real too.
 */
async function runMedicationReminderSweep() {
  try {
    const recentCompletedVisits = await Appointment.find({
      status: 'completed',
      'prescriptionDetails.0': { $exists: true },
    })
      .populate({ path: 'patient', select: 'name email role' })
      .sort({ updatedAt: -1 })
      .limit(50)

    for (const appointment of recentCompletedVisits) {
      for (const medication of appointment.prescriptionDetails) {
        await sendMedicationReminderEmail({
          patient: appointment.patient,
          medication,
          appointment,
        })
      }
    }
  } catch (error) {
    console.error('Medication reminder sweep failed:', error.message)
  }
}

export function startMedicationReminderJob(intervalMs = DEFAULT_INTERVAL_MS) {
  // Run once shortly after boot so you can see it working in the logs,
  // then repeat on a fixed interval.
  setTimeout(() => {
    void runMedicationReminderSweep()
  }, 10_000)

  setInterval(() => {
    void runMedicationReminderSweep()
  }, intervalMs)
}