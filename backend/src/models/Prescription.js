import mongoose from 'mongoose'

const medicationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dosage: {
      type: String,
      required: true,
      trim: true,
    },
    frequency: {
      type: String,
      required: true,
      trim: true,
    },
    duration: {
      type: String,
      default: '',
    },
    instructions: {
      type: String,
      default: '',
    },
  },
  { _id: false },
)

const prescriptionSchema = new mongoose.Schema(
  {
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
    },
    medications: {
      type: [medicationSchema],
      default: [],
    },
  },
  { timestamps: true },
)

export const Prescription = mongoose.model('Prescription', prescriptionSchema)