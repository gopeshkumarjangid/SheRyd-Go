import mongoose from "mongoose";

const rideSchema = new mongoose.Schema(
  {
    rider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    captain: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    pickup: { type: String, required: true, trim: true },
    drop: { type: String, required: true, trim: true },
    type: { type: String, enum: ["scooty", "auto"], default: "scooty" },
    fare: { type: Number, required: true },
    distanceKm: { type: Number },
    status: { type: String, enum: ["requested", "accepted", "started", "completed", "cancelled"], default: "requested" },
    pin: { type: String, select: false }, // 4-digit start PIN, only returned when asked with +pin
    pinAttempts: { type: Number, default: 0 },
    startedAt: { type: Date },
    cancelReason: { type: String },

    // rider reports the captain -> captain gets 1 minute to take a live photo (verify)
    report: {
      reason: { type: String },
      reportedAt: { type: Date },
      deadlineAt: { type: Date },
      status: { type: String, enum: ["pending", "verified", "expired"] },
      verifiedAt: { type: Date },
    },
  },
  { timestamps: true }
);

rideSchema.index({ status: 1, createdAt: -1 });
rideSchema.index({ rider: 1, createdAt: -1 });
rideSchema.index({ captain: 1, createdAt: -1 });
rideSchema.index({ status: 1, "report.status": 1, "report.deadlineAt": 1 });

export default mongoose.model("Ride", rideSchema);
