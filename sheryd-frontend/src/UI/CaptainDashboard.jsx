import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, getToken, getUser } from "../api/auth";
import "../styles/CaptainDashboard.css";
import DashboardShell, { ProfileView } from "./dashboardShell";
import LiveMap from "./LiveMap";

const NAV = [
  { id: "home", label: "Home", icon: "home" },
  { id: "earnings", label: "Earnings", icon: "money" },
  { id: "profile", label: "Profile", icon: "user" },
];

const post = (body) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body || {}),
});
const when = (d) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function Countdown({ secondsLeft }) {
  const [left, setLeft] = useState(secondsLeft);
  // the parent gives this component a key = secondsLeft, so it restarts with each fresh server value
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return <b>{left}s</b>;
}

// live camera only: the photo is taken from the camera stream, no gallery upload
function LiveCapture({ onCapture, disabled }) {
  const videoRef = useRef(null);
  const [denied, setDenied] = useState(false);
  const [snapErr, setSnapErr] = useState("");
  const unsupported = !navigator.mediaDevices?.getUserMedia;
  const err = unsupported
    ? "Camera is not available. Open the app over HTTPS."
    : denied
      ? "Allow camera access to take your live photo."
      : "";

  useEffect(() => {
    if (unsupported) return;
    let stopped = false;
    let stream = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          v.play?.().catch(() => { });
        }
      })
      .catch(() => setDenied(true));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [unsupported]);

  const snap = () => {
    setSnapErr("");
    try {
      const v = videoRef.current;
      if (!v || !v.videoWidth) {
        setSnapErr("Camera is still starting. Wait a second and tap again.");
        return;
      }
      const w = 480;
      const h = Math.round((v.videoHeight / v.videoWidth) * w);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(v, 0, 0, w, h);
      onCapture(c.toDataURL("image/jpeg", 0.6));
    } catch {
      setSnapErr("Could not capture the photo. Try again.");
    }
  };

  return (
    <div className="cap-box">
      {err ? <p className="form-error">{err}</p> : <video ref={videoRef} className="cap-video" autoPlay playsInline muted />}
      {snapErr && <p className="form-error" role="alert">{snapErr}</p>}
      <button type="button" className="cp-btn" disabled={disabled} onClick={snap}>
        {disabled ? "Verifying..." : "Capture photo"}
      </button>
    </div>
  );
}

// loud beep + vibration while the photo check is pending
function Alarm() {
  useEffect(() => {
    let ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume?.();
    } catch {
      return;
    }
    const beep = () => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = 880;
      g.gain.value = 0.25;
      o.start();
      o.stop(ctx.currentTime + 0.3);
      navigator.vibrate?.(250);
    };
    beep();
    const t = setInterval(beep, 1000);
    return () => {
      clearInterval(t);
      ctx.close();
    };
  }, []);
  return null;
}

export default function CaptainDashboard() {
  const navigate = useNavigate();
  const user = getUser();
  const [view, setView] = useState("home");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(null); // full sign up details
  const [vFile, setVFile] = useState(null); // vehicle photo chosen on the Profile page
  const [pin, setPin] = useState(""); // 4-digit PIN the rider tells the captain
  const [myPos, setMyPos] = useState(null); // captain's own live position

  const load = useCallback(
    () =>
      api("/captain/dashboard")
        .then((d) => setData(d))
        .catch((err) => {
          if (!getToken()) return navigate("/", { replace: true }); // session expired
          setError(err.message);
        }),
    [navigate]
  );

  // refresh every 5 seconds so new requests show up
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  // everything filled at sign up, loaded when the Profile page opens
  useEffect(() => {
    if (view !== "profile") return;
    api("/auth/profile")
      .then((d) => setProfile(d.profile))
      .catch((err) => setError(err.message));
  }, [view]);

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleOnline = () => run(() => api("/captain/status", post({ online: !data.isOnline })));
  const accept = (id) => run(() => api(`/captain/rides/${id}/accept`, post()));
  const complete = (id) => run(() => api(`/captain/rides/${id}/complete`, post()));
  const verify = (id) => run(() => api(`/captain/rides/${id}/verify`, post())); // photo stays on the phone
  // Razorpay checkout (test mode): order from the server -> pay -> server verifies the signature
  const loadRazorpay = () =>
    new Promise((resolve, reject) => {
      if (window.Razorpay) return resolve();
      const sc = document.createElement("script");
      sc.src = "https://checkout.razorpay.com/v1/checkout.js";
      sc.onload = resolve;
      sc.onerror = () => reject(new Error("Could not load Razorpay. Check your internet."));
      document.body.appendChild(sc);
    });

  const payPenalty = () =>
    run(async () => {
      await loadRazorpay();
      const o = await api("/captain/penalty/order", post());
      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: o.keyId,
          amount: o.amount,
          currency: "INR",
          order_id: o.orderId,
          name: "SheRyd",
          description: "Safety penalty",
          prefill: { name: user?.name, contact: user?.phone, email: user?.email },
          theme: { color: "#14232b" },
          handler: async (r) => {
            try {
              await api("/captain/penalty/verify", post(r));
              resolve();
            } catch (e) {
              reject(e);
            }
          },
          modal: { ondismiss: () => reject(new Error("Payment cancelled.")) },
        });
        rzp.on("payment.failed", (r) => reject(new Error(r.error?.description || "Payment failed.")));
        rzp.open();
      });
    });

  // captains with their own scooty can add the vehicle photo later from the Profile page
  const uploadVehicle = () => {
    if (!vFile) return setError("Choose a photo of your vehicle.");
    run(async () => {
      const fd = new FormData();
      fd.append("vehiclePhoto", vFile, vFile.name);
      await api("/auth/vehicle-photo", { method: "POST", body: fd });
      setVFile(null);
      const d = await api("/auth/profile");
      setProfile(d.profile);
    });
  };

  // trip starts only when the PIN matches the one the rider sees
  const start = (id) => {
    if (!/^\d{4}$/.test(pin)) return setError("Enter the 4-digit PIN shown on the rider's phone.");
    run(async () => {
      await api(`/captain/rides/${id}/start`, post({ pin }));
      setPin("");
    });
  };

  const ride = data?.activeRide;
  const rideId = ride?._id;

  // while a ride is active, keep sending the captain's live location to the server
  useEffect(() => {
    if (!rideId || !navigator.geolocation) return;
    let last = 0;
    const w = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const now = Date.now();
        if (now - last < 4000) return; // not more often than every 4 seconds
        last = now;
        const p = { lat: coords.latitude, lng: coords.longitude };
        setMyPos(p);
        api("/captain/location", post({ ...p, rideId })).catch(() => { });
      },
      () => setError("Allow location access so the rider can see you."),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(w);
  }, [rideId]);

  const stats = (
    <div className="stats">
      <div className="stat"><b>₹{data?.stats.today ?? "-"}</b><span>Today's earnings</span></div>
      <div className="stat"><b>₹{data?.stats.total ?? "-"}</b><span>Total earnings</span></div>
      <div className="stat"><b>{data?.stats.completed ?? "-"}</b><span>Rides done</span></div>
    </div>
  );

  return (
    <DashboardShell title="Captain" items={NAV} view={view} onView={(v) => { setView(v); setError(""); }}>
      {error && <p className="form-error" role="alert">{error}</p>}

      {view === "home" && (
        <>
          <div className="cp-hero">
            <div>
              <div className="cp-hello">Hi {user?.name?.split(" ")[0] || "captain"}</div>
              <h1 className="cp-title">Drive &amp; earn</h1>
              {data && (
                <p className="cp-state">
                  <span className={`dot ${data.isOnline ? "on" : ""}`} />
                  {data.isOnline ? "You are online and can receive rides" : "You are offline"}
                </p>
              )}
            </div>
            {data && (
              <button className={`toggle cp-toggle ${data.isOnline ? "on" : ""}`} disabled={busy} onClick={toggleOnline}>
                {data.isOnline ? "Go offline" : "Go online"}
              </button>
            )}
          </div>

          {data?.account?.frozen && (
            <section className="card warn-card">
              <h2>Account frozen</h2>
              <p>Your account was frozen after {data.account.warnings} warnings. Please contact SheRyd support.</p>
            </section>
          )}

          {!data?.account?.frozen && data?.account?.penaltyDue > 0 && (
            <section className="card warn-card">
              <h2>Penalty due: ₹{data.account.penaltyDue}</h2>
              <p>
                You did not verify with a live photo in time. Pay the penalty to accept rides again.
                Warnings: {data.account.warnings} of 3. At 3 your account is frozen.
              </p>
              <button className="cp-btn" disabled={busy} onClick={payPenalty}>Pay ₹{data.account.penaltyDue}</button>
            </section>
          )}

          {stats}

          {ride && (
            <section className="card">
              <div className="row">
                <h2>Current ride</h2>
                <span className={`badge ${ride.status}`}>
                  {ride.status === "accepted" ? "Go to pickup" : "Trip started"}
                </span>
              </div>
              <p>
                <b>From:</b> {ride.pickup}<br />
                <b>To:</b> {ride.drop}<br />
                {ride.distanceKm != null && <><b>Distance:</b> {ride.distanceKm} km<br /></>}
                <b>Fare:</b> ₹{ride.fare}
              </p>
              <LiveMap
                pickup={{ lat: ride.pickupLat, lng: ride.pickupLng }}
                drop={{ lat: ride.dropLat, lng: ride.dropLng }}
                me={myPos}
              />
              {ride.rider && (
                <div className="box">
                  <p><b>{ride.rider.name}</b></p>
                  <small>Mobile: {ride.rider.phone}</small>
                </div>
              )}

              {ride.status === "accepted" && ride.report?.status === "pending" && (
                <div className="box verify-box">
                  <Alarm />
                  <p><b>Photo check requested</b></p>
                  <small>
                    The rider asked to verify you. Take a live photo within <Countdown key={ride.report.secondsLeft} secondsLeft={ride.report.secondsLeft} /> or
                    the ride is cancelled, you must pay ₹99 before accepting rides again, and you get a warning. 3 warnings freeze your account.
                  </small>
                  <LiveCapture disabled={busy} onCapture={() => verify(ride._id)} />
                  {error && <p className="form-error" role="alert">{error}</p>}
                </div>
              )}

              {ride.report?.status === "verified" && <p className="empty">You are verified. Continue with the PIN to start the trip.</p>}

              {ride.status === "accepted" && ride.report?.status !== "pending" && (
                <div className="box pin-entry">
                  <small>Ask the rider for the 4-digit PIN and enter it to start the trip</small>
                  <input
                    className="pin-input"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    placeholder="----"
                    autoComplete="one-time-code"
                    aria-label="Ride PIN"
                  />
                  <button className="cp-btn" disabled={busy || pin.length !== 4} onClick={() => start(ride._id)}>
                    {busy ? "Checking..." : "Start trip"}
                  </button>
                </div>
              )}

              {ride.status === "started" && (
                <button className="cp-btn" disabled={busy} onClick={() => complete(ride._id)}>Complete ride</button>
              )}
            </section>
          )}

          {!ride && (
            <section className="card">
              <h2>Ride requests</h2>
              {data?.account?.frozen || data?.account?.penaltyDue > 0 ? (
                <p className="empty">
                  {data.account.frozen ? "Your account is frozen." : "Pay the penalty above to see ride requests again."}
                </p>
              ) : !data?.isOnline ? (
                <p className="empty">Go online to see ride requests.</p>
              ) : data.requests.length ? (
                <div className="list">
                  {data.requests.map((r) => (
                    <div className="item" key={r._id}>
                      <div className="row">
                        <b>₹{r.fare} · {r.type}{r.distanceKm != null ? ` · ${r.distanceKm} km` : ""}</b>
                        <button className="cp-btn sm" disabled={busy} onClick={() => accept(r._id)}>Accept</button>
                      </div>
                      <p>{r.pickup} → {r.drop}</p>
                      <small>{r.rider?.name} · {when(r.createdAt)}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty">No requests right now. New ones appear here automatically.</p>
              )}
            </section>
          )}
        </>
      )}

      {view === "earnings" && (
        <>
          <div className="page-head">
            <div>
              <h1>Earnings</h1>
              <p>Your completed rides</p>
            </div>
          </div>
          {stats}
          <section className="card">
            <h2>Completed rides</h2>
            {data?.rides.length ? (
              <div className="list">
                {data.rides.map((r) => (
                  <div className="item" key={r._id}>
                    <div className="row">
                      <b>₹{r.fare} · {r.type}{r.distanceKm != null ? ` · ${r.distanceKm} km` : ""}</b>
                      <span className="badge completed">completed</span>
                    </div>
                    <p>{r.pickup} → {r.drop}</p>
                    <small>{r.rider?.name} · {when(r.updatedAt)}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty">No completed rides yet.</p>
            )}
          </section>
        </>
      )}

      {view === "profile" && (
        <>
          <div className="page-head"><h1>Profile</h1></div>
          {profile ? (
            <ProfileView
              rows={[
                ["Name", profile.name],
                ["Mobile", profile.phone ? `+91 ${profile.phone}` : ""],
                ["Email", profile.email],
                ["Aadhaar", profile.aadhaarMasked],
                ["Account type", "Captain"],
                ["Riding", profile.ride === "pink" ? "Pink Scooty from a hub" : profile.ride === "own" ? "Own scooty" : ""],
                ["Vehicle number", profile.vehicleNo],
                ["Member since", profile.createdAt ? new Date(profile.createdAt).toLocaleDateString([], { dateStyle: "long" }) : ""],
              ]}
              photos={[
                ...(profile.hasPhoto ? [{ label: "Live photo (taken at sign up)", path: "/auth/photo/live" }] : []),
                ...(profile.hasVehiclePhoto ? [{ label: "Vehicle photo", path: "/auth/photo/vehicle" }] : []),
              ]}
            />
          ) : (
            <p className="empty">Loading your details...</p>
          )}

          {profile && profile.ride === "own" && !profile.hasVehiclePhoto && (
            <section className="card">
              <h2>Add your vehicle photo</h2>
              <p className="empty">Your vehicle photo is missing. Upload a clear photo of your scooty.</p>
              <div className="vp-upload">
                <input type="file" accept="image/*" capture="environment" onChange={(e) => setVFile(e.target.files?.[0] || null)} />
                <button className="cp-btn" disabled={busy || !vFile} onClick={uploadVehicle}>
                  {busy ? "Uploading..." : "Upload photo"}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </DashboardShell>
  );
}