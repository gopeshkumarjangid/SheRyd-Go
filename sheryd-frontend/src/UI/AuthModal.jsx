import { useEffect, useState } from "react";
import "../styles/Auth.css";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";

export default function AuthModal({ initial, onClose, onLogin }) {
  const [role, setRole] = useState(initial.role);
  const [mode, setMode] = useState(initial.mode);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const signup = mode === "signup";
  const change = (setter) => (value) => { setter(value); setNotice(""); };

  // signup ke baad: login tab par bhejo
  const handleSignupDone = () => {
    setMode("login");
    setNotice("Account created. Please log in.");
  };

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="modal-head">
          <h2 id="auth-title">{signup ? "Create your account" : "Welcome back"}</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="modal-body">
          <div className="seg" role="tablist" aria-label="I am a">
            {["rider", "captain"].map((r) => (
              <button key={r} role="tab" aria-selected={role === r} className={role === r ? "on" : ""} onClick={() => change(setRole)(r)}>
                {r === "rider" ? "I'm a rider" : "I'm a captain"}
              </button>
            ))}
          </div>

          {notice && <p className="ok-note" role="status">{notice}</p>}

          {signup ? (
            <SignupForm key={role} role={role} ride={initial.ride} onDone={handleSignupDone} />
          ) : (
            <LoginForm key={role} role={role} onDone={onLogin} />
          )}

          <p className="switch">
            {signup ? "Already have an account?" : "New to SheRyd Go?"}{" "}
            <button onClick={() => change(setMode)(signup ? "login" : "signup")}>{signup ? "Log in" : "Sign up"}</button>
          </p>
        </div>
      </div>
    </div>
  );
}