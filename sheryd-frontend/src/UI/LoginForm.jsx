import { useState } from "react";
import { login } from "../api/auth";
import { isPhone } from "../utils/validators";
import { Field, PasswordInput } from "./FormFields";
import LiveCapture from "./LiveCapture";

// Login form, same fields for rider and captain: mobile number, password, live photo.
// The backend call is in ../api/auth.js (login).
export default function LoginForm({ role, onDone }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [photo, setPhoto] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const errors = {
    phone: !isPhone(phone) && "Enter a valid 10-digit mobile number",
    password: !password && "Enter your password",
    photo: !photo && "Take a live photo",
  };
  const show = (key) => (submitted ? errors[key] : "");

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;

    setLoading(true);
    setServerError("");
    try {
      const data = await login({ role, phone, password, photo });
      onDone(data);
    } catch (err) {
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field id="li-phone" label="Mobile number" error={show("phone")}>
        <div className="phone-wrap">
          <span className="phone-prefix">+91</span>
          <input id="li-phone" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" className={show("phone") ? "invalid" : ""} />
        </div>
      </Field>

      <Field id="li-password" label="Password" error={show("password")}>
        <PasswordInput id="li-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" invalid={Boolean(show("password"))} placeholder="Your password" />
      </Field>

      <Field label="Live photo" error={show("photo")}>
        <LiveCapture onCapture={setPhoto} />
      </Field>

      <div className="form-actions">
        {serverError && <p className="form-error" role="alert">{serverError}</p>}
        <button className="btn btn-solid" disabled={loading}>
          {loading ? "Logging in..." : "Log in"}
        </button>
      </div>
    </form>
  );
}