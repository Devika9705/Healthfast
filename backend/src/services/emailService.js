// DUMMY EMAIL SERVICE.
// No real email provider (SendGrid/Mailgun/Nodemailer/etc.) is wired up.
// Every "send" just logs to the console and resolves, so the rest of the
// app can call these functions exactly like it would call a real provider.
// Swap logDummyEmail()'s body for a real provider call later without
// touching any route code — every exported function signature stays put.

function logDummyEmail({ to, subject, body }) {
  console.log('\n--- EMAIL ---')
  console.log(`To: ${to || 'unknown recipient'}`)
  console.log(`Subject: ${subject}`)
  console.log(body)
  console.log('--- END EMAIL ---\n')

  return Promise.resolve({ sent: true, dummy: true, to, subject })
}

function formatAppointmentLine(appointment) {
  const dateLabel = new Date(appointment.date).toISOString().slice(0, 10)
  return `${dateLabel} at ${appointment.timeSlot}`
}

export async function sendBookingConfirmationEmail({ patient, doctor, appointment }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  const doctorName = doctor?.user?.name || doctor?.specialisation || 'your doctor'

  return logDummyEmail({
    to: patient.email,
    subject: 'Appointment confirmed',
    body: `Hi ${patient.name || 'there'}, your appointment with Dr. ${doctorName} on ${formatAppointmentLine(
      appointment,
    )} is confirmed.`,
  })
}

export async function sendRescheduleEmail({ patient, doctor, appointment }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  const doctorName = doctor?.user?.name || doctor?.specialisation || 'your doctor'

  return logDummyEmail({
    to: patient.email,
    subject: 'Appointment rescheduled',
    body: `Hi ${patient.name || 'there'}, your appointment with Dr. ${doctorName} has been moved to ${formatAppointmentLine(
      appointment,
    )}.`,
  })
}

export async function sendCancellationEmail({ patient, doctor, appointment }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  const doctorName = doctor?.user?.name || doctor?.specialisation || 'your doctor'

  return logDummyEmail({
    to: patient.email,
    subject: 'Appointment cancelled',
    body: `Hi ${patient.name || 'there'}, your appointment with Dr. ${doctorName} on ${formatAppointmentLine(
      appointment,
    )} has been cancelled.`,
  })
}

export async function sendLeaveConflictEmail({ patient, doctorName, appointment, leave }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  return logDummyEmail({
    to: patient.email,
    subject: 'Your doctor is unavailable on your appointment date',
    body: `Hi ${patient.name || 'there'}, Dr. ${doctorName || 'your doctor'} is on leave (${
      leave.reason || 'no reason given'
    }), which affects your appointment on ${formatAppointmentLine(
      appointment,
    )}. Please log in to reschedule.`,
  })
}

export async function sendPostVisitSummaryEmail({ patient, appointment }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  return logDummyEmail({
    to: patient.email,
    subject: 'Your visit summary is ready',
    body: `Hi ${patient.name || 'there'}, your visit summary and medication schedule for your appointment on ${formatAppointmentLine(
      appointment,
    )} are ready in the patient portal.`,
  })
}

export async function sendMedicationReminderEmail({ patient, medication, appointment }) {
  if (!patient?.email) {
    return { sent: false, reason: 'Missing patient email' }
  }

  return logDummyEmail({
    to: patient.email,
    subject: 'Medication reminder',
    body: `Hi ${patient.name || 'there'}, this is a reminder to take ${medication.name} (${
      medication.dosage || 'as prescribed'
    }) ${medication.frequency || ''}.`.trim(),
  })
}