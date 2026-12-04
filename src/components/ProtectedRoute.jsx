import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Wraps a page and only renders it if the logged-in user's role
 * is included in `allowedRoles`. Otherwise redirects to /login
 * (if not logged in) or to their own dashboard (if wrong role).
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const { session, role, loading, verifySession, getSessionEndReason } = useAuth();
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [sessionVerified, setSessionVerified] = useState(false);
  // The location the last finished check applies to, whether it passed or
  // failed. A failed check must still finish so we can redirect to /login.
  const [checkedLocation, setCheckedLocation] = useState(null);
  const [endReason, setEndReason] = useState(null);
  const checkId = useRef(0);
  const locationToken = `${location.key}:${location.pathname}`;

  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    let pendingCheck = null;

    async function checkCurrentSession(force = false) {
      if (pendingCheck) return pendingCheck;
      const id = ++checkId.current;
      setChecking(true);
      setCheckedLocation(null);
      pendingCheck = verifySession({ force });
      try {
        const valid = await pendingCheck;
        if (active && id === checkId.current) {
          setSessionVerified(valid);
          setEndReason(valid ? null : getSessionEndReason());
          setCheckedLocation(locationToken);
        }
      } finally {
        if (active && id === checkId.current) setChecking(false);
        pendingCheck = null;
      }
    }

    function checkWhenVisible() {
      if (document.visibilityState === "visible") void checkCurrentSession(true);
    }

    function checkOnPageShow(event) {
      if (event.persisted) void checkCurrentSession(true);
    }

    void checkCurrentSession();
    document.addEventListener("visibilitychange", checkWhenVisible);
    window.addEventListener("online", checkWhenVisible);
    window.addEventListener("pageshow", checkOnPageShow);
    const sessionCheckInterval = window.setInterval(() => {
      void checkCurrentSession(true);
    }, 60_000);

    return () => {
      active = false;
      checkId.current += 1;
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.removeEventListener("online", checkWhenVisible);
      window.removeEventListener("pageshow", checkOnPageShow);
      window.clearInterval(sessionCheckInterval);
    };
  }, [getSessionEndReason, loading, location.key, location.pathname, locationToken, verifySession]);

  if (endReason === "account-deactivated") return <Navigate to="/login?auth_error=account-deactivated" replace />;

  if (loading || checking || checkedLocation !== locationToken) return <div className="page-loading">Checking your session...</div>;

  if (!session || !sessionVerified) return <Navigate to="/login" replace />;

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={`/${role}`} replace />;
  }

  return children;
}
