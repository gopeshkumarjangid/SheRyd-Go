import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, getToken, getUser } from "../api/auth";
import "../styles/RiderDashboard.css";
import DashboardShell, { Icon, ProfileView } from "./dashboardShell";

const NAV = [
    { id: "book", label: "Request a ride", icon: "ride" },
    { id: "rides", label: "My rides", icon: "list" },
    { id: "profile", label: "Profile", icon: "user" },
];

const post = (body) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
});
const when = (d) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const OSM = "https://nominatim.openstreetmap.org";
const empty = { text: "", lat: null, lng: null, picked: false };

// prices come from the server (see "See prices"); these are only names and notes
const OPTIONS = [
    { id: "scooty", name: "SheRyd Scooty", note: "Solo or double, quick through traffic", rule: "₹30 up to 3 km, then ₹5–10 per km" },
    { id: "auto", name: "Cosy Auto", note: "Comfortable for friends and family", rule: "₹50 up to 3 km, then ₹10–15 per km" },
];

const STATUS_LABEL = {
    requested: "Finding captain",
    accepted: "Captain on the way",
    started: "Trip started",
};

const REPORT_REASONS = [
    "Captain is not a woman",
    "Captain does not look like the profile",
    "Vehicle does not match",
    "I feel unsafe",
    "Other",
];

function Countdown({ secondsLeft }) {
    const [left, setLeft] = useState(secondsLeft);
    // the parent gives this component a key = secondsLeft, so it restarts with each fresh server value
    useEffect(() => {
        const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
        return () => clearInterval(t);
    }, []);
    return <b>{left}s</b>;
}

const kmBetween = (a, b) => {
    const rad = (x) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

// ---------- map (OpenStreetMap tiles, free, no API key) ----------
function MapView({ pickup, drop, captain }) {
    const boxRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        const map = L.map(boxRef.current, { zoomControl: true }).setView([20.5937, 78.9629], 5);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors",
        }).addTo(map);
        layerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        return () => map.remove();
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const layer = layerRef.current;
        if (!map || !layer) return;
        layer.clearLayers();

        const pts = [];
        if (pickup.lat != null) {
            L.circleMarker([pickup.lat, pickup.lng], { radius: 9, color: "#14232b", fillColor: "#14232b", fillOpacity: 1 }).addTo(layer);
            pts.push([pickup.lat, pickup.lng]);
        }
        if (drop.lat != null) {
            L.circleMarker([drop.lat, drop.lng], { radius: 9, color: "#14232b", fillColor: "#fff", fillOpacity: 1, weight: 4 }).addTo(layer);
            pts.push([drop.lat, drop.lng]);
        }
        if (pts.length === 2) {
            L.polyline(pts, { color: "#14232b", weight: 3, dashArray: "6 8" }).addTo(layer);
        }
        if (captain?.lat != null) {
            L.circleMarker([captain.lat, captain.lng], { radius: 10, color: "#e91e63", fillColor: "#e91e63", fillOpacity: 1 })
                .addTo(layer)
                .bindTooltip("Captain", { permanent: true });
            pts.push([captain.lat, captain.lng]);
        }
        if (pts.length >= 2) {
            map.fitBounds(pts, { padding: [50, 50] });
        } else if (pts.length === 1) {
            map.setView(pts[0], 15);
        }
    }, [pickup.lat, pickup.lng, drop.lat, drop.lng, captain?.lat, captain?.lng]);

    return <div ref={boxRef} className="rr-map" />;
}

export default function RiderDashboard() {
    const navigate = useNavigate();
    const user = getUser();
    const [view, setView] = useState("book");
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const [pickup, setPickup] = useState(empty);
    const [drop, setDrop] = useState(empty);
    const [active, setActive] = useState("drop"); // which input the suggestions are for
    const [found, setFound] = useState({ q: "", list: [] }); // last search result + the text it was for
    const [step, setStep] = useState("form"); // form | prices
    const [type, setType] = useState("scooty");
    const [quote, setQuote] = useState(null); // { distanceKm, fares, token } from the server
    const [locating, setLocating] = useState(false);
    const [reporting, setReporting] = useState(false); // report form open
    const [reason, setReason] = useState("");
    const [profile, setProfile] = useState(null); // full sign up details

    const load = useCallback(
        () =>
            api("/rider/dashboard")
                .then((d) => setData(d))
                .catch((err) => {
                    if (!getToken()) return navigate("/", { replace: true }); // session expired
                    setError(err.message);
                }),
        [navigate]
    );

    // refresh every 5 seconds so the rider sees when a captain accepts
    useEffect(() => {
        load();
        const t = setInterval(load, 5000);
        return () => clearInterval(t);
    }, [load]);

    // place suggestions while typing (waits 400 ms after the last key)
    const current = active === "pickup" ? pickup : drop;
    const query = current.text.trim();
    const canSearch = !current.picked && query.length >= 3;

    useEffect(() => {
        if (!canSearch) return;
        const ctrl = new AbortController();
        const t = setTimeout(() => {
            fetch(`${OSM}/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
                .then((r) => r.json())
                .then((list) => setFound({ q: query, list: Array.isArray(list) ? list : [] }))
                .catch(() => { });
        }, 400);
        return () => { clearTimeout(t); ctrl.abort(); };
    }, [query, canSearch]);

    // shown only while the user is still typing this exact text
    const sugs = step === "form" && canSearch && found.q === query ? found.list : [];

    const typeIn = (setter) => (e) => {
        setStep("form");
        setQuote(null);
        setter({ text: e.target.value, lat: null, lng: null, picked: false });
    };

    const choose = (s) => {
        const place = { text: s.display_name, lat: Number(s.lat), lng: Number(s.lon), picked: true };
        (active === "pickup" ? setPickup : setDrop)(place);
        setStep("form");
        setQuote(null);
    };

    const useMyLocation = () => {
        if (!navigator.geolocation) return setError("Location is not available in this browser.");
        setLocating(true);
        setError("");
        navigator.geolocation.getCurrentPosition(
            async ({ coords }) => {
                let text = "My current location";
                try {
                    const r = await fetch(`${OSM}/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}`);
                    const j = await r.json();
                    if (j.display_name) text = j.display_name;
                } catch { /* keep the default text */ }
                setPickup({ text, lat: coords.latitude, lng: coords.longitude, picked: true });
                setStep("form");
                setQuote(null);
                setLocating(false);
            },
            () => {
                setError("Could not get your location. Allow location access and try again.");
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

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

    // the server picks the random per-km rates and signs the quote
    const seePrices = () => {
        if (pickup.lat == null || drop.lat == null) {
            return setError("Choose both pickup and dropoff from the suggestions (or use the location button).");
        }
        const distanceKm = kmBetween(pickup, drop);
        run(async () => {
            const q = await api("/rider/quote", post({ distanceKm }));
            setQuote(q);
            setStep("prices");
        });
    };

    const book = () =>
        run(async () => {
            await api("/rider/rides", post({
                pickup: pickup.text.trim(),
                drop: drop.text.trim(),
                pickupLat: pickup.lat,
                pickupLng: pickup.lng,
                dropLat: drop.lat,
                dropLng: drop.lng,
                type,
                quoteToken: quote.token,
            }));
            setPickup(empty);
            setDrop(empty);
            setQuote(null);
            setStep("form");
        });

    const cancel = (id) => run(() => api(`/rider/rides/${id}/cancel`, post()));

    const ride = data?.activeRide;
    const chosen = OPTIONS.find((o) => o.id === type);

    // everything filled at sign up, loaded when the Profile page opens
    useEffect(() => {
        if (view !== "profile") return;
        api("/auth/profile")
            .then((d) => setProfile(d.profile))
            .catch((err) => setError(err.message));
    }, [view]);



    const sendReport = () => {
        if (!reason) return setError("Choose a reason to report.");
        run(async () => {
            await api(`/rider/rides/${ride._id}/report`, post({ reason }));
            setReporting(false);
            setReason("");
        });
    };

    return (
        <DashboardShell title="Rider" items={NAV} view={view} onView={(v) => { setView(v); setError(""); }}>
            {error && <p className="form-error" role="alert">{error}</p>}

            {view === "book" && (
                <div className="rr">
                    <div className="rr-panel">
                        <div className="rr-city"><Icon name="pin" size={18} /> Hi {user?.name?.split(" ")[0] || "there"}</div>
                        <h1 className="rr-title">{ride ? "Your ride" : "Request a ride"}</h1>

                        {ride ? (
                            <div className="card">
                                <div className="row">
                                    <h2>Current ride</h2>
                                    <span className={`badge ${ride.status}`}>{STATUS_LABEL[ride.status] || ride.status}</span>
                                </div>
                                <p>
                                    <b>From:</b> {ride.pickup}<br />
                                    <b>To:</b> {ride.drop}<br />
                                    {ride.distanceKm != null && <><b>Distance:</b> {ride.distanceKm} km<br /></>}
                                    <b>Fare:</b> ₹{ride.fare} ({ride.type})
                                </p>
                                {ride.status === "requested" && <p className="empty">Looking for a captain near you...</p>}
                                {ride.captain && (
                                    <div className="box">
                                        <p><b>{ride.captain.name}</b></p>
                                        <small>Mobile: {ride.captain.phone}</small>
                                        {ride.captain.vehicleNo && <small>Vehicle: {ride.captain.vehicleNo}</small>}
                                    </div>
                                )}

                                {ride.status === "accepted" && ride.pin && (
                                    <div className="box pin-box">
                                        <small>Share this PIN with your captain to start the ride</small>
                                        <div className="pin-digits" aria-label={`Ride PIN ${ride.pin}`}>
                                            {ride.pin.split("").map((d, i) => <span key={i}>{d}</span>)}
                                        </div>
                                    </div>
                                )}

                                {ride.status === "accepted" && !ride.report && (
                                    reporting ? (
                                        <div className="box report-box danger">
                                            <b className="danger-title">Report this captain</b>
                                            <small>Why are you reporting this captain?</small>
                                            {REPORT_REASONS.map((r) => (
                                                <label key={r} className="report-opt">
                                                    <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> {r}
                                                </label>
                                            ))}
                                            <small>The captain must take a live photo within 1 minute, or the ride is cancelled.</small>
                                            <button type="button" className="report-submit" disabled={busy || !reason} onClick={sendReport}>
                                                {busy ? "Reporting..." : "Report captain"}
                                            </button>
                                            <button className="rr-link" type="button" onClick={() => { setReporting(false); setReason(""); }}>Close</button>
                                        </div>
                                    ) : (
                                        <button type="button" className="report-btn" onClick={() => setReporting(true)}>
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
                                            Report captain
                                        </button>
                                    )
                                )}

                                {ride.report?.status === "pending" && (
                                    <div className="box">
                                        <small>Report sent. Waiting for the captain to verify with a live photo: <Countdown key={ride.report.secondsLeft} secondsLeft={ride.report.secondsLeft} /></small>
                                    </div>
                                )}

                                {ride.report?.status === "verified" && (
                                    <div className="box report-box">
                                        <small>The captain took a live photo and is verified. If you still feel unsafe, cancel the ride.</small>
                                    </div>
                                )}

                                {ride.status !== "started" && (
                                    <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => cancel(ride._id)}>Cancel ride</button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div className="rr-points">
                                    <div className="rr-field">
                                        <span className="rr-dot" />
                                        <input
                                            value={pickup.text}
                                            onChange={typeIn(setPickup)}
                                            onFocus={() => setActive("pickup")}
                                            placeholder="Pickup location"
                                            autoComplete="off"
                                        />
                                        <button type="button" className="rr-icon-btn" onClick={useMyLocation} disabled={locating} title="Use my location" aria-label="Use my location">
                                            {locating ? "…" : <Icon name="ride" size={20} />}
                                        </button>
                                    </div>
                                    <div className="rr-field">
                                        <span className="rr-dot sq" />
                                        <input
                                            value={drop.text}
                                            onChange={typeIn(setDrop)}
                                            onFocus={() => setActive("drop")}
                                            placeholder="Dropoff location"
                                            autoComplete="off"
                                        />
                                    </div>
                                </div>

                                <div className="rr-when">
                                    <label>Date<div className="rr-sel"><Icon name="calendar" size={18} /> Today</div></label>
                                    <label>Time<div className="rr-sel"><Icon name="clock" size={18} /> Now</div></label>
                                </div>

                                {sugs.length > 0 && (
                                    <>
                                        <p className="rr-sug-title">{active === "pickup" ? "Pickup" : "Destination"} suggestions</p>
                                        <ul className="rr-sug">
                                            {sugs.map((s) => {
                                                const [first, ...rest] = s.display_name.split(", ");
                                                return (
                                                    <li key={s.place_id}>
                                                        <button type="button" onClick={() => choose(s)}>
                                                            <span className="rr-pin"><Icon name="clock" size={18} /></span>
                                                            <span><b>{first}</b><small>{rest.join(", ")}</small></span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </>
                                )}

                                {step === "form" && (
                                    <button type="button" className="rr-btn" disabled={busy} onClick={seePrices}>
                                        {busy ? "Checking..." : "See prices"}
                                    </button>
                                )}

                                {step === "prices" && quote && (
                                    <>
                                        <div className="rr-opts">
                                            {OPTIONS.map((o) => (
                                                <button key={o.id} type="button" className={`rr-opt ${type === o.id ? "on" : ""}`} onClick={() => setType(o.id)}>
                                                    <span><b>{o.name}</b><small>{o.note}</small><small>{o.rule}</small></span>
                                                    <b className="price">₹{quote.fares[o.id]}</b>
                                                </button>
                                            ))}
                                        </div>
                                        <p className="price-note">Distance: about {quote.distanceKm} km. Price is locked for 10 minutes.</p>
                                        <button type="button" className="rr-btn" disabled={busy} onClick={book}>
                                            {busy ? "Booking..." : `Book ${chosen.name} · ₹${quote.fares[type]}`}
                                        </button>
                                        <button type="button" className="rr-link" onClick={() => { setStep("form"); setQuote(null); }}>Change locations</button>
                                    </>
                                )}
                            </>
                        )}
                    </div>

                    <MapView
                        pickup={ride ? { lat: ride.pickupLat, lng: ride.pickupLng } : pickup}
                        drop={ride ? { lat: ride.dropLat, lng: ride.dropLng } : drop}
                        captain={ride?.captain?.location}
                    />
                </div>
            )}

            {view === "rides" && (
                <>
                    <div className="page-head">
                        <div>
                            <h1>My rides</h1>
                            <p>Your ride history</p>
                        </div>
                    </div>

                    <div className="stats">
                        <div className="stat"><b>{data?.stats.total ?? "-"}</b><span>Total rides</span></div>
                        <div className="stat"><b>{data?.stats.completed ?? "-"}</b><span>Completed</span></div>
                    </div>

                    <section className="card">
                        <h2>Past rides</h2>
                        {data?.rides.length ? (
                            <div className="list">
                                {data.rides.map((r) => (
                                    <div className="item" key={r._id}>
                                        <div className="row">
                                            <b>₹{r.fare} · {r.type}{r.distanceKm != null ? ` · ${r.distanceKm} km` : ""}</b>
                                            <span className={`badge ${r.status}`}>{r.status}</span>
                                        </div>
                                        <p>{r.pickup} → {r.drop}</p>
                                        {r.cancelReason && <small>{r.cancelReason}</small>}
                                        <small>{when(r.createdAt)}</small>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="empty">No past rides yet.</p>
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
                                ["Account type", "Rider"],
                                ["Member since", profile.createdAt ? new Date(profile.createdAt).toLocaleDateString([], { dateStyle: "long" }) : ""],
                            ]}
                            photos={profile.hasPhoto ? [{ label: "Live photo (taken at sign up)", path: "/auth/photo/live" }] : []}
                        />
                    ) : (
                        <p className="empty">Loading your details...</p>
                    )}
                </>
            )}
        </DashboardShell>
    );
}