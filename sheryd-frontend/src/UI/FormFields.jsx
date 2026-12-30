import { useState } from "react";

// Label + control + error message. Pass `id` so the label is linked to its input.
export function Field({ id, label, error, children }) {
  return (
    <div className="field">
      {id ? <label htmlFor={id}>{label}</label> : <span className="field-label">{label}</span>}
      {children}
      {error && <small className="field-error" role="alert">{error}</small>}
    </div>
  );
}

// Password box with a Show / Hide toggle.
export function PasswordInput({ id, value, onChange, autoComplete, invalid, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={invalid ? "invalid" : ""}
      />
      <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)}>
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}