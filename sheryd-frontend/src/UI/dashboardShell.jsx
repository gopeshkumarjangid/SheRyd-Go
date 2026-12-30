import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchBlob, getUser, logout } from "../api/auth";
import "../styles/dashboard.css";

const ICONS = {
  ride: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  money: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
};

export function Icon({ name, size = 20 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] || "" }}
    />
  );
}

// A photo that sits behind the login, so it is fetched with the token and shown from a blob.
function ProfilePhoto({ label, path }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url = "";
    let dead = false;
    fetchBlob(path)
      .then((blob) => {
        if (dead) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => {
      dead = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  return (
    <figure className="photo">
      {src ? <img src={src} alt={label} /> : <div className="photo-empty">{failed ? "Not available" : "Loading..."}</div>}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

// Key / value profile card + photos, used by both dashboards.
// rows: [[label, value]]   photos: [{ label, path }]
export function ProfileView({ rows, photos = [] }) {
  return (
    <>
      <section className="card">
        <h2>Your details</h2>
        <dl className="kv">
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      </section>

      {photos.length > 0 && (
        <section className="card">
          <h2>Photos</h2>
          <div className="photos">
            {photos.map((p) => <ProfilePhoto key={p.path} label={p.label} path={p.path} />)}
          </div>
        </section>
      )}
    </>
  );
}

// Sidebar + page frame shared by the rider and captain dashboards.
// items: [{ id, label, icon }]   view: active item id   onView(id): switch page
export default function DashboardShell({ title, items = [], view, onView, children }) {
  const navigate = useNavigate();
  const user = getUser();
  const [open, setOpen] = useState(false);

  const onLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const go = (id) => {
    onView?.(id);
    setOpen(false);
  };

  return (
    <div className="dash">
      <aside className={`side ${open ? "open" : ""}`}>
        <div className="side-brand">
          <strong>SheRyd Go</strong>
          <span className="dash-role">{title}</span>
        </div>

        <nav className="side-nav" aria-label="Main">
          {items.map((it) => (
            <button key={it.id} className={`side-link ${view === it.id ? "on" : ""}`} onClick={() => go(it.id)}>
              <Icon name={it.icon} />
              <span>{it.label}</span>
            </button>
          ))}
        </nav>

        <div className="side-foot">
          <div className="side-user">
            <span className="avatar">{(user?.name || "?").trim().charAt(0).toUpperCase()}</span>
            <div>
              <b>{user?.name}</b>
              <small>{title}</small>
            </div>
          </div>
          <button className="side-link" onClick={onLogout}>
            <Icon name="logout" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <div className="dash-content">
        <header className="mtop">
          <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Icon name="menu" />
          </button>
          <strong>SheRyd Go</strong>
          <span className="dash-role">{title}</span>
        </header>
        <main className="dash-main">{children}</main>
      </div>
    </div>
  );
}