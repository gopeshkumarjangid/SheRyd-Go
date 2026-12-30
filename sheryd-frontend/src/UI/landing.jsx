import { useState } from "react";
import { useNavigate } from "react-router-dom";
// import { getToken } from "../api/auth";
import "../styles/landing.css";
import AuthModal from "./AuthModal";

function ScootyArt({ className }) {
  return (
    <svg className={className} viewBox="0 0 400 300" role="img" aria-label="Two women in helmets riding a scooty together">
      <ellipse cx="205" cy="289" rx="170" ry="8" fill="#0f4c5c" opacity=".12" />

      {/* scooty body */}
      <path d="M52 205 Q50 168 100 166 L212 166 Q236 166 244 194 L250 224 L262 224 L272 160 L296 150 L306 160 L296 228 Q294 236 280 236 L104 236 Q54 236 52 205 Z" fill="#ec4899" />
      <rect x="90" y="156" width="130" height="18" rx="9" fill="#14232b" />
      <rect x="44" y="184" width="12" height="16" rx="5" fill="#fbcfe8" />

      {/* wheels */}
      <circle cx="95" cy="246" r="40" fill="#14232b" />
      <circle cx="95" cy="246" r="16" fill="#e3eef0" />
      <circle cx="95" cy="246" r="5" fill="#14232b" />
      <circle cx="318" cy="246" r="40" fill="#14232b" />
      <circle cx="318" cy="246" r="16" fill="#e3eef0" />
      <circle cx="318" cy="246" r="5" fill="#14232b" />
      <path d="M50 240 Q95 176 140 240 Z" fill="#be185d" />
      <path d="M276 240 Q318 180 360 240 Z" fill="#be185d" />

      {/* front fork, handlebar, headlight */}
      <line x1="302" y1="162" x2="318" y2="246" stroke="#14232b" strokeWidth="6" strokeLinecap="round" />
      <line x1="290" y1="148" x2="326" y2="140" stroke="#14232b" strokeWidth="7" strokeLinecap="round" />
      <circle cx="314" cy="164" r="11" fill="#fbcfe8" stroke="#fff" strokeWidth="3" />

      {/* passenger (back) */}
      <polyline points="125,172 170,196 176,238" fill="none" stroke="#3d5a6c" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="180" cy="243" rx="14" ry="6" fill="#14232b" />
      <rect x="104" y="112" width="38" height="64" rx="17" fill="#f472b6" />
      <ellipse cx="104" cy="104" rx="7" ry="16" fill="#2b1b17" />
      <circle cx="124" cy="94" r="21" fill="#fb5fa5" />
      <circle cx="131" cy="99" r="12" fill="#a8694a" />
      <path d="M106 88 Q124 76 142 88" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" />
      <line x1="138" y1="128" x2="180" y2="140" stroke="#f472b6" strokeWidth="11" strokeLinecap="round" />

      {/* driver (front) */}
      <polyline points="192,172 238,192 246,236" fill="none" stroke="#2f4858" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="250" cy="241" rx="14" ry="6" fill="#14232b" />
      <rect x="170" y="104" width="38" height="68" rx="17" fill="#f5f7f8" stroke="#cfe0e4" strokeWidth="2" />
      <ellipse cx="170" cy="96" rx="7" ry="16" fill="#2b1b17" />
      <circle cx="190" cy="86" r="21" fill="#ec4899" />
      <circle cx="197" cy="91" r="12" fill="#c68a62" />
      <path d="M172 80 Q190 68 208 80" stroke="#fff" strokeWidth="3" fill="none" opacity=".8" />
      <line x1="202" y1="120" x2="294" y2="152" stroke="#f5f7f8" strokeWidth="11" strokeLinecap="round" />
      <circle cx="296" cy="152" r="6" fill="#c68a62" />
    </svg>
  );
}

function AutoArt({ className }) {
  return (
    <svg className={className} viewBox="0 0 340 280" role="img" aria-label="A women-driven auto rickshaw with passengers">
      <ellipse cx="175" cy="272" rx="150" ry="7" fill="#0f4c5c" opacity=".12" />

      {/* body: wedge shape, narrow nose rising to a tall rear */}
      <path d="M38 226 Q36 170 66 146 L126 64 Q132 54 146 54 L296 54 Q324 54 324 84 L324 226 Z" fill="#ec4899" />
      <path d="M101 98 L126 64 Q132 54 146 54 L296 54 Q324 54 324 84 L324 98 Z" fill="#be185d" />
      <rect x="44" y="204" width="280" height="8" fill="#fbcfe8" />

      {/* windshield + driver */}
      <path d="M76 142 L122 86 L122 188 L62 188 Z" fill="#cfe6ea" />
      <circle cx="102" cy="136" r="15" fill="#2b1b17" />
      <circle cx="104" cy="141" r="11" fill="#c68a62" />
      <rect x="88" y="156" width="32" height="32" rx="11" fill="#f472b6" />

      {/* passenger window */}
      <rect x="140" y="98" width="152" height="84" rx="12" fill="#cfe6ea" />
      <circle cx="194" cy="132" r="15" fill="#2b1b17" />
      <circle cx="196" cy="137" r="11" fill="#a8694a" />
      <rect x="178" y="150" width="32" height="32" rx="11" fill="#f5f7f8" />
      <circle cx="250" cy="132" r="15" fill="#2b1b17" />
      <circle cx="252" cy="137" r="11" fill="#c68a62" />
      <rect x="234" y="150" width="32" height="32" rx="11" fill="#f472b6" />

      {/* label + headlight */}
      <rect x="170" y="212" width="104" height="14" rx="7" fill="#fff" />
      <text x="222" y="222.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#be185d" fontFamily="Sora, sans-serif">SheRyd Go</text>
      <circle cx="52" cy="190" r="11" fill="#fbcfe8" stroke="#fff" strokeWidth="3" />

      {/* wheels: one front, one rear */}
      <circle cx="66" cy="248" r="26" fill="#14232b" />
      <circle cx="66" cy="248" r="10" fill="#e3eef0" />
      <circle cx="258" cy="246" r="32" fill="#14232b" />
      <circle cx="258" cy="246" r="12" fill="#e3eef0" />
      <path d="M38 250 Q66 208 94 250 Z" fill="#be185d" />
      <path d="M220 248 Q258 200 296 248 Z" fill="#be185d" />
    </svg>
  );
}

/* ---------- Content ---------- */

const features = [
  ["Live GPS tracking", "Follow your ride on the map from pickup to drop."],
  ["Trip sharing", "Send a live link to family or friends in one tap."],
  ["4-digit boarding PIN", "Share your PIN only with the captain you booked."],
  ["Masked calling", "Talk to your captain without sharing your number."],
  ["Route-deviation alerts", "We alert you if the ride leaves the planned route."],
  ["Emergency SOS", "One tap sends your live location to contacts and our safety team."],
];

const steps = [
  ["Set your pickup and drop", "Choose where you are and where you're going."],
  ["Meet a verified captain", "See her photo, vehicle and face-verified badge."],
  ["Share the PIN and ride", "Your trip is tracked live and can be shared."],
  ["Pay and rate", "Pay from your wallet with Razorpay and rate the ride."],
];

const stats = [
  ["100%", "Women riders and captains"],
  ["30 sec", "Live selfie re-check on every report"],
  ["4-digit", "Boarding PIN on every ride"],
  ["24×7", "SOS and live trip tracking"],
];

const reviews = [
  ["I used to avoid late evening travel. Now I book, share my trip with Mom and relax.", "Ananya, Rider"],
  ["Earning on my own schedule and feeling respected. The safety checks protect us captains too.", "Riya, Captain"],
  ["The PIN and masked calling make me feel in control from pickup to drop.", "Neha, Rider"],
];

const faqs = [
  ["Who can sign up as a rider?", "Any woman with a valid mobile number. Verify with an OTP and you are ready to book."],
  ["How are captains verified?", "Every captain completes ID-based KYC and a live selfie that is matched with her ID using AI face matching."],
  ["What is the boarding PIN?", "A 4-digit PIN shown in your app. Share it only with the captain you booked."],
  ["What happens if I press SOS?", "Your live location goes to your emergency contacts and our safety team so help can reach you quickly."],
  ["I do not own a scooty. Can I still be a captain?", "Yes. Scan the QR at a SheRyd hub, take a live selfie and unlock a Pink Scooty."],
  ["How do I pay for a ride?", "Pay from your in-app wallet using Razorpay, then rate your ride once you reach your drop."],
  ["Can I share my trip with my family?", "Yes. Send a live trip link to family or friends in one tap, and they can follow your ride on the map from pickup to drop."],
  ["Will my captain see my phone number?", "No. Masked calling lets you talk to your captain without sharing your number."],
  ["What if the ride leaves the planned route?", "You get a route-deviation alert right away. You can share your trip or press SOS if you ever feel unsafe."],
  ["What does a captain need to sign up?", "A valid ID for KYC and a live selfie for face matching. If you ride your own scooty, you also register it with your RC."],
  ["What happens if a rider reports a captain?", "The captain takes a 30-second live selfie, so innocent captains are protected from false reports. Impersonators face heavy fines and a permanent ban."],
];

const contacts = [
  ["Explore", [["How it works", "#how"], ["Our rides", "#rides"], ["Safety", "#safety"], ["Drive with us", "#captains"]]],
  ["Company", [["About us", "#top"], ["Privacy policy", "#top"], ["Terms of service", "#top"]]],
  ["Contact", [["support@sherydgo.com", "mailto:support@sherydgo.com"], ["+91 00000 00000", "tel:+910000000000"]]],
];

/* ---------- Page ---------- */

export default function Landing() {
  const navigate = useNavigate();
  const [auth, setAuth] = useState(null);

  const open = (role, mode, ride) => setAuth({ role, mode, ride, k: Date.now() });

  // called by LoginForm after a successful login
  const handleLogin = (data) => {
  setAuth(null);
  navigate(data.user.role === "captain" ? "/captain" : "/rider", { replace: true });
};

  return (
    <>
      <header className="nav">
        <a href="#top" className="logo">SheRyd Go</a>
        <nav>
          <a href="#top">Home</a>
          <a href="#how">How it works</a>
          <a href="#rides">Our rides</a>
          <a href="#safety">Safety</a>
          <a href="#captains">Drive with us</a>
        </nav>
        <div className="navbtns">
          <button className="btn btn-ghost" onClick={() => open("rider", "login")}>Log in</button>
          <button className="btn btn-solid" onClick={() => open("rider", "signup")}>Sign up</button>
        </div>
      </header>

      <main id="top">
        <section className="hero-wrap">
          <div className="hero">
            <div className="hero-text">
              <span className="badge">By women, for women · Safe and reliable</span>
              <h1>Safe rides for women, <span className="hl">driven by women.</span></h1>
              <p>
                SheRyd Go is your trusted women-only ride network. Book a quick scooty ride with a
                verified sister captain, or hop into a cosy auto with your friends and family.
              </p>
              <div className="row">
                <button className="btn btn-solid btn-lg btn-ico" onClick={() => open("rider", "signup")}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0113 0C18.5 15.6 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.4" /></svg>
                  Book ride
                </button>
                <button className="btn btn-gold btn-lg btn-ico" onClick={() => open("captain", "signup")}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.4" /><path d="M12 9.6V3M9.9 13.2L4 16.5M14.1 13.2L20 16.5" /></svg>
                  Drive &amp; earn
                </button>
              </div>
              <ul className="mini-ticks">
                <li>100% female captains</li>
                <li>SOS safety tracking</li>
                <li>Verified and trusted</li>
              </ul>
            </div>

            <div className="art">
              <span className="sticker s1">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1f9d78" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
                Safe and secure
              </span>
              <span className="sticker s2">Women led</span>
              <span className="spark sp1">✦</span>
              <span className="spark sp2">✦</span>
              <span className="spark sp3">✦</span>
              <ScootyArt className="art-scooty" />
              <AutoArt className="art-auto" />
            </div>
          </div>

          <div id="rides" className="rides">
            <h2>Choose your ride</h2>
            <div className="ride-grid">
              <article className="ride-card">
                <ScootyArt className="ride-art" />
                <div>
                  <h3>SheRyd Scooty</h3>
                  <p>Fast solo or double commute. Beat the city traffic with our verified sister captains.</p>
                  <button className="link" onClick={() => open("rider", "signup")}>Book a scooty</button>
                </div>
              </article>
              <article className="ride-card">
                <AutoArt className="ride-art" />
                <div>
                  <h3>SheRyd Auto</h3>
                  <p>Spacious, safe and comfortable group rides for shopping, college and family.</p>
                  <button className="link" onClick={() => open("rider", "signup")}>Book an auto</button>
                </div>
              </article>
              <article className="ride-card sos-card">
                <span className="sos-icon">SOS</span>
                <h3>24/7 SOS and live GPS tracking</h3>
              </article>
            </div>
          </div>
        </section>

        <section className="stats">
          {stats.map(([n, l]) => (
            <div key={l}><b>{n}</b><span>{l}</span></div>
          ))}
        </section>

        <section id="how" className="section">
          <h2>Book a ride in four steps</h2>
          <ol className="steps">
            {steps.map(([t, d], i) => (
              <li key={t}><span className="num">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </section>

        <section id="safety" className="section dark">
          <h2>A safety suite built into every ride</h2>
          <div className="grid">
            {features.map(([t, d]) => (
              <div key={t} className="feat"><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </section>

        <section id="captains" className="section">
          <h2>Two ways to ride as a <span className="hl">captain</span></h2>
          <div className="two">
            <article className="card">
              <h3>Ride your own scooty</h3>
              <p>Register your scooty with your RC, pass KYC and start earning on your own schedule.</p>
              <button className="btn btn-solid" onClick={() => open("captain", "signup", "own")}>Register my scooty</button>
            </article>
            <article className="card gold">
              <h3>Unlock a Pink Scooty</h3>
              <p>No scooty of your own? Scan the QR at a SheRyd hub, take a live selfie and the IoT-enabled scooty unlocks.</p>
              <button className="btn btn-white" onClick={() => open("captain", "signup", "pink")}>Get a Pink Scooty</button>
            </article>
          </div>
        </section>

        <section className="section showcase">
          <div className="showcase-art"><ScootyArt /></div>
          <div className="showcase-text">
            <h2>Ride together. Arrive confident.</h2>
            <p>
              SheRyd Go was built so that a woman never has to think twice before stepping out.
              Your captain is a verified woman, your trip is tracked live and your people are one tap away.
            </p>
            <ul className="ticks">
              <li>Verified women captains, matched with their ID</li>
              <li>Share your live trip with family in one tap</li>
              <li>Route-deviation alerts and emergency SOS</li>
            </ul>
          </div>
        </section>

        <section className="section trust">
          <h2>No impersonators, No unfair reports.</h2>
          <p>
            Mandatory KYC and AI face matching block male impersonators at the door, with heavy fines
            and a permanent ban. If a rider reports a captain, the captain takes a 30-second live
            selfie, so innocent captains are protected from false reports.
          </p>
        </section>

        <section className="section">
          <h2>Loved by riders and captains</h2>
          <div className="reviews">
            {reviews.map(([q, who]) => (
              <figure key={who} className="review">
                <blockquote>{q}</blockquote>
                <figcaption>{who}</figcaption>
              </figure>
            ))}
          </div>
          <p className="muted note">Sample reviews. Replace with real user reviews before launch.</p>
        </section>

        <section className="section faq">
          <h2>Frequently asked questions</h2>
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-grid">
          <div>
            <b className="logo">SheRyd Go</b>
            <p>A women-only ride network. By women, for women.</p>
          </div>
          {contacts.map(([title, links]) => (
            <div key={title}>
              <h4>{title}</h4>
              {links.map(([t, href]) => <a key={t} href={href}>{t}</a>)}
            </div>
          ))}
        </div>
        <p className="copy">© 2026 SheRyd Go. All rights reserved.</p>
      </footer>

      {auth && <AuthModal key={auth.k} initial={auth} onClose={() => setAuth(null)} onLogin={handleLogin} />}
    </>
  );
}