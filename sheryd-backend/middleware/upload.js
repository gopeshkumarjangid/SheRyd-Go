import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import path from "path";

const dir = process.env.VERCEL ? "/tmp/uploads" : path.resolve("uploads");

fs.mkdirSync(dir, { recursive: true });

const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + (ext[file.mimetype] || ".jpg")),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ext[file.mimetype]) return cb(new Error("Only JPG, PNG or WEBP images are allowed."));
    cb(null, true);
  },
});

export const authUpload = upload.fields([
  { name: "photo", maxCount: 1 },
  { name: "vehiclePhoto", maxCount: 1 },
]);

// delete files if the request fails after upload
export const removeFiles = (files) => {
  Object.values(files || {})
    .flat()
    .forEach((f) => fs.unlink(f.path, () => {}));
};