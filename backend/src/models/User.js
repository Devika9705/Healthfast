import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['patient', 'doctor', 'admin'],
      required: true,
      default: 'patient',
    },
    googleCalendar: {
      connected: {
        type: Boolean,
        default: false,
      },
      refreshToken: {
        type: String,
        select: false,
        default: '',
      },
      accessToken: {
        type: String,
        select: false,
        default: '',
      },
      expiryDate: {
        type: Date,
      },
      scope: {
        type: [String],
        default: [],
      },
      connectedAt: {
        type: Date,
      },
      disconnectedAt: {
        type: Date,
      },
    },
  },
  { timestamps: true },
)

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password
    return ret
  },
})

export const User = mongoose.model('User', userSchema)