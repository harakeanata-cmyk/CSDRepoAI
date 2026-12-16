import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Upload,
  FileText,
  Search as SearchIcon,
  User,
  Users,
  ScanLine,
  ClipboardCheck,
  Archive as ArchiveIcon,
  BarChart3,
  Bell,
  Target,
  ChevronDown,
  ClipboardList,
  LogOut,
  Moon,
  Palette,
  Sun,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { SDG_LIST } from "../lib/sdgList";
import {
  applyAppearance,
  getAppearanceStorageKey,
  readAppearance,
  readCustomColors,
  readIncreaseContrast,
  readThemeMode,
  saveThemeMode,
  subscribeToAppearanceChanges,
} from "../lib/appearance";
import { getAuditTrail } from "../services/research";

const NAV_ITEMS = {
  student: [
    { to: "/student", label: "Dashboard", section: "Overview", end: true, icon: LayoutDashboard },
    { to: "/student/submit", label: "Submit Research", section: "My research", icon: Upload },
    { to: "/student/my-submissions", label: "My Submissions", section: "My research", icon: FileText },
    { to: "/student/archive", label: "Research Archive", section: "Explore", icon: ArchiveIcon },
    { type: "sdg-group", key: "sdg", label: "Browse by SDG", section: "Explore", icon: Target, basePath: "/student/archive" },
    { to: "/student/search", label: "AI Search", section: "Explore", icon: SearchIcon },
  ],
  faculty: [
    { to: "/faculty", label: "Dashboard", section: "Overview", end: true, icon: LayoutDashboard },
    { to: "/faculty/archive", label: "Research Archive", section: "Explore", icon: ArchiveIcon },
    { type: "sdg-group", key: "sdg", label: "Browse by SDG", section: "Explore", icon: Target, basePath: "/faculty/archive" },
    { to: "/faculty/search", label: "AI Search", section: "Explore", icon: SearchIcon },
    { to: "/faculty/review", label: "Review & Approval", section: "Faculty tools", icon: ClipboardCheck },
    { to: "/faculty/analytics", label: "Research Analytics", section: "Faculty tools", icon: BarChart3 },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", section: "Overview", end: true, icon: LayoutDashboard },
    { to: "/admin/users", label: "User Management", section: "Administration", icon: Users },
    { to: "/admin/academic-years", label: "Academic Years", section: "Administration", icon: ClipboardList },
    { to: "/admin/ocr", label: "Document Digitization", section: "Repository", icon: ScanLine },
    { to: "/admin/review", label: "Review & Approval", section: "Repository", icon: ClipboardCheck },
    { to: "/admin/archive", label: "Research Archive", section: "Repository", icon: ArchiveIcon },
    { to: "/admin/search", label: "AI Search", section: "Repository", icon: SearchIcon },
    { to: "/admin/analytics", label: "Research Analytics", section: "Repository", icon: BarChart3 },
  ],
};

const ROLE_LABEL = {
  student: "Student Portal",
  faculty: "Faculty Portal",
  admin: "Administrator",
};

export default function Layout({ children }) {
  const { profile, role, user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = useState({});
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const sdgSubnavRef = useRef(null);
  const sdgScrollStorageKey = `csdrepoai-sdg-scroll:${role || "default"}`;
  const sdgSubnavScrollTop = useRef(Number(sessionStorage.getItem(sdgScrollStorageKey)) || 0);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [seenNotificationIds, setSeenNotificationIds] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const notificationsOpenRef = useRef(false);
  const notificationStorageKey = profile?.id ? `csdrepoai-notifications-seen:${profile.id}` : null;
  const themeKey = getAppearanceStorageKey(profile?.id);
  const items = NAV_ITEMS[role] || [];

  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileSidebarOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileSidebarOpen]);
  const accountEmail = profile?.email || user?.email || "No email available";
  const profileName = [profile?.first_name, profile?.middle_name, profile?.last_name, profile?.suffix]
    .filter(Boolean)
    .join(" ")
    .trim() || (profile?.full_name && !profile.full_name.includes("@") ? profile.full_name : role === "admin" ? "Admin" : "Account");
  const initials = (profileName || "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Keep the SDG list available while browsing filtered archive routes.
  useEffect(() => {
    if (location.search.includes("sdg=")) {
      setOpenGroups((groups) => ({ ...groups, sdg: true }));
    }
  }, [location.pathname, location.search]);

  // Route changes can recreate the subnav. Restore its scroll position after
  // React commits the selected SDG route so the list does not jump to the top.
  useLayoutEffect(() => {
    if (sdgSubnavRef.current) {
      sdgSubnavRef.current.scrollTop = sdgSubnavScrollTop.current;
    }
  }, [location.pathname, location.search, openGroups.sdg]);

  useEffect(() => {
    const applySavedAppearance = () => {
      const isDark = applyAppearance(
        readAppearance(themeKey),
        readCustomColors(themeKey),
        readThemeMode(themeKey),
        readIncreaseContrast(themeKey)
      );
      setIsDarkMode(isDark);
    };
    applySavedAppearance();

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateForSystemPreference = () => {
      if (readThemeMode(themeKey) === "system") applySavedAppearance();
    };
    const updateForStoredPreference = (event) => {
      if (
        event.key === themeKey ||
        event.key === `${themeKey}:custom-colors` ||
        event.key === `${themeKey}:mode` ||
        event.key === `${themeKey}:contrast` ||
        event.key === null
      ) {
        applySavedAppearance();
      }
    };

    mediaQuery.addEventListener("change", updateForSystemPreference);
    window.addEventListener("storage", updateForStoredPreference);
    const unsubscribe = subscribeToAppearanceChanges(() => {
      setIsDarkMode(document.documentElement.dataset.theme === "dark");
    });
    return () => {
      mediaQuery.removeEventListener("change", updateForSystemPreference);
      window.removeEventListener("storage", updateForStoredPreference);
      unsubscribe();
    };
  }, [themeKey]);

  function toggleNightMode() {
    const nextMode = isDarkMode ? "light" : "dark";
    setIsDarkMode(saveThemeMode(themeKey, nextMode));
  }

  async function handleSignOut() {
    try {
      await signOut();
    } finally {
      setLogoutPending(false);
      navigate("/login");
    }
  }

  useEffect(() => {
    let mounted = true;
    let firstRefresh = true;
    setNotifications([]);

    if (!notificationStorageKey) {
      setSeenNotificationIds([]);
      return () => {
        mounted = false;
      };
    }

    try {
      const savedIds = JSON.parse(localStorage.getItem(notificationStorageKey) || "[]");
      setSeenNotificationIds(Array.isArray(savedIds) ? savedIds : []);
    } catch {
      setSeenNotificationIds([]);
    }

    async function refreshNotifications() {
      if (firstRefresh) setNotificationsLoading(true);
      try {
        const entries = await getAuditTrail({ limit: 6 });
        if (!mounted) return;
        const latestEntries = entries || [];
        setNotifications(latestEntries);
        if (notificationsOpenRef.current) {
          markNotificationsSeen(latestEntries, notificationStorageKey);
        }
      } catch {
        if (mounted) setNotifications([]);
      } finally {
        if (mounted && firstRefresh) {
          setNotificationsLoading(false);
          firstRefresh = false;
        }
      }
    }

    refreshNotifications();
    const refreshTimer = setInterval(refreshNotifications, 30_000);

    return () => {
      mounted = false;
      clearInterval(refreshTimer);
    };
  }, [notificationStorageKey]);

  function markNotificationsSeen(entries, storageKey = notificationStorageKey) {
    if (!storageKey) return;

    let savedIds = [];
    try {
      const parsedIds = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(parsedIds)) savedIds = parsedIds;
    } catch {
      savedIds = [];
    }

    const newIds = (entries || []).map((entry) => String(entry.id));
    const nextIds = [...new Set([...savedIds, ...newIds])].slice(-200);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextIds));
    } catch {
      // Keep the current session's seen state if browser storage is unavailable.
    }
    setSeenNotificationIds(nextIds);
  }

  function toggleNotifications() {
    const nextOpen = !notificationsOpen;
    notificationsOpenRef.current = nextOpen;
    setNotificationsOpen(nextOpen);
    if (nextOpen) markNotificationsSeen(notifications);
  }

  function formatNotificationAction(action) {
    if (action === "paper_published") return "Research paper published";
    return String(action || "activity").replaceAll("_", " ");
  }

  function formatNotificationTime(createdAt) {
    if (!createdAt) return "Recently";
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(createdAt));
  }

  const unreadNotificationCount = notifications.filter(
    (entry) => !seenNotificationIds.includes(String(entry.id))
  ).length;
  const displayedNotificationCount = unreadNotificationCount || notifications.length;

  return (
    <div className="app-shell">
      <div className="mobile-app-bar">
        <div className="mobile-app-brand">
          <img src="/csd-ndmu-logo.png" alt="" width="34" height="34" />
          <span>CSDRepoAI</span>
        </div>
        <div className="portal-topbar-actions mobile-header-actions">
          <button type="button" className="portal-icon-button portal-theme-button" onClick={toggleNightMode} aria-label={`Switch to ${isDarkMode ? "light" : "night"} mode`} title={`Switch to ${isDarkMode ? "light" : "night"} mode`}>
            {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <NavLink to={`/${role}/settings`} className="portal-icon-button" aria-label="Appearance settings" title="Appearance settings"><Palette size={17} /></NavLink>
          <div className="portal-profile-menu-wrap">
            <button type="button" className="portal-profile-button" onClick={() => setProfileMenuOpen((open) => !open)} aria-label={`Account: ${profileName}`} aria-expanded={profileMenuOpen} aria-haspopup="menu">
              <span className="portal-profile-avatar">{initials}</span><span className="portal-profile-name">{profileName}</span>
            </button>
            {profileMenuOpen && (
              <div className="portal-profile-menu" role="menu">
                <strong>{profileName}</strong><span className="portal-profile-email">{accountEmail}</span>
                <NavLink to={`/${role}/profile`} className="portal-profile-edit" role="menuitem" onClick={() => setProfileMenuOpen(false)}><User size={14} /> Edit profile</NavLink>
                <button type="button" className="portal-profile-logout" role="menuitem" onClick={() => { setProfileMenuOpen(false); setLogoutPending(true); }}><LogOut size={14} /> Log out</button>
              </div>
            )}
          </div>
          <div className="portal-notification-wrap">
            <button type="button" className="portal-icon-button" aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} new updates` : notifications.length ? ", recent updates already viewed" : ""}`} title="Notifications" aria-expanded={notificationsOpen} onClick={toggleNotifications}><Bell size={17} />{notifications.length > 0 && <span className={`portal-notification-count${unreadNotificationCount === 0 ? " is-seen" : ""}`}>{displayedNotificationCount > 99 ? "99+" : displayedNotificationCount}</span>}</button>
            {notificationsOpen && (
              <div className="portal-notification-menu" role="dialog" aria-label="Recent repository activity">
                <div className="portal-notification-heading"><div><strong>Notifications</strong><span>Recent repository activity</span></div></div>
                {notificationsLoading ? <div className="portal-notification-empty">Loading activity...</div> : notifications.length === 0 ? <div className="portal-notification-empty">No recent activity.</div> : notifications.map((entry) => <div className="portal-notification-item" key={entry.id}><span className="portal-notification-item-dot" /><div><strong>{formatNotificationAction(entry.action)}</strong><span>{entry.paperTitle}</span><small>{entry.actorName} · {formatNotificationTime(entry.created_at)}</small></div></div>)}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          className="mobile-app-menu-button"
          aria-label={mobileSidebarOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileSidebarOpen}
          aria-controls="primary-sidebar"
          onClick={() => setMobileSidebarOpen((open) => !open)}
        >
          {mobileSidebarOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      <button
        type="button"
        className={`mobile-sidebar-backdrop${mobileSidebarOpen ? " open" : ""}`}
        aria-label="Close navigation menu"
        tabIndex={mobileSidebarOpen ? 0 : -1}
        onClick={() => setMobileSidebarOpen(false)}
      />
      <aside id="primary-sidebar" className={`sidebar${mobileSidebarOpen ? " mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-identity">
            <img src="/csd-ndmu-logo.png" alt="Notre Dame of Marbel University Computer Studies Department logo" className="sidebar-logo" width="34" height="34" />
            <div>
              <div className="sidebar-title">CSDRepoAI</div>
              <div className="sidebar-subtitle">Research repository</div>
            </div>
          </div>
          <span className="sidebar-role-badge">{ROLE_LABEL[role]}</span>
        </div>

        <nav className="sidebar-nav" aria-label={`${ROLE_LABEL[role]} navigation`}>
          {items.map((item, index) => {
            const showSection = item.section && item.section !== items[index - 1]?.section;
            const sectionLabel = showSection ? <div className="sidebar-section-label">{item.section}</div> : null;
            if (item.type === "sdg-group") {
              const Icon = item.icon;
              const activeSdg = location.pathname.startsWith(item.basePath) && location.search.includes("sdg=");
              const isOpen = Boolean(openGroups[item.key] || activeSdg);
              return (
                <Fragment key={item.key}>
                  {sectionLabel}
                  <div className="sidebar-group">
                  <button
                    type="button"
                    className={`sidebar-link sidebar-group-toggle${activeSdg ? " active" : ""}`}
                    onClick={() => setOpenGroups((g) => ({ ...g, [item.key]: !g[item.key] }))}
                    aria-expanded={isOpen}
                  >
                    <Icon size={16} />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    <ChevronDown
                      size={14}
                      style={{
                        transform: isOpen ? "rotate(180deg)" : "none",
                        transition: "transform 0.15s ease",
                      }}
                    />
                  </button>
                  {isOpen && (
                    <div
                      className="sidebar-subnav"
                      ref={sdgSubnavRef}
                      onScroll={(event) => {
                        const scrollTop = event.currentTarget.scrollTop;
                        sdgSubnavScrollTop.current = scrollTop;
                        sessionStorage.setItem(sdgScrollStorageKey, String(scrollTop));
                      }}
                    >
                      {SDG_LIST.map((sdg) => (
                        <NavLink
                          key={sdg.id}
                          to={`${item.basePath}?sdg=${sdg.id}`}
                          className={({ isActive }) => {
                            const active =
                              location.pathname === item.basePath &&
                              location.search === `?sdg=${sdg.id}`;
                            return `sidebar-sublink${active ? " active" : ""}`;
                          }}
                        >
                          <span className="sidebar-sublink-num">{sdg.id}</span>
                          {sdg.title}
                        </NavLink>
                      ))}
                    </div>
                  )}
                  </div>
                </Fragment>
              );
            }

            const Icon = item.icon;
            return (
              <Fragment key={item.to}>
                {sectionLabel}
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
                >
                  <Icon size={16} />
                  {item.label}
                </NavLink>
              </Fragment>
            );
          })}
        </nav>

        <div className="portal-topbar-actions sidebar-account-actions">
          <button
            type="button"
            className="portal-icon-button portal-theme-button"
            onClick={toggleNightMode}
            aria-label={`Switch to ${isDarkMode ? "light" : "night"} mode`}
            title={`Switch to ${isDarkMode ? "light" : "night"} mode`}
          >
            {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <NavLink to={`/${role}/settings`} className="portal-icon-button" aria-label="Appearance settings" title="Appearance settings">
            <Palette size={17} />
          </NavLink>
          <div className="portal-profile-menu-wrap">
            <button type="button" className="portal-profile-button" onClick={() => setProfileMenuOpen((open) => !open)} aria-label={`Account: ${profileName}`} aria-expanded={profileMenuOpen} aria-haspopup="menu">
              <span className="portal-profile-avatar">{initials}</span><span className="portal-profile-name">{profileName}</span><ChevronDown size={14} />
            </button>
            {profileMenuOpen && (
              <div className="portal-profile-menu" role="menu">
                <strong>{profileName}</strong>
                <span className="portal-profile-email">{accountEmail}</span>
                <NavLink to={`/${role}/profile`} className="portal-profile-edit" role="menuitem" onClick={() => setProfileMenuOpen(false)}><User size={14} /> Edit profile</NavLink>
                <button type="button" className="portal-profile-logout" role="menuitem" onClick={() => { setProfileMenuOpen(false); setLogoutPending(true); }}><LogOut size={14} /> Log out</button>
              </div>
            )}
          </div>
          <div className="portal-notification-wrap">
            <button type="button" className="portal-icon-button" aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} new updates` : notifications.length ? ", recent updates already viewed" : ""}`} title="Notifications" aria-expanded={notificationsOpen} onClick={toggleNotifications}><Bell size={17} />{notifications.length > 0 && <span className={`portal-notification-count${unreadNotificationCount === 0 ? " is-seen" : ""}`}>{displayedNotificationCount > 99 ? "99+" : displayedNotificationCount}</span>}</button>
            {notificationsOpen && (
              <div className="portal-notification-menu" role="dialog" aria-label="Recent repository activity">
                <div className="portal-notification-heading"><div><strong>Notifications</strong><span>Recent repository activity</span></div></div>
                {notificationsLoading ? <div className="portal-notification-empty">Loading activity...</div> : notifications.length === 0 ? <div className="portal-notification-empty">No recent activity.</div> : notifications.map((entry) => <div className="portal-notification-item" key={entry.id}><span className="portal-notification-item-dot" /><div><strong>{formatNotificationAction(entry.action)}</strong><span>{entry.paperTitle}</span><small>{entry.actorName} Ã‚Â· {formatNotificationTime(entry.created_at)}</small></div></div>)}
              </div>
            )}
          </div>
        </div>



      </aside>
      <main className="app-main">
        {children}
      </main>
      {logoutPending && (
        <div className="logout-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLogoutPending(false); }}>
          <div className="logout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="topbar-logout-title">
            <div className="logout-dialog-icon"><LogOut size={18} /></div>
            <div>
              <h2 id="topbar-logout-title">Are you sure you want to log out?</h2>
              <p>Your current session will be ended.</p>
            </div>
            <div className="logout-dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setLogoutPending(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleSignOut}>Yes, log out</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

