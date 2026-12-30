import { Routes, Route, Navigate } from "react-router-dom";
import { getToken, getUser } from "./api/auth";
import Landing from "./UI/landing";
import CaptainDashboard from "./UI/CaptainDashboard";
import RiderDashboard from "./UI/RiderDashboard";

const home = (role) => (role === "captain" ? "/captain" : "/rider");

function Protected({ role, children }) {
  const user = getUser();
  if (!getToken() || !user) return <Navigate to="/" replace />;
  if (user.role !== role) return <Navigate to={home(user.role)} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/captain" element={<Protected role="captain"><CaptainDashboard /></Protected>} />
      <Route path="/rider" element={<Protected role="rider"><RiderDashboard /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}