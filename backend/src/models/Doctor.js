import mongoose from 'mongoose'

const workingHourSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      required: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
  },
  { _id: false },
)


const doctorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    specialisation: {
      type: String,
      required: true,
      trim: true,
    },
    workingHours: {
      type: [workingHourSchema],
      default: [],
    },
    slotDuration: {
      type: Number,
      required: true,
      min: 5,
    },
  },
  { timestamps: true },
)

export const Doctor = mongoose.model('Doctor', doctorSchema)