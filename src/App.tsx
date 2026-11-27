import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import {
  addCloudHostel,
  addCloudNotice,
  isMessAdmin,
  loadCloudHostels,
  removeCloudNotice,
  saveMenuItem,
  saveTiming,
  signInAdmin,
  signOutAdmin,
  uploadWeeklyMenu,
  type CloudHostel,
  type Notice,
} from "./lib/cloud";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Coffee,
  ImagePlus,
  MapPin,
  Moon,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
  Utensils,
  X,
} from "lucide-react";

type MealKey = "breakfast" | "lunch" | "snacks" | "dinner";
type ScheduleKind = "normal" | "holiday";
type TabKey = "today" | "weekly" | "timings" | "updates";

type MenuDay = Record<MealKey, string>;
type TimeSlot = { key: MealKey; label: string; start: string; end: string };
type Hostel = CloudHostel & { menuImage: Blob | null };
type AppData = { hostels: Hostel[]; activeHostelId: string };

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MEALS: { key: MealKey; label: string; icon: typeof Coffee; hint: string }[] = [
  { key: "breakfast", label: "Breakfast", icon: Coffee, hint: "Start your day right" },
  { key: "lunch", label: "Lunch", icon: Utensils, hint: "Midday meal" },
  { key: "snacks", label: "Evening snacks", icon: Sparkles, hint: "A little break" },
  { key: "dinner", label: "Dinner", icon: Moon, hint: "End the day well" },
];

const defaultSlots = (): TimeSlot[] => [
  { key: "breakfast", label: "Breakfast", start: "07:30", end: "09:00" },
  { key: "lunch", label: "Lunch", start: "12:30", end: "14:00" },
  { key: "snacks", label: "Evening snacks", start: "16:30", end: "17:30" },
  { key: "dinner", label: "Dinner", start: "19:30", end: "21:00" },
];

const emptyDay = (): MenuDay => ({ breakfast: "", lunch: "", snacks: "", dinner: "" });

function makeDefaultData(): AppData {
  const menuByDay = Object.fromEntries(DAYS.map((day) => [day, emptyDay()])) as Record<string, MenuDay>;
  return {
    activeHostelId: "main-hostel",
    hostels: [{
      id: "main-hostel",
      name: "Main Hostel",
      menuImage: null,
      menuImageUrl: null,
      menuImageName: "",
      menuByDay,
      timings: { normal: defaultSlots(), holiday: defaultSlots().map((slot) => ({ ...slot, start: slot.key === "breakfast" ? "08:00" : slot.key === "lunch" ? "13:00" : slot.key === "snacks" ? "17:00" : "20:00", end: slot.key === "breakfast" ? "09:30" : slot.key === "lunch" ? "14:30" : slot.key === "snacks" ? "18:00" : "21:30" })) },
      notices: [],
    }],
  };
}

const DB_NAME = "messmate-local";
const DB_STORE = "app-data";
const DB_KEY = "hostel-mess-state";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local database"));
  });
}

async function readSavedData(): Promise<AppData | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).get(DB_KEY);
    request.onsuccess = () => resolve((request.result as AppData | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("Could not read saved data"));
    request.transaction?.addEventListener("complete", () => db.close());
  });
}

async function saveData(data: AppData): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(DB_STORE, "readwrite");
    transaction.objectStore(DB_STORE).put(data, DB_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Could not save data")); };
  });
}

function formatTime(value: string): string {
  if (!value) return "—";
  const [hoursText, minutes] = value.split(":");
  const hours = Number(hoursText);
  if (!Number.isFinite(hours)) return value;
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return minutes ? `${displayHour}:${minutes} ${suffix}` : `${displayHour} ${suffix}`;
}

function getDayName(date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(date);
}

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function App() {
  const [data, setData] = useState<AppData>(makeDefaultData);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<TabKey>("today");
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [adminAllowed, setAdminAllowed] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudError, setCloudError] = useState("");
  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>("normal");
  const [selectedDay, setSelectedDay] = useState(getDayName());
  const [imageUrl, setImageUrl] = useState("");
  const [hostelNameDraft, setHostelNameDraft] = useState("");
  const [showAddHostel, setShowAddHostel] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const fileInput = useRef<HTMLInputElement>(null);
  const adminMode = Boolean(isSupabaseConfigured && adminUser && adminAllowed);

  const activeHostel = data.hostels.find((hostel) => hostel.id === data.activeHostelId) ?? data.hostels[0];
  const today = getDayName();
  const todayDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  function applyCloudRows(rows: CloudHostel[]) {
    const hostels = rows.map((hostel) => ({ ...hostel, menuImage: null }));
    setData((current) => ({
      hostels,
      activeHostelId: hostels.some((hostel) => hostel.id === current.activeHostelId)
        ? current.activeHostelId
        : (hostels[0]?.id ?? ""),
    }));
  }

  useEffect(() => {
    let cancelled = false;
    async function loadInitialData() {
      try {
        if (isSupabaseConfigured) {
          const rows = await loadCloudHostels();
          if (!cancelled) {
            applyCloudRows(rows);
            setSaveState("saved");
          }
        } else {
          const saved = await readSavedData();
          if (!cancelled && saved?.hostels?.length) {
            const legacy = saved.hostels as unknown as Array<Omit<Hostel, "notices"> & { notices: Array<Notice | string> }>;
            const normalized: AppData = {
              ...saved,
              hostels: legacy.map((hostel) => ({
                ...hostel,
                menuImageUrl: hostel.menuImageUrl ?? null,
                notices: (hostel.notices ?? []).map((notice, index) =>
                  typeof notice === "string" ? { id: `local-${index}-${notice.slice(0, 10)}`, message: notice } : notice
                ),
              })),
            };
            setData({
              ...normalized,
              activeHostelId: normalized.hostels.some((hostel) => hostel.id === normalized.activeHostelId)
                ? normalized.activeHostelId
                : normalized.hostels[0].id,
            });
          }
        }
      } catch (error) {
        if (!cancelled) {
          setSaveState("error");
          setCloudError(error instanceof Error ? error.message : "Could not load mess data.");
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void loadInitialData();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setAdminUser(user);
      setAdminAllowed(false);
      if (user) {
        window.setTimeout(() => {
          void isMessAdmin(user.id)
            .then((allowed) => {
              setAdminAllowed(allowed);
              if (!allowed) setLoginError("This account is not on the mess admin list.");
            })
            .catch((error: unknown) => setLoginError(error instanceof Error ? error.message : "Could not verify admin access."));
        }, 0);
      }
    });
    return () => authListener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!loaded || isSupabaseConfigured || data.hostels.length === 0) return;
    setSaveState("saving");
    const timeout = window.setTimeout(() => {
      saveData(data).then(() => setSaveState("saved")).catch(() => setSaveState("error"));
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [data, loaded]);

  useEffect(() => {
    const client = supabase;
    if (!client || !loaded) return;
    const reload = () => {
      void loadCloudHostels()
        .then(applyCloudRows)
        .catch((error: unknown) => setCloudError(error instanceof Error ? error.message : "Live update failed."));
    };
    const channel = client
      .channel("messmate-live-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "hostels" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "weekly_menus" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "menu_items" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "mess_timings" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "notices" }, reload)
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [loaded]);

  useEffect(() => {
    if (!activeHostel) {
      setImageUrl("");
      return;
    }
    if (activeHostel.menuImageUrl) {
      setImageUrl(activeHostel.menuImageUrl);
      return;
    }
    if (!activeHostel.menuImage) {
      setImageUrl("");
      return;
    }
    const url = URL.createObjectURL(activeHostel.menuImage);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [activeHostel?.menuImage, activeHostel?.menuImageUrl]);

  const selectedMenu = activeHostel?.menuByDay?.[selectedDay] ?? emptyDay();
  const todayMenu = activeHostel?.menuByDay?.[today] ?? emptyDay();
  const currentSlots = activeHostel?.timings?.[scheduleKind] ?? defaultSlots();
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const servingNow = currentSlots.find((slot) => nowMinutes >= minutesOf(slot.start) && nowMinutes <= minutesOf(slot.end));
  const nextMeal = currentSlots.find((slot) => minutesOf(slot.start) > nowMinutes);


  function updateActiveHostel(updater: (hostel: Hostel) => Hostel) {
    setData((current) => ({
      ...current,
      hostels: current.hostels.map((hostel) => hostel.id === current.activeHostelId ? updater(hostel) : hostel),
    }));
  }

  function updateMenu(day: string, meal: MealKey, value: string) {
    updateActiveHostel((hostel) => ({
      ...hostel,
      menuByDay: { ...hostel.menuByDay, [day]: { ...(hostel.menuByDay[day] ?? emptyDay()), [meal]: value } },
    }));
  }

  async function persistMenuItem(day: string, meal: MealKey, value: string) {
    if (!isSupabaseConfigured || !activeHostel) return;
    setSaveState("saving");
    try {
      await saveMenuItem(activeHostel.id, day, meal, value);
      setSaveState("saved");
      setCloudError("");
    } catch (error) {
      setSaveState("error");
      setCloudError(error instanceof Error ? error.message : "Menu item could not be saved.");
    }
  }

  function updateTime(meal: MealKey, field: "start" | "end", value: string) {
    updateActiveHostel((hostel) => ({
      ...hostel,
      timings: {
        ...hostel.timings,
        [scheduleKind]: hostel.timings[scheduleKind].map((slot) => slot.key === meal ? { ...slot, [field]: value } : slot),
      },
    }));
    if (isSupabaseConfigured && activeHostel) {
      const slot = activeHostel.timings[scheduleKind].find((item) => item.key === meal);
      if (slot) {
        const start = field === "start" ? value : slot.start;
        const end = field === "end" ? value : slot.end;
        if (start && end && start < end) {
          setSaveState("saving");
          void saveTiming(activeHostel.id, scheduleKind, meal, start, end)
            .then(() => setSaveState("saved"))
            .catch((error: unknown) => {
              setSaveState("error");
              setCloudError(error instanceof Error ? error.message : "Mess timing could not be saved.");
            });
        }
      }
    }
  }

  async function handleImageUpload(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      window.alert("Please choose an image file (JPG, PNG or WEBP).");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      window.alert("Please choose an image smaller than 12 MB.");
      return;
    }
    try {
      const unchangedImage = new Blob([await file.arrayBuffer()], { type: file.type });
      let remoteUrl: string | null = null;
      if (isSupabaseConfigured && activeHostel) {
        setSaveState("saving");
        remoteUrl = await uploadWeeklyMenu(activeHostel.id, file);
      }
      updateActiveHostel((hostel) => ({
        ...hostel,
        menuImage: unchangedImage,
        menuImageUrl: remoteUrl ?? hostel.menuImageUrl,
        menuImageName: file.name,
      }));
      setSaveState("saved");
      setCloudError("");
      setTab("weekly");
    } catch (error) {
      setSaveState("error");
      setCloudError(error instanceof Error ? error.message : "The menu image could not be uploaded.");
    }
  }

  async function addNotice() {
    const message = noticeDraft.trim();
    if (!message || !activeHostel) return;
    try {
      let notice: Notice;
      if (isSupabaseConfigured) {
        notice = await addCloudNotice(activeHostel.id, message);
      } else {
        notice = { id: `local-${Date.now()}`, message };
      }
      updateActiveHostel((hostel) => ({ ...hostel, notices: [notice, ...hostel.notices] }));
      setNoticeDraft("");
      setSaveState("saved");
    } catch (error) {
      setSaveState("error");
      setCloudError(error instanceof Error ? error.message : "Announcement could not be posted.");
    }
  }

  async function removeNotice(notice: Notice) {
    try {
      if (isSupabaseConfigured) await removeCloudNotice(notice.id);
      updateActiveHostel((hostel) => ({ ...hostel, notices: hostel.notices.filter((item) => item.id !== notice.id) }));
      setSaveState("saved");
    } catch (error) {
      setSaveState("error");
      setCloudError(error instanceof Error ? error.message : "Announcement could not be removed.");
    }
  }

  async function addHostel() {
    const name = hostelNameDraft.trim();
    if (!name) return;
    try {
      if (isSupabaseConfigured) {
        setSaveState("saving");
        const created = await addCloudHostel(name);
        const rows = await loadCloudHostels();
        applyCloudRows(rows);
        setData((current) => ({ ...current, activeHostelId: created.id }));
      } else {
        const menuByDay = Object.fromEntries(DAYS.map((day) => [day, emptyDay()])) as Record<string, MenuDay>;
        const newHostel: Hostel = {
          id: `hostel-${Date.now()}`,
          name,
          menuImage: null,
          menuImageUrl: null,
          menuImageName: "",
          menuByDay,
          timings: { normal: defaultSlots(), holiday: defaultSlots() },
          notices: [],
        };
        setData((current) => ({ hostels: [...current.hostels, newHostel], activeHostelId: newHostel.id }));
      }
      setSaveState("saved");
      setCloudError("");
      setHostelNameDraft("");
      setShowAddHostel(false);
      setTab("today");
    } catch (error) {
      setSaveState("error");
      setCloudError(error instanceof Error ? error.message : "Hostel could not be added.");
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setLoginError("");
    try {
      const { data: authData, error } = await signInAdmin(loginEmail.trim(), loginPassword);
      if (error) throw error;
      if (!authData.user || !(await isMessAdmin(authData.user.id))) {
        await signOutAdmin();
        throw new Error("This account is not authorized as a mess admin. Ask the project owner to grant admin access.");
      }
      setAdminUser(authData.user);
      setAdminAllowed(true);
      setShowLogin(false);
      setLoginPassword("");
      setLoginError("");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign-in failed. Check your email and password.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await signOutAdmin();
    } finally {
      setAdminUser(null);
      setAdminAllowed(false);
    }
  }

  const navItems: { id: TabKey; label: string; icon: typeof CalendarDays }[] = [
    { id: "today", label: "Today", icon: Sun },
    { id: "weekly", label: "Weekly menu", icon: CalendarDays },
    { id: "timings", label: "Mess timings", icon: Clock3 },
    { id: "updates", label: "Notices", icon: Bell },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setTab("today"); }}>
          <span className="brand-mark"><Utensils size={19} strokeWidth={2.5} /></span>
          <span className="brand-copy"><strong>messmate</strong><small>HOSTEL MESS, MADE EASY</small></span>
        </a>
        <div className="topbar-actions">
          <label className="hostel-select-wrap" aria-label="Choose hostel">
            <MapPin size={15} />
            <select value={data.activeHostelId} onChange={(event) => setData((current) => ({ ...current, activeHostelId: event.target.value }))}>
              {data.hostels.map((hostel) => <option key={hostel.id} value={hostel.id}>{hostel.name}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          {adminMode ? (
            <button className="admin-toggle active" onClick={() => void handleLogout()}><ShieldCheck size={16} /> Exit admin</button>
          ) : (
            <button className="admin-toggle" onClick={() => { setShowLogin((value) => !value); setLoginError(""); }}><ShieldCheck size={16} /> Admin login</button>
          )}
        </div>
      </header>

      <div className="page-layout">
        <aside className="sidebar">
          <div className="sidebar-label">YOUR MESS</div>
          <nav className="side-nav" aria-label="Main navigation">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`nav-link ${tab === id ? "selected" : ""}`} onClick={() => setTab(id)}>
                <Icon size={18} strokeWidth={2} /><span>{label}</span>{id === "updates" && activeHostel?.notices.length ? <i className="nav-dot" /> : null}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-tip">
              <span className="tip-icon"><Sparkles size={16} /></span>
              <strong>Stay in the loop</strong>
              <p>Check here before heading to the mess. Timings and menus can change.</p>
            </div>
            <div className="save-indicator"><span className={`save-dot ${saveState}`} />{saveState === "saving" ? (isSupabaseConfigured ? "Syncing changes…" : "Saving changes…") : saveState === "error" ? "Save unavailable" : (isSupabaseConfigured ? "Synced to all devices" : "Saved on this device")}</div>
          </div>
        </aside>

        <main className="main-content">
          <div className="mobile-title-row">
            <span className="eyebrow">{activeHostel?.name ?? "Your hostel"}</span>
            <span className="date-text">{todayDate}</span>
          </div>

          {!isSupabaseConfigured && (
            <div className="backend-status warning">
              <AlertCircle size={16} />
              <span><strong>Preview mode:</strong> shared cloud data is not connected yet. Configure Supabase before inviting students.</span>
            </div>
          )}
          {isSupabaseConfigured && (
            <div className="backend-status connected">
              <Check size={15} />
              <span><strong>Live mess data connected</strong> · changes sync across students' devices</span>
            </div>
          )}
          {cloudError && (
            <div className="backend-status warning">
              <AlertCircle size={16} /><span>{cloudError}</span>
              <button onClick={() => setCloudError("")} aria-label="Dismiss error"><X size={14} /></button>
            </div>
          )}
          {adminMode && (
            <div className="admin-banner">
              <div className="admin-banner-icon"><ShieldCheck size={18} /></div>
              <div><strong>Authorized mess admin</strong><span>Changes are saved to the shared hostel database and shown to students.</span></div>
              <button onClick={() => void handleLogout()} aria-label="Sign out of admin"><X size={17} /></button>
            </div>
          )}
          {showLogin && !adminMode && (
            <section className="login-panel">
              <div className="login-copy"><span className="eyebrow">MESS MANAGEMENT</span><h3>Admin <em>sign in.</em></h3><p>Only accounts added to the mess admin list can publish updates.</p></div>
              {isSupabaseConfigured ? (
                <form onSubmit={(event) => void handleLogin(event)} className="login-form">
                  <input type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} placeholder="Admin email" autoComplete="username" required />
                  <input type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} placeholder="Password" autoComplete="current-password" required />
                  <button className="primary-button" type="submit" disabled={authLoading}>{authLoading ? "Signing in…" : "Sign in"} <ArrowRight size={15} /></button>
                  {loginError && <span className="login-error">{loginError}</span>}
                </form>
              ) : (
                <div className="login-unavailable"><AlertCircle size={17} /><span>Admin sign-in will work after the Supabase project is connected and the first admin account is created.</span></div>
              )}
              <button className="login-close" onClick={() => setShowLogin(false)} aria-label="Close admin login"><X size={17} /></button>
            </section>
          )}

          {tab === "today" && (
            <>
              <section className="welcome-row">
                <div>
                  <div className="eyebrow">{todayDate.toUpperCase()} <span className="eyebrow-dot">•</span> {activeHostel?.name.toUpperCase()}</div>
                  <h1>Good food.<br /><em>Zero guesswork.</em></h1>
                  <p className="welcome-copy">Your mess menu, serving hours and important updates — all in one place.</p>
                </div>
                <div className="welcome-art" aria-hidden="true">
                  <div className="art-sun" />
                  <div className="art-plate"><div className="art-food"><span /><span /><span /><i /></div></div>
                  <span className="art-leaf leaf-one">✳</span><span className="art-leaf leaf-two">✦</span>
                  <div className="art-caption">made fresh<br />for your day</div>
                </div>
              </section>

              <section className="status-strip">
                <div className="status-icon"><Clock3 size={19} /></div>
                <div className="status-main">
                  <span className="mini-label">MESS STATUS</span>
                  <strong>{servingNow ? `${servingNow.label} is being served` : nextMeal ? `Next up: ${nextMeal.label}` : "Today's servings have ended"}</strong>
                  <span>{servingNow ? `Serving until ${formatTime(servingNow.end)}` : nextMeal ? `Starts at ${formatTime(nextMeal.start)}` : "See you tomorrow. Check holiday timings when applicable."}</span>
                </div>
                <div className={`status-pill ${servingNow ? "open" : "closed"}`}><span />{servingNow ? "SERVING NOW" : "NOT SERVING"}</div>
              </section>

              <div className="section-heading">
                <div><span className="eyebrow">ON THE MENU</span><h2>Today's plate</h2></div>
                <button className="text-link" onClick={() => { setSelectedDay(today); setTab("weekly"); }}>Full weekly menu <ArrowRight size={16} /></button>
              </div>
              <section className="meal-grid">
                {MEALS.map(({ key, label, icon: Icon, hint }) => {
                  const slot = currentSlots.find((item) => item.key === key);
                  const isCurrent = servingNow?.key === key;
                  return (
                    <article className={`meal-card ${isCurrent ? "meal-current" : ""}`} key={key}>
                      <div className="meal-top"><span className="meal-icon"><Icon size={18} /></span>{isCurrent && <span className="now-tag">NOW</span>}</div>
                      <span className="meal-name">{label}</span>
                      <strong className="meal-time">{slot ? `${formatTime(slot.start)} – ${formatTime(slot.end)}` : "Timing not set"}</strong>
                      <p>{todayMenu[key] || hint}</p>
                      {todayMenu[key] ? <span className="menu-added"><Check size={12} /> Menu added</span> : <span className="menu-pending">Menu details coming soon</span>}
                    </article>
                  );
                })}
              </section>

              <div className="lower-grid">
                <section className="content-panel weekly-teaser">
                  <div className="panel-heading"><div><span className="eyebrow">PLAN AHEAD</span><h3>This week at a glance</h3></div><button className="icon-link" onClick={() => setTab("weekly")} aria-label="Open weekly menu"><ArrowRight size={18} /></button></div>
                  <div className="week-days">
                    {DAYS.map((day) => {
                      const hasMenu = Object.values(activeHostel?.menuByDay?.[day] ?? emptyDay()).some((value) => value.trim());
                      return <button key={day} className={`week-day ${day === today ? "today" : ""}`} onClick={() => { setSelectedDay(day); setTab("weekly"); }}><span>{day.slice(0, 3)}</span><i className={hasMenu ? "has-menu" : ""}>{day.slice(0, 1)}</i></button>;
                    })}
                  </div>
                  <p className="panel-note">{activeHostel?.menuImage ? "Your weekly menu poster is ready to view." : "The weekly menu will appear here once the admin uploads it."}</p>
                </section>
                <section className="content-panel next-meal-panel">
                  <div className="panel-heading"><div><span className="eyebrow">SERVING HOURS</span><h3>Know before you go</h3></div><span className="round-clock"><Clock3 size={18} /></span></div>
                  <div className="next-meal-detail"><strong>{nextMeal ? nextMeal.label : servingNow ? servingNow.label : "Today's schedule"}</strong><span>{nextMeal ? formatTime(nextMeal.start) : servingNow ? `Ends ${formatTime(servingNow.end)}` : "Check the next day's schedule"}</span></div>
                  <button className="panel-action" onClick={() => setTab("timings")}>See all mess timings <ArrowRight size={15} /></button>
                </section>
              </div>
            </>
          )}

          {tab === "weekly" && (
            <section className="page-section">
              <div className="page-heading">
                <div><span className="eyebrow">THE FOOD LINE-UP</span><h1>Weekly <em>menu.</em></h1><p>Know what’s cooking, every day of the week.</p></div>
                {adminMode && <button className="primary-button" onClick={() => fileInput.current?.click()}><ImagePlus size={17} /> Upload menu photo</button>}
              </div>
              <div className="day-tabs">
                {DAYS.map((day) => <button key={day} onClick={() => setSelectedDay(day)} className={selectedDay === day ? "active" : ""}>{day.slice(0, 3)}<span>{day === today ? "TODAY" : ""}</span></button>)}
              </div>
              <div className="weekly-layout">
                <div className="day-menu-panel">
                  <div className="day-menu-title"><div><span className="eyebrow">{selectedDay.toUpperCase()}</span><h2>What's on your plate?</h2></div><span className="day-number">{String(DAYS.indexOf(selectedDay) + 1).padStart(2, "0")}</span></div>
                  <div className="day-meals-list">
                    {MEALS.map(({ key, label, icon: Icon, hint }) => (
                      <div className="day-meal-row" key={key}>
                        <span className="day-meal-icon"><Icon size={18} /></span>
                        <div className="day-meal-content"><strong>{label}</strong>{adminMode ? <textarea value={selectedMenu[key]} onChange={(event) => updateMenu(selectedDay, key, event.target.value)} onBlur={(event) => void persistMenuItem(selectedDay, key, event.currentTarget.value)} placeholder={`Add ${label.toLowerCase()} items (e.g. poha, tea…)`} rows={2} /> : <p>{selectedMenu[key] || <span className="muted-text">{hint} · Menu details not added yet</span>}</p>}</div>
                      </div>
                    ))}
                  </div>
                  {adminMode && <div className="editor-footnote"><Save size={14} /> Menu changes save automatically on this device.</div>}
                </div>
                <aside className="menu-poster-panel">
                  <div className="poster-heading"><div><span className="eyebrow">WEEKLY NOTICEBOARD</span><h3>Menu poster</h3></div><span className="poster-icon"><CalendarDays size={17} /></span></div>
                  {imageUrl ? (
                    <>
                      <div className="poster-image-wrap"><img src={imageUrl} alt="Original weekly hostel mess menu poster" /></div>
                      <div className="poster-file"><span>{activeHostel?.menuImageName || "Weekly menu image"}</span>{adminMode && <button onClick={() => updateActiveHostel((hostel) => ({ ...hostel, menuImage: null, menuImageName: "" }))} aria-label="Remove menu image"><X size={15} /></button>}</div>
                    </>
                  ) : (
                    <div className="poster-empty">
                      <div className="poster-empty-icon"><ImagePlus size={24} /></div>
                      <strong>No menu photo yet</strong>
                      <p>The admin can upload the weekly menu image here. It will be displayed in its original quality.</p>
                      {adminMode && <button className="outline-button" onClick={() => fileInput.current?.click()}>Choose a photo <ArrowRight size={14} /></button>}
                    </div>
                  )}
                  <div className="poster-tip"><AlertCircle size={15} /><span>Menu poster is shown exactly as uploaded. The day-wise text menu can also be filled in by the admin.</span></div>
                </aside>
              </div>
            </section>
          )}

          {tab === "timings" && (
            <section className="page-section">
              <div className="page-heading">
                <div><span className="eyebrow">DON'T MISS A MEAL</span><h1>Mess <em>timings.</em></h1><p>Check the serving hours before you head out.</p></div>
                <span className="timing-hero-icon"><Clock3 size={27} /></span>
              </div>
              <div className="schedule-switch">
                <button className={scheduleKind === "normal" ? "active" : ""} onClick={() => setScheduleKind("normal")}><Sun size={16} /> Normal day</button>
                <button className={scheduleKind === "holiday" ? "active" : ""} onClick={() => setScheduleKind("holiday")}><Moon size={16} /> Holiday / Sunday</button>
              </div>
              <div className="schedule-note"><AlertCircle size={16} /><span>{scheduleKind === "normal" ? "Regular weekday serving schedule." : "Special schedule for holidays and Sundays. Select this when a holiday schedule applies."}</span></div>
              <div className="timing-list">
                {currentSlots.map((slot, index) => {
                  const meal = MEALS.find((item) => item.key === slot.key);
                  const Icon = meal?.icon ?? Clock3;
                  const isCurrent = servingNow?.key === slot.key;
                  return (
                    <article className={`timing-card ${isCurrent ? "timing-current" : ""}`} key={slot.key}>
                      <div className="timing-number">0{index + 1}</div>
                      <div className="timing-meal-icon"><Icon size={20} /></div>
                      <div className="timing-info"><strong>{slot.label}</strong><span>{isCurrent ? "Serving right now" : meal?.hint}</span></div>
                      <div className="timing-hours">{adminMode ? <><input aria-label={`${slot.label} start time`} type="time" value={slot.start} onChange={(event) => updateTime(slot.key, "start", event.target.value)} /><span>to</span><input aria-label={`${slot.label} end time`} type="time" value={slot.end} onChange={(event) => updateTime(slot.key, "end", event.target.value)} /></> : <><strong>{formatTime(slot.start)}</strong><span>to</span><strong>{formatTime(slot.end)}</strong></>}</div>
                      {isCurrent && <span className="timing-live"><i /> LIVE</span>}
                    </article>
                  );
                })}
              </div>
              {adminMode && <div className="admin-save-note"><Check size={15} /> Changes are saved automatically. Set both schedules before publishing.</div>}
              <div className="timing-foot"><div className="foot-illustration"><Coffee size={23} /></div><div><strong>A little heads-up</strong><p>Mess schedules may change on special occasions. Keep an eye on the notices for the latest updates.</p></div></div>
            </section>
          )}

          {tab === "updates" && (
            <section className="page-section">
              <div className="page-heading">
                <div><span className="eyebrow">WHAT'S HAPPENING</span><h1>Mess <em>updates.</em></h1><p>Announcements and important information from your mess team.</p></div>
                <span className="timing-hero-icon"><Bell size={27} /></span>
              </div>
              {adminMode && (
                <div className="notice-composer">
                  <label htmlFor="notice-text">Post a new announcement</label>
                  <div><input id="notice-text" value={noticeDraft} onChange={(event) => setNoticeDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addNotice(); }} placeholder="e.g. Dinner will be served 30 minutes early today…" /><button className="primary-button" onClick={addNotice} disabled={!noticeDraft.trim()}><Plus size={16} /> Post update</button></div>
                </div>
              )}
              <div className="notice-list">
                {activeHostel?.notices.length ? activeHostel.notices.map((notice) => (
                  <article className="notice-card" key={notice.id}>
                    <div className="notice-icon"><Bell size={18} /></div>
                    <div className="notice-copy"><span className="eyebrow">MESS ANNOUNCEMENT</span><p>{notice.message}</p><small>Posted by mess admin</small></div>
                    {adminMode && <button className="remove-notice" onClick={() => void removeNotice(notice)} aria-label="Delete announcement"><X size={16} /></button>}
                  </article>
                )) : (
                  <div className="empty-state"><span className="empty-state-icon"><Bell size={23} /></span><h3>All quiet for now</h3><p>There are no announcements at the moment. Check back here for holiday notices, timing changes and special updates.</p></div>
                )}
              </div>
            </section>
          )}

          {adminMode && (
            <section className="admin-tools-panel">
              <div className="admin-panel-heading"><div><span className="eyebrow">MANAGE YOUR MESS</span><h3>Quick admin tools</h3></div><span className="admin-label">LOCAL PREVIEW</span></div>
              <div className="admin-tool-actions">
                <button onClick={() => { setTab("weekly"); fileInput.current?.click(); }}><ImagePlus size={17} /><span><strong>Upload weekly menu</strong><small>Add or replace the menu poster</small></span><ArrowRight size={16} /></button>
                <button onClick={() => setTab("timings")}><Clock3 size={17} /><span><strong>Edit serving timings</strong><small>Set regular and holiday hours</small></span><ArrowRight size={16} /></button>
                <button onClick={() => setTab("updates")}><Bell size={17} /><span><strong>Post an announcement</strong><small>Share important mess updates</small></span><ArrowRight size={16} /></button>
              </div>
              <div className="hostel-management">
                <div><strong>Hostel locations</strong><span>Add a separate menu and schedule for each hostel.</span></div>
                <button className="outline-button" onClick={() => setShowAddHostel((value) => !value)}><Plus size={15} /> Add hostel</button>
              </div>
              {showAddHostel && <div className="add-hostel-form"><input value={hostelNameDraft} onChange={(event) => setHostelNameDraft(event.target.value)} placeholder="Enter hostel name" onKeyDown={(event) => { if (event.key === "Enter") addHostel(); }} /><button className="primary-button" onClick={addHostel} disabled={!hostelNameDraft.trim()}>Add location</button><button className="cancel-add" onClick={() => setShowAddHostel(false)} aria-label="Cancel"><X size={16} /></button></div>}
            </section>
          )}

          <footer className="footer"><span>messmate <i>•</i> Made for hostel life</span><span>Simple updates. Happier meal times.</span></footer>
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}><Icon size={19} /><span>{label === "Weekly menu" ? "Menu" : label === "Mess timings" ? "Timings" : label}</span></button>)}
      </nav>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => { void handleImageUpload(event.target.files?.[0]); event.currentTarget.value = ""; }} />
    </div>
  );
}

export default App;