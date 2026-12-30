import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Router } from "express";
import jwt from "jsonwebtoken";
import path from "path";
import { requireAuth } from "../middleware/auth.js";
import { authUpload, removeFiles } from "../middleware/upload.js";
import User from "../models/user.js";

const router = Router();

const isPhone = (v) => /^\d{10}$/.test(v);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isVehicleNo = (v) => /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(v);

// Aadhaar checksum (Verhoeff). This only catches typos. It does NOT prove the number is real.
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
const verhoeff = (num) => {
  let c = 0;
  num.split("").reverse().forEach((ch, i) => { c = D[c][P[i % 8][Number(ch)]]; });
  return c === 0;
};
const isAadhaar = (v) => /^\d{12}$/.test(v) && (process.env.AADHAAR_STRICT !== "true" || verhoeff(v));

const hashAadhaar = (a) => crypto.createHash("sha256").update(a + process.env.AADHAAR_PEPPER).digest("hex");

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });

// what the frontend is allowed to see
const publicUser = (u) => ({
  id: u._id,
  role: u.role,
  name: u.name,
  phone: u.phone,
  email: u.email,
  ride: u.ride,
  vehicleNo: u.vehicleNo,
});

/** POST /api/auth/verify-aadhaar   { aadhaar } */
router.post("/verify-aadhaar", (req, res) => {
  const aadhaar = String(req.body.aadhaar || "");
  if (!isAadhaar(aadhaar)) return res.json({ verified: false, message: "This Aadhaar number is not valid." });
  // TODO: real verification needs a UIDAI-licensed provider (Digio, Signzy, Surepass, etc).
  // Until then this is a format/checksum check only, so it is flagged as demo.
  res.json({ verified: true, demo: true });
});

/** POST /api/auth/signup   multipart */
router.post("/signup", authUpload, async (req, res, next) => {
  const files = req.files || {};
  try {
    const b = req.body;
    const role = b.role;
    const name = (b.name || "").trim();
    const email = (b.email || "").trim().toLowerCase();
    const needsVehicle = role === "captain" && b.ride === "own";

    const fail = (message, status = 400) => {
      removeFiles(files);
      return res.status(status).json({ message });
    };

    if (!["rider", "captain"].includes(role)) return fail("Choose rider or captain.");
    if (name.length < 2) return fail("Enter your full name.");
    if (!isPhone(b.phone || "")) return fail("Enter a valid 10-digit mobile number.");
    if (!isEmail(email)) return fail("Enter a valid email address.");
    if (!isAadhaar(b.aadhaar || "")) return fail("Enter a valid 12-digit Aadhaar number.");
    if ((b.password || "").length < 8) return fail("Use at least 8 characters for the password.");
    if (!files.photo?.[0]) return fail("Take a live photo.");
    if (role === "captain" && !["own", "pink"].includes(b.ride)) return fail("Choose how you will ride.");
    if (needsVehicle && !isVehicleNo(b.vehicleNo || "")) return fail("Enter a valid vehicle number.");
    if (needsVehicle && !files.vehiclePhoto?.[0]) return fail("Upload a photo of your vehicle.");
    if (role === "captain" && b.faceVerified !== "true") return fail("Face verification required.");

    const aadhaarHash = hashAadhaar(b.aadhaar);
    const exists = await User.findOne({
      role,
      $or: [{ phone: b.phone }, { email }, { aadhaarHash }],
    });
    if (exists) return fail("An account with this mobile, email or Aadhaar already exists.", 409);

    const user = await User.create({
      role,
      name,
      phone: b.phone,
      email,
      aadhaarHash,
      aadhaarLast4: b.aadhaar.slice(-4),
      passwordHash: await bcrypt.hash(b.password, 10),
      photo: files.photo[0].filename,
      ride: role === "captain" ? b.ride : undefined,
      vehicleNo: needsVehicle ? b.vehicleNo : undefined,
      vehiclePhoto: needsVehicle ? files.vehiclePhoto[0].filename : undefined,
      faceVerified: role === "captain" ? b.faceVerified === "true" : undefined,
    });

    // an unused vehicle photo (e.g. pink scooty) should not stay on disk
    if (!needsVehicle && files.vehiclePhoto) removeFiles({ vehiclePhoto: files.vehiclePhoto });

    res.status(201).json({ ok: true, token: signToken(user), user: publicUser(user) });
  } catch (err) {
    removeFiles(files);
    next(err);
  }
});

/** POST /api/auth/login   multipart: role, phone, password, photo */
router.post("/login", authUpload, async (req, res, next) => {
  const files = req.files || {};
  try {
    const { role, phone, password } = req.body;
    const fail = (message, status = 400) => {
      removeFiles(files);
      return res.status(status).json({ message });
    };

    if (!["rider", "captain"].includes(role) || !isPhone(phone || "") || !password) {
      return fail("Enter your mobile number and password.");
    }
    if (!files.photo?.[0]) return fail("Take a live photo.");

    const user = await User.findOne({ phone, role });
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return fail("Wrong mobile number or password.", 401);
    if (user.isFrozen) return fail("Your account is frozen. Contact SheRyd support.", 403);

    // keep only the latest login photo
    if (user.lastLoginPhoto) removeFiles({ old: [{ path: `uploads/${user.lastLoginPhoto}` }] });
    user.lastLoginPhoto = files.photo[0].filename;
    await user.save();

    res.json({ ok: true, token: signToken(user), user: publicUser(user) });
  } catch (err) {
    removeFiles(files);
    next(err);
  }
});

/** GET /api/auth/me   (Bearer token) */
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: "Please log in again." });
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/auth/profile   (Bearer token) everything filled at sign up, for the Profile page */
router.get("/profile", requireAuth, async (req, res, next) => {
  try {
    const u = await User.findById(req.user.id);
    if (!u) return res.status(401).json({ message: "Please log in again." });
    res.json({
      profile: {
        role: u.role,
        name: u.name,
        phone: u.phone,
        email: u.email,
        aadhaarMasked: `XXXX XXXX ${u.aadhaarLast4}`, // the full number is never stored or sent
        ride: u.ride,
        vehicleNo: u.vehicleNo,
        hasPhoto: Boolean(u.photo),
        hasVehiclePhoto: Boolean(u.vehiclePhoto),
        createdAt: u.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/auth/photo/live | /api/auth/photo/vehicle   (Bearer token) only the logged-in user's own photo */
const PHOTO_FIELD = { live: "photo", vehicle: "vehiclePhoto" };

router.get("/photo/:kind", requireAuth, async (req, res, next) => {
  try {
    const field = PHOTO_FIELD[req.params.kind];
    if (!field) return res.status(404).json({ message: "Photo not found." });

    const u = await User.findById(req.user.id).select(field);
    const file = u?.[field];
    if (!file) return res.status(404).json({ message: "Photo not found." });

    res.set("Cache-Control", "private, no-store");
    // basename + root stop any "../" tricks; the file name always comes from the database
    res.sendFile(path.basename(file), { root: path.resolve("uploads") }, (err) => {
      if (err && !res.headersSent) res.status(404).json({ message: "Photo not found." });
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/vehicle-photo   multipart: vehiclePhoto. Captains with their own scooty add or replace it. */
router.post("/vehicle-photo", requireAuth, authUpload, async (req, res, next) => {
  const files = req.files || {};
  try {
    const u = await User.findById(req.user.id);
    if (!u || u.role !== "captain" || u.ride !== "own") {
      removeFiles(files);
      return res.status(403).json({ message: "Only captains with their own scooty can add a vehicle photo." });
    }
    if (!files.vehiclePhoto?.[0]) {
      removeFiles(files);
      return res.status(400).json({ message: "Choose a photo of your vehicle." });
    }
    removeFiles({ photo: files.photo || [] }); // ignore any other file that came along

    if (u.vehiclePhoto) removeFiles({ old: [{ path: `uploads/${u.vehiclePhoto}` }] });
    u.vehiclePhoto = files.vehiclePhoto[0].filename;
    await u.save();
    res.json({ ok: true });
  } catch (err) {
    removeFiles(files);
    next(err);
  }
});

export default router;