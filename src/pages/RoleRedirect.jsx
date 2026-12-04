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

  useEffect(() => {
    if (loading || !session?.user || !isUnregisteredAccount || rejectionStarted.current) return;

    rejectionStarted.current = true;
    setRejectingUnregisteredAccount(true);
    async function rejectUnregisteredAccount() {
      await signOut();
      navigate("/login?auth_error=google-unregistered", { replace: true });
    }

    rejectUnregisteredAccount();
  }, [isUnregisteredAccount, loading, navigate, session, signOut]);

  if (loading) return <div style={{ padding: 40 }}>Loading...</div>;

  if (rejectingUnregisteredAccount || (session?.user && isUnregisteredAccount)) {
    return <div style={{ padding: 40 }}>Checking account...</div>;
  }

  const resolvedRole = profile?.role || role;
  if (!resolvedRole) return <Navigate to="/login" replace />;
  return <Navigate to={`/${resolvedRole}`} replace />;
}
