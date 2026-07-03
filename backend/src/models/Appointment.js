import mongoose from 'mongoose'

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled', 'no-show'],
      required: true,
      default: 'scheduled',
    },
    preVisitSummary: {
      type: String,
      default: '',
    },
    postVisitSummary: {
      type: String,
      default: '',
    },
    postVisitSummaryDetails: {
      patientFriendlySummary: {
        type: String,
        default: '',
      },
      medicationSchedule: {
        type: [
          {
            name: { type: String, required: true, trim: true },
            dosage: { type: String, required: true, trim: true },
            frequency: { type: String, required: true, trim: true },
            duration: { type: String, default: '' },
            instructions: { type: String, default: '' },
          },
        ],
        default: [],
      },
      followUpSteps: {
        type: [String],
        default: [],
      },
      analyzedAt: {
        type: Date,
      },
    },
    doctorNotes: {
      type: String,
      default: '',
    },
    prescriptionDetails: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          dosage: { type: String, required: true, trim: true },
          frequency: { type: String, required: true, trim: true },
          duration: { type: String, default: '' },
          instructions: { type: String, default: '' },
        },
      ],
      default: [],
    },
    postVisitManualReviewRequired: {
      type: Boolean,
      default: false,
    },
    postVisitAnalysisError: {
      type: String,
      default: '',
    },
    symptoms: {
      type: String,
      default: '',
    },
    symptomSummary: {
      urgencyLevel: {
        type: String,
        enum: ['Low', 'Medium', 'High'],
      },
      chiefComplaint: {
        type: String,
        default: '',
      },
      suggestedQuestions: {
        type: [String],
        default: [],
      },
      analyzedAt: {
        type: Date,
      },
    },
    manualReviewRequired: {
      type: Boolean,
      default: false,
    },
    symptomAnalysisError: {
      type: String,
      default: '',
    },
    calendarSync: {
      overallStatus: {
        type: String,
        enum: ['pending', 'synced', 'partial', 'failed', 'skipped'],
        default: 'pending',
      },
      lastSyncedAt: {
        type: Date,
      },
      patient: {
        connected: {
          type: Boolean,
          default: false,
        },
        eventId: {
          type: String,
          default: '',
        },
        calendarId: {
          type: String,
          default: 'primary',
        },
        status: {
          type: String,
          enum: ['synced', 'skipped', 'failed'],
          default: 'skipped',
        },
        syncedAt: {
          type: Date,
        },
        lastError: {
          type: String,
          default: '',
        },
      },
      doctor: {
        connected: {
          type: Boolean,
          default: false,
        },
        eventId: {
          type: String,
          default: '',
        },
        calendarId: {
          type: String,
          default: 'primary',
        },
        status: {
          type: String,
          enum: ['synced', 'skipped', 'failed'],
          default: 'skipped',
        },
        syncedAt: {
          type: Date,
        },
        lastError: {
          type: String,
          default: '',
        },
      },
    },
  },
  { timestamps: true },
)

// IMPORTANT FIX: the original unique index was { doctor, date, timeSlot }
// with no filter, which meant a *cancelled* appointment permanently
// blocked anyone from ever booking that same doctor/date/timeSlot again
// (Mongo still enforces uniqueness against cancelled documents). The
// partialFilterExpression scopes the uniqueness constraint to only
// currently-scheduled appointments, so double-booking is still impossible
// but a freed-up slot (via cancellation) can be rebooked.
appointmentSchema.index(
  { doctor: 1, date: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { status: 'scheduled' } },
)

export const Appointment = mongoose.model('Appointment', appointmentSchema)