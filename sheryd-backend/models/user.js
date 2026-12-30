import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["rider", "captain"], required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    // Aadhaar is never stored in plain text: only a hash (for duplicate check) and the last 4 digits
    aadhaarHash: { type: String, required: true },
    aadhaarLast4: { type: String, required: true },
    passwordHash: { type: String, required: true },
    photo: { type: String, required: true }, // signup live photo (file name)
    lastLoginPhoto: { type: String },
    ride: { type: String, enum: ["own", "pink"] }, // captains only
    vehicleNo: { type: String },
    isOnline: { type: Boolean, default: false },
    warnings: { type: Number, default: 0 },
reportCount: { type: Number, default: 0 },
penaltyDue: { type: Number, default: 0 },
isFrozen: { type: Boolean, default: false },
penaltyOrderId: { type: String },
vehiclePhoto: { type: String }, 
faceVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// the same person can be both a rider and a captain, but only once per role
userSchema.index({ phone: 1, role: 1 }, { unique: true });
userSchema.index({ email: 1, role: 1 }, { unique: true });
userSchema.index({ aadhaarHash: 1, role: 1 }, { unique: true });

export default mongoose.model("User", userSchema);