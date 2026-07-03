// DUMMY STAND-IN FOR AN LLM CALL.
// No external AI API is called here. It deterministically builds a
// patient-friendly summary and follow-up steps from the doctor's raw notes
// and prescription details, keeping the exact same response shape a real
// LLM integration would return:
//   { patientFriendlySummary, medicationSchedule[], followUpSteps[], analyzedAt }
//
// Swap the body of buildSummary() for a real LLM call later without
// touching any route or frontend code — the function signature stays put.

function normalizeMedicationEntry(entry) {
  return {
    name: String(entry.name || '').trim(),
    dosage: String(entry.dosage || '').trim(),
    frequency: String(entry.frequency || '').trim(),
    duration: String(entry.duration || '').trim(),
    instructions: String(entry.instructions || '').trim(),
  }
}

function describeMedication(medication) {
  const parts = [`Take ${medication.name || 'the prescribed medication'}`]

  if (medication.dosage) {
    parts.push(`(${medication.dosage})`)
  }

  parts.push(medication.frequency ? medication.frequency : 'as directed')

  if (medication.duration) {
    parts.push(`for ${medication.duration}`)
  }

  let sentence = `${parts.join(' ')}.`

  if (medication.instructions) {
    sentence += ` ${medication.instructions}`
  }

  return sentence
}

export async function generatePostVisitSummary({ doctorNotes, prescriptionDetails }) {
  const cleanDoctorNotes = String(doctorNotes || '').trim()

  if (!cleanDoctorNotes) {
    throw new Error('Doctor notes are required')
  }

  const normalizedPrescriptions = Array.isArray(prescriptionDetails)
    ? prescriptionDetails
        .map(normalizeMedicationEntry)
        .filter((entry) => entry.name || entry.dosage || entry.frequency)
    : []

  const patientFriendlySummary = `Here's a summary of your visit: ${cleanDoctorNotes}`

  const followUpSteps = normalizedPrescriptions.map(describeMedication)
  followUpSteps.push('Contact your doctor if symptoms worsen or do not improve.')
  followUpSteps.push('Schedule a follow-up visit if your doctor advised one.')

  return {
    patientFriendlySummary,
    medicationSchedule: normalizedPrescriptions,
    followUpSteps,
    analyzedAt: new Date().toISOString(),
  }
}