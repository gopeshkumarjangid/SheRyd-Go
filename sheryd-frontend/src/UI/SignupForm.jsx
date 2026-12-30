import { useEffect, useState } from "react";
import { signup, verifyAadhaar } from "../api/auth";
import { formatAadhaar, isAadhaar, isEmail, isPhone } from "../utils/validators";
import { verifyCaptainFace } from "./Faceverification";
import { Field, PasswordInput } from "./FormFields";
import LiveCapture from "./LiveCapture";

// Sign up form, same fields for rider and captain.
// The backend call is in ../api/auth.js (signup, verifyAadhaar).

// Indian vehicle number, e.g. MH12AB1234 (spaces and dashes are removed while typing)
const isVehicleNo = (v) => /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(v);

export default function SignupForm({ role, ride, onDone }) {
  const [values, setValues] = useState({
    name: "", phone: "", email: "", aadhaar: "", password: "", confirm: "", ride: ride || "own", vehicleNo: "",
  });
  const [vehiclePhoto, setVehiclePhoto] = useState(null);
  const [vehiclePreview, setVehiclePreview] = useState("");
  const [vehiclePhotoNote, setVehiclePhotoNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [idPhoto, setIdPhoto] = useState(null); // captains only, checked in the browser, never uploaded
  const [aadhaarState, setAadhaarState] = useState("idle"); // idle | checking | verified
  const [aadhaarNote, setAadhaarNote] = useState("");
  const [isDemo, setIsDemo] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingFace, setCheckingFace] = useState(false);
  const [serverError, setServerError] = useState("");

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const setDigits = (key, max) => (e) =>
    setValues((v) => ({ ...v, [key]: e.target.value.replace(/\D/g, "").slice(0, max) }));

  // vehicle number and photo are needed only for captains who ride their own scooty
  const needsVehicle = role === "captain" && values.ride === "own";

  // free the preview URL when it changes or the form closes
  useEffect(() => () => { if (vehiclePreview) URL.revokeObjectURL(vehiclePreview); }, [vehiclePreview]);

  const onVehicleNoChange = (e) =>
    setValues((v) => ({ ...v, vehicleNo: e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10) }));

  const onVehiclePhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setVehiclePhotoNote("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setVehiclePhotoNote("Image is too large. Max size is 5 MB.");
      return;
    }
    setVehiclePhotoNote("");
    setVehiclePhoto(file);
    setVehiclePreview(URL.createObjectURL(file));
  };

  const removeVehiclePhoto = () => {
    setVehiclePhoto(null);
    setVehiclePreview("");
    setVehiclePhotoNote("");
  };

  const onAadhaarChange = (e) => {
    setDigits("aadhaar", 12)(e);
    setAadhaarState("idle"); 
    setAadhaarNote("");
  };

  const handleVerify = async () => {
    if (!isAadhaar(values.aadhaar)) {
      setAadhaarNote("Enter a valid 12-digit Aadhaar number first.");
      return;
    }
    setAadhaarState("checking");
    setAadhaarNote("");
    try {
      const res = await verifyAadhaar(values.aadhaar);
      if (res.verified) {
        setAadhaarState("verified");
        setIsDemo(Boolean(res.demo));
      } else {
        setAadhaarState("idle");
        setAadhaarNote(res.message || "We could not verify this Aadhaar number.");
      }
    } catch (err) {
      setAadhaarState("idle");
      setAadhaarNote(err.message);
    }
  };

  const errors = {
    name: values.name.trim().length < 2 && "Enter your full name",
    phone: !isPhone(values.phone) && "Enter a valid 10-digit mobile number",
    email: !isEmail(values.email) && "Enter a valid email address",
    aadhaar:
      aadhaarState !== "verified" &&
      (isAadhaar(values.aadhaar) ? "Verify your Aadhaar number" : "Enter a valid 12-digit Aadhaar number"),
    photo: !photo && "Take a live photo",
    idPhoto: role === "captain" && !idPhoto && "Upload a photo of your ID",
    vehicleNo: needsVehicle && !isVehicleNo(values.vehicleNo) && "Enter a valid vehicle number (e.g. MH12AB1234)",
    vehiclePhoto: needsVehicle && !vehiclePhoto && "Upload a photo of your vehicle",
    password: values.password.length < 8 && "Use at least 8 characters",
    confirm: (!values.confirm || values.confirm !== values.password) && "Passwords do not match",
  };
  const show = (key) => (submitted ? errors[key] : "");

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;

    setLoading(true);
    setServerError("");
    try {
      // captains: face must match the ID photo and be female (runs in the browser)
      if (role === "captain") {
        setCheckingFace(true);
        const r = await verifyCaptainFace(photo, idPhoto);
        setCheckingFace(false);
        if (!r.ok) {
          setServerError(r.reason);
          return;
        }
      }

      const data = await signup({
        role,
        name: values.name.trim(),
        phone: values.phone,
        email: values.email.trim(),
        aadhaar: values.aadhaar,
        password: values.password,
        photo,
        ride: role === "captain" ? values.ride : undefined,
        vehicleNo: needsVehicle ? values.vehicleNo : undefined,
        vehiclePhoto: needsVehicle ? vehiclePhoto : undefined,
        faceVerified: role === "captain" ? true : undefined,
      });
      onDone(data);
    } catch (err) {
      setServerError(err.message);
    } finally {
      setCheckingFace(false);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field id="su-name" label="Full name" error={show("name")}>
        <input id="su-name" value={values.name} onChange={set("name")} autoComplete="name" placeholder="As on your Aadhaar" className={show("name") ? "invalid" : ""} />
      </Field>

      <Field id="su-phone" label="Mobile number" error={show("phone")}>
        <div className="phone-wrap">
          <span className="phone-prefix">+91</span>
          <input id="su-phone" value={values.phone} onChange={setDigits("phone", 10)} inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" className={show("phone") ? "invalid" : ""} />
        </div>
      </Field>

      <Field id="su-email" label="Email" error={show("email")}>
        <input id="su-email" type="email" value={values.email} onChange={set("email")} autoComplete="email" placeholder="you@example.com" className={show("email") ? "invalid" : ""} />
      </Field>

      {role === "captain" && (
        <Field id="su-ride" label="How will you ride?">
          <select id="su-ride" value={values.ride} onChange={set("ride")}>
            <option value="own">I'll ride my own scooty</option>
            <option value="pink">I'll unlock a Pink Scooty from a hub</option>
          </select>
        </Field>
      )}

      {needsVehicle && (
        <>
          <Field id="su-vehicle-no" label="Vehicle number" error={show("vehicleNo")}>
            <input id="su-vehicle-no" value={values.vehicleNo} onChange={onVehicleNoChange} autoComplete="off" autoCapitalize="characters" placeholder="MH12AB1234" className={show("vehicleNo") ? "invalid" : ""} />
          </Field>

          <Field id="su-vehicle-photo" label="Vehicle photo" error={show("vehiclePhoto")}>
            <div className="upload">
              {vehiclePreview && (
                <div className="upload-preview">
                  <img src={vehiclePreview} alt="Your vehicle" />
                </div>
              )}
              <input id="su-vehicle-photo" type="file" accept="image/*" onChange={onVehiclePhoto} className={show("vehiclePhoto") ? "invalid" : ""} />
              {vehiclePreview && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={removeVehiclePhoto}>Remove photo</button>
              )}
              {vehiclePhotoNote && <small className="field-error">{vehiclePhotoNote}</small>}
            </div>
          </Field>
        </>
      )}

      <Field id="su-aadhaar" label="Aadhaar number" error={show("aadhaar")}>
        <div className="aadhaar-row">
          <input
            id="su-aadhaar"
            value={formatAadhaar(values.aadhaar)}
            onChange={onAadhaarChange}
            inputMode="numeric"
            autoComplete="off"
            placeholder="1234 5678 9012"
            className={show("aadhaar") ? "invalid" : ""}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleVerify} disabled={aadhaarState === "checking" || aadhaarState === "verified"}>
            {aadhaarState === "checking" ? "Checking..." : aadhaarState === "verified" ? "Verified" : "Verify"}
          </button>
        </div>
        {aadhaarState === "verified" && (
          <small className="ok-note">✓ Aadhaar verified{isDemo ? " (demo mode, backend not connected)" : ""}</small>
        )}
        {aadhaarNote && <small className="field-error">{aadhaarNote}</small>}
      </Field>

      <Field label="Live photo" error={show("photo")}>
        <LiveCapture onCapture={setPhoto} />
      </Field>

      {role === "captain" && (
        <Field id="su-id-photo" label="ID photo (for face match)" error={show("idPhoto")}>
          <input
            id="su-id-photo"
            type="file"
            accept="image/*"
            onChange={(e) => setIdPhoto(e.target.files?.[0] || null)}
            className={show("idPhoto") ? "invalid" : ""}
          />
          <small>This photo is checked on your device only. It is not uploaded.</small>
        </Field>
      )}

      <Field id="su-password" label="Password" error={show("password")}>
        <PasswordInput id="su-password" value={values.password} onChange={set("password")} autoComplete="new-password" invalid={Boolean(show("password"))} placeholder="At least 8 characters" />
      </Field>

      <Field id="su-confirm" label="Confirm password" error={show("confirm")}>
        <PasswordInput id="su-confirm" value={values.confirm} onChange={set("confirm")} autoComplete="new-password" invalid={Boolean(show("confirm"))} placeholder="Re-enter password" />
      </Field>

      <div className="form-actions">
        {serverError && <p className="form-error" role="alert">{serverError}</p>}
        <button className="btn btn-solid" disabled={loading}>
          {checkingFace ? "Checking face..." : loading ? "Creating account..." : "Sign up"}
        </button>
      </div>
    </form>
  );
}