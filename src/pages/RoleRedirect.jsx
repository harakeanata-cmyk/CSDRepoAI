import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isUnregisteredGoogleIdentity } from "../lib/authSession";

export default function RoleRedirect() {
  const { role, loading, profile, session, hasRegisteredProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const rejectionStarted = useRef(false);
  const [rejectingUnregisteredAccount, setRejectingUnregisteredAccount] = useState(false);
  const isUnregisteredAccount = hasRegisteredProfile === false || isUnregisteredGoogleIdentity(session?.user, hasRegisteredProfile);
  const isDeactivatedAccount = hasRegisteredProfile === true && profile?.is_active === false;
  const rejectionReason = isUnregisteredAccount ? "google-unregistered" : isDeactivatedAccount ? "account-deactivated" : null;

  useEffect(() => {
    if (loading || !session?.user || !rejectionReason || rejectionStarted.current) return;

    rejectionStarted.current = true;
    setRejectingUnregisteredAccount(true);
    async function rejectUnregisteredAccount() {
      await signOut();
      navigate(`/login?auth_error=${rejectionReason}`, { replace: true });
    }

    rejectUnregisteredAccount();
  }, [rejectionReason, loading, navigate, session, signOut]);

  if (loading) return <div style={{ padding: 40 }}>Loading...</div>;

  if (rejectingUnregisteredAccount || (session?.user && rejectionReason)) {
    return <div style={{ padding: 40 }}>Checking account...</div>;
  }

  const resolvedRole = profile?.role || role;
  if (!resolvedRole) return <Navigate to="/login" replace />;
  return <Navigate to={`/${resolvedRole}`} replace />;
}
