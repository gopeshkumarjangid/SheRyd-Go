import crypto from "crypto";
import { Router } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import { requireAuth, requireRole } from "../middleware/auth.js";
import Ride from "../models/Ride.js";
import User from "../models/user.js";

const router = Router();

const ACTIVE = ["requested", "accepted", "started"];
const RUNNING = ["accepted", "started"]; // captain has taken the ride
const MAX_PIN_TRIES = 5;

// ----- report / live photo check -----
const REPORT_REASONS = [
  "Captain is not a woman",
  "Captain does not look like the profile",
  "Vehicle does not match",
  "I feel unsafe",
  "Other",
];
const VERIFY_SECONDS = 60; // captain must take a live photo within 1 minute
const PENALTY_FEE = 99; // captain pays this before accepting rides again
const MAX_WARNINGS = 3; // 3 warnings -> account frozen

// Up to 3 km the fare is fixed. After that every started km gets a random rate in [min, max].
const FREE_KM = 3;
const PRICING = {
  scooty: { fixed: 30, min: 5, max: 10 },
  auto: { fixed: 50, min: 10, max: 15 },
};
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

function priceFor(type, km) {
  const p = PRICING[type];
  const extraKm = Math.max(0, Math.ceil(km - FREE_KM));
  let fare = p.fixed;
  for (let i = 0; i < extraKm; i++) fare += randInt(p.min, p.max);
  return fare;
}

const badId = (res) => res.status(400).json({ message: "Invalid ride." });

/* ===================== REPORT HELPERS ===================== */

// captain missed the 1-minute check: warning +1, Rs 99 due, offline. 3 warnings = frozen.
async function penalize(captainId) {
  const c = await User.findByIdAndUpdate(
    captainId,
    { $inc: { warnings: 1 }, $set: { penaltyDue: PENALTY_FEE, isOnline: false } },
    { new: true }
  );
  if (c && c.warnings >= MAX_WARNINGS) {
    await User.updateOne({ _id: captainId }, { $set: { isFrozen: true, isOnline: false } });
  }
}

// cancels rides whose captain did not verify in time and penalizes that captain (once per ride)
async function expireReports(filter = {}) {
  const late = await Ride.find({
    ...filter,
    status: "accepted",
    "report.status": "pending",
    "report.deadlineAt": { $lt: new Date() },
  }).select("_id captain");

  for (const r of late) {
    const claimed = await Ride.findOneAndUpdate(
      { _id: r._id, status: "accepted", "report.status": "pending" },
      {
        $set: { status: "cancelled", cancelReason: "Captain did not verify in time", "report.status": "expired" },
        $unset: { pin: 1 },
      }
    );
    if (claimed) await penalize(r.captain);
  }
}

// also run on the server so the penalty applies even if nobody has the app open
setInterval(() => expireReports().catch(() => { }), 10_000).unref?.();

// what each side may see of the report
function withReport(ride, forRider) {
  if (!ride?.report?.status) return ride;
  const { reason, deadlineAt, status } = ride.report;
  const secondsLeft = status === "pending" ? Math.max(0, Math.ceil((new Date(deadlineAt) - Date.now()) / 1000)) : 0;
  ride.report = { status, secondsLeft, ...(forRider ? { reason } : {}) };
  return ride;
}

/* ===================== RAZORPAY (test mode) ===================== */

// created on first use so the server still starts if the keys are missing
let rzp = null;
function razorpay() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return null;
  if (!rzp) rzp = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  return rzp;
}

/* ===================== RIDER ===================== */

router.get("/rider/dashboard", requireAuth, requireRole("rider"), async (req, res) => {
  const id = req.user.id;
  await expireReports({ rider: id });

  const [activeRide, rides, total, completed] = await Promise.all([
    // +pin: the PIN is shown to the rider only
    Ride.findOne({ rider: id, status: { $in: ACTIVE } })
      .select("+pin")
      .populate("captain", "name phone vehicleNo ride")
      .lean(),
    Ride.find({ rider: id, status: { $nin: ACTIVE } }).sort({ createdAt: -1 }).limit(20),
    Ride.countDocuments({ rider: id }),
    Ride.countDocuments({ rider: id, status: "completed" }),
  ]);
  res.json({ stats: { total, completed }, activeRide: withReport(activeRide, true), rides });
});

// Step 1: rider taps "See prices". Random rates are picked once and signed, so the booked fare = the shown fare.
router.post("/rider/quote", requireAuth, requireRole("rider"), (req, res) => {
  const km = Number(req.body.distanceKm);
  if (!Number.isFinite(km) || km <= 0 || km > 100) {
    return res.status(400).json({ message: "Choose pickup and dropoff from the suggestions." });
  }
  const distanceKm = Math.round(km * 10) / 10;
  const fares = { scooty: priceFor("scooty", distanceKm), auto: priceFor("auto", distanceKm) };
  const token = jwt.sign({ uid: req.user.id, km: distanceKm, fares }, process.env.JWT_SECRET, { expiresIn: "10m" });
  res.json({ distanceKm, fares, token });
});

// Step 2: rider books with the signed quote
router.post("/rider/rides", requireAuth, requireRole("rider"), async (req, res) => {
  const pickup = String(req.body.pickup || "").trim();
  const drop = String(req.body.drop || "").trim();
  const type = req.body.type;

  if (pickup.length < 3) return res.status(400).json({ message: "Enter a pickup location." });
  if (drop.length < 3) return res.status(400).json({ message: "Enter a drop location." });
  if (!PRICING[type]) return res.status(400).json({ message: "Choose scooty or auto." });

  let quote;
  try {
    quote = jwt.verify(String(req.body.quoteToken || ""), process.env.JWT_SECRET);
  } catch {
    return res.status(400).json({ message: "Price expired. Tap See prices again." });
  }
  const fare = quote.fares?.[type];
  if (quote.uid !== req.user.id || typeof fare !== "number") {
    return res.status(400).json({ message: "Price expired. Tap See prices again." });
  }

  const busy = await Ride.exists({ rider: req.user.id, status: { $in: ACTIVE } });
  if (busy) return res.status(409).json({ message: "You already have a ride in progress." });

  const ride = await Ride.create({ rider: req.user.id, pickup, drop, type, fare, distanceKm: quote.km });
  res.status(201).json({ ride });
});

// rider can cancel only before the trip starts
router.post("/rider/rides/:id/cancel", requireAuth, requireRole("rider"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
  const ride = await Ride.findOneAndUpdate(
    { _id: req.params.id, rider: req.user.id, status: { $in: ["requested", "accepted"] } },
    { status: "cancelled", $unset: { pin: 1 } },
    { new: true }
  );
  if (!ride) return res.status(404).json({ message: "This ride cannot be cancelled." });
  res.json({ ride });
});

// rider reports the captain after accept: captain now has 1 minute to take a live photo
router.post("/rider/rides/:id/report", requireAuth, requireRole("rider"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
  const reason = String(req.body.reason || "");
  if (!REPORT_REASONS.includes(reason)) return res.status(400).json({ message: "Choose a reason." });

  const now = new Date();
  const ride = await Ride.findOneAndUpdate(
    { _id: req.params.id, rider: req.user.id, status: "accepted", "report.status": { $exists: false } },
    {
      $set: {
        "report.reason": reason,
        "report.reportedAt": now,
        "report.deadlineAt": new Date(now.getTime() + VERIFY_SECONDS * 1000),
        "report.status": "pending",
      },
    },
    { new: true }
  );
  if (!ride) return res.status(409).json({ message: "You can report only once, after a captain accepts." });

  await User.updateOne({ _id: ride.captain }, { $inc: { reportCount: 1 } }); // total reports, for your records
  res.json({ ok: true });
});

/* ===================== CAPTAIN ===================== */

router.get("/captain/dashboard", requireAuth, requireRole("captain"), async (req, res) => {
  const id = req.user.id;
  await expireReports({ captain: id });

  const me = await User.findById(id);
  if (!me) return res.status(401).json({ message: "Please log in again." });

  const blocked = Boolean(me.isFrozen) || (me.penaltyDue || 0) > 0; // cannot accept rides

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [activeRide, requests, rides, done] = await Promise.all([
    // no +pin here: the captain never receives the PIN. The report reason is hidden in withReport().
    Ride.findOne({ captain: id, status: { $in: RUNNING } }).populate("rider", "name phone").lean(),
    me.isOnline && !blocked
      ? Ride.find({ status: "requested" }).sort({ createdAt: 1 }).limit(20).populate("rider", "name")
      : [],
    Ride.find({ captain: id, status: "completed" }).sort({ updatedAt: -1 }).limit(20).populate("rider", "name"),
    Ride.find({ captain: id, status: "completed" }).select("fare updatedAt"),
  ]);

  const total = done.reduce((s, r) => s + r.fare, 0);
  const today = done.filter((r) => r.updatedAt >= startOfDay).reduce((s, r) => s + r.fare, 0);

  res.json({
    isOnline: Boolean(me.isOnline) && !me.isFrozen,
    vehicle: { ride: me.ride, vehicleNo: me.vehicleNo },
    account: { frozen: Boolean(me.isFrozen), penaltyDue: me.penaltyDue || 0, warnings: me.warnings || 0 },
    stats: { today, total, completed: done.length },
    activeRide: withReport(activeRide, false),
    requests: activeRide ? [] : requests, // no new requests while a ride is on
    rides,
  });
});

router.post("/captain/status", requireAuth, requireRole("captain"), async (req, res) => {
  const online = Boolean(req.body.online);
  if (online) {
    const me = await User.findById(req.user.id);
    if (me?.isFrozen) return res.status(403).json({ message: "Your account is frozen." });
  } else {
    const busy = await Ride.exists({ captain: req.user.id, status: { $in: RUNNING } });
    if (busy) return res.status(409).json({ message: "Complete your current ride before going offline." });
  }
  await User.findByIdAndUpdate(req.user.id, { isOnline: online });
  res.json({ isOnline: online });
});

router.post("/captain/rides/:id/accept", requireAuth, requireRole("captain"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);

  await expireReports({ captain: req.user.id }); // a missed photo check must count before this check

  const me = await User.findById(req.user.id);
  if (me?.isFrozen) return res.status(403).json({ message: "Your account is frozen. Contact support." });
  if ((me?.penaltyDue || 0) > 0) {
    return res.status(403).json({ message: `Pay the ₹${me.penaltyDue} penalty to accept rides again.` });
  }
  if (!me?.isOnline) return res.status(409).json({ message: "Go online to accept rides." });

  const busy = await Ride.exists({ captain: req.user.id, status: { $in: RUNNING } });
  if (busy) return res.status(409).json({ message: "You already have a ride in progress." });

  // only one captain can win this ride; the 4-digit PIN is made here
  const ride = await Ride.findOneAndUpdate(
    { _id: req.params.id, status: "requested" },
    { status: "accepted", captain: req.user.id, pin: String(crypto.randomInt(1000, 10000)), pinAttempts: 0 },
    { new: true }
  );
  if (!ride) return res.status(409).json({ message: "This ride was already taken or cancelled." });
  res.json({ ride: { _id: ride._id, status: ride.status } }); // the PIN goes to the rider only
});

// captain took the live photo inside the 1-minute window -> verified (no photo is sent to the server)
router.post("/captain/rides/:id/verify", requireAuth, requireRole("captain"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);

  await expireReports({ captain: req.user.id });
  const ride = await Ride.findOneAndUpdate(
    {
      _id: req.params.id,
      captain: req.user.id,
      status: "accepted",
      "report.status": "pending",
      "report.deadlineAt": { $gte: new Date() },
    },
    { $set: { "report.status": "verified", "report.verifiedAt": new Date() } }
  );
  if (!ride) return res.status(409).json({ message: "Time is over or no photo check was asked for." });
  res.json({ ok: true });
});

// Step 1: captain taps "Pay". The server makes a Razorpay order for exactly the penalty amount.
router.post("/captain/penalty/order", requireAuth, requireRole("captain"), async (req, res) => {
  const me = await User.findById(req.user.id);
  if (me?.isFrozen) return res.status(403).json({ message: "Your account is frozen. Contact support." });
  const due = me?.penaltyDue || 0;
  if (!(due > 0)) return res.status(400).json({ message: "Nothing to pay." });

  const client = razorpay();
  if (!client) return res.status(500).json({ message: "Payment is not set up on the server." });

  try {
    const order = await client.orders.create({
      amount: due * 100, // paise
      currency: "INR",
      receipt: `pen_${String(me._id).slice(-8)}_${Date.now()}`,
      notes: { captain: String(me._id), purpose: "safety penalty" },
    });
    await User.updateOne({ _id: me._id }, { $set: { penaltyOrderId: order.id } });
    res.json({ orderId: order.id, amount: order.amount, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    // Razorpay errors are plain objects: { statusCode, error: { description } }
    const reason = err?.error?.description || err?.message || "unknown error";
    console.error("Razorpay order failed:", err);
    res.status(502).json({ message: `Razorpay: ${reason}` });
  }
});

// Step 2: after paying, Razorpay gives a signature. The penalty is cleared only if it is genuine.
router.post("/captain/penalty/verify", requireAuth, requireRole("captain"), async (req, res) => {
  const orderId = String(req.body.razorpay_order_id || "");
  const paymentId = String(req.body.razorpay_payment_id || "");
  const signature = String(req.body.razorpay_signature || "");
  if (!orderId || !paymentId || !signature) return res.status(400).json({ message: "Payment details missing." });

  const me = await User.findById(req.user.id);
  if (!me || me.penaltyOrderId !== orderId) return res.status(400).json({ message: "This payment does not match your penalty." });

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "")
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(400).json({ message: "Payment could not be verified." });
  }

  await User.updateOne({ _id: me._id }, { $set: { penaltyDue: 0 }, $unset: { penaltyOrderId: 1 } });
  res.json({ ok: true });
});

// captain enters the PIN the rider sees; the trip starts only if it matches
router.post("/captain/rides/:id/start", requireAuth, requireRole("captain"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
  const pin = String(req.body.pin || "").trim();
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ message: "Enter the 4-digit PIN." });

  await expireReports({ captain: req.user.id });
  const ride = await Ride.findOne({ _id: req.params.id, captain: req.user.id, status: "accepted" }).select("+pin");
  if (!ride || !ride.pin) return res.status(404).json({ message: "Ride not found." });
  if (ride.report?.status === "pending") {
    return res.status(409).json({ message: "The rider asked for a photo check. Take your live photo first." });
  }
  if (ride.pinAttempts >= MAX_PIN_TRIES) {
    return res.status(429).json({ message: "Too many wrong PINs. Ask the rider to cancel and book again." });
  }

  const ok = ride.pin.length === pin.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(ride.pin));
  if (!ok) {
    await Ride.updateOne({ _id: ride._id }, { $inc: { pinAttempts: 1 } });
    const left = MAX_PIN_TRIES - ride.pinAttempts - 1;
    return res.status(400).json({
      message: left > 0 ? `Wrong PIN. ${left} tries left.` : "Too many wrong PINs. Ask the rider to cancel and book again.",
    });
  }

  await Ride.updateOne({ _id: ride._id, status: "accepted" }, { status: "started", startedAt: new Date(), $unset: { pin: 1 } });
  res.json({ ok: true });
});

// complete works only after the trip has started
router.post("/captain/rides/:id/complete", requireAuth, requireRole("captain"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
  const ride = await Ride.findOneAndUpdate(
    { _id: req.params.id, captain: req.user.id, status: "started" },
    { status: "completed" },
    { new: true }
  );
  if (!ride) return res.status(404).json({ message: "Ride not found or trip not started." });
  res.json({ ride });
});

export default router;