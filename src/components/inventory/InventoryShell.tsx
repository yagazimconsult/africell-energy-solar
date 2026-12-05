"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { inv, inventoryConfigured } from "@/lib/inventory/client";
import { fetchStock } from "@/lib/inventory/queries";
import { formatNumber, productTitle } from "@/lib/inventory/format";
import { roleLabel, type InvProfile, type InvRole, type StockRow } from "@/lib/inventory/types";
import { Alert, Badge, Field, Spinner, btnGhost, btnPrimary, btnSun, inputCls } from "./ui";

interface InvAuth {
  profile: InvProfile;
  role: InvRole;
  isAdmin: boolean;
  /** Lagos registers shipments; Aba acknowledges them and sells; admin can do all of it. */
  can: {
    registerShipment: boolean;
    receiveShipment: boolean;
    /** Attach the signed paper waybill (photo or PDF) to a shipment. */
    attachWaybill: boolean;
    sell: boolean;
    adjustStock: boolean;
    editProducts: boolean;
    addProducts: boolean;
    manageCustomers: boolean;
  };
  signOut: () => Promise<void>;
}

const AuthContext = createContext<InvAuth | null>(null);

export function useInv(): InvAuth {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useInv must be used inside the inventory shell");
  return v;
}

function buildCan(role: InvRole): InvAuth["can"] {
  const admin = role === "admin";
  const aba = role === "aba_staff";
  return {
    registerShipment: admin || role === "lagos",
    receiveShipment: admin || aba,
    attachWaybill: admin || aba || role === "lagos",
    sell: admin || aba,
    adjustStock: admin || aba,
    editProducts: admin || aba,
    addProducts: admin || aba || role === "lagos",
    manageCustomers: admin || aba,
  };
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: InvRole[];
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { href: "/inventory", label: "Dashboard", icon: LayoutDashboard },
      { href: "/inventory/reports", label: "Reports & forecast", icon: BarChart3 },
    ],
  },
  {
    group: "Stock",
    items: [
      { href: "/inventory/shipments", label: "Shipments", icon: Truck },
      { href: "/inventory/stock", label: "Stock levels", icon: Boxes },
      { href: "/inventory/products", label: "Products", icon: Package },
    ],
  },
  {
    group: "Sales",
    items: [
      { href: "/inventory/sales/new", label: "New sale", icon: ShoppingCart, roles: ["admin", "aba_staff"] },
      { href: "/inventory/sales", label: "Sales & receipts", icon: ReceiptText },
      { href: "/inventory/invoices", label: "Invoices", icon: FileText },
      { href: "/inventory/customers", label: "Customers", icon: ClipboardList },
    ],
  },
  {
    group: "Administration",
    items: [
      { href: "/inventory/users", label: "Users & roles", icon: Users, roles: ["admin"] },
      { href: "/inventory/audit", label: "Audit log", icon: History, roles: ["admin"] },
      { href: "/inventory/settings", label: "Settings", icon: Settings, roles: ["admin"] },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/inventory") return pathname === "/inventory";
  if (href === "/inventory/sales") return pathname === "/inventory/sales" || (pathname.startsWith("/inventory/sales/") && pathname !== "/inventory/sales/new");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Breadcrumb for the top bar: section, page and (for detail screens) the sub-page. */
function crumbs(pathname: string): { group: string; page: string; href: string; sub?: string } {
  for (const g of NAV) {
    for (const i of g.items) {
      if (!isActive(pathname, i.href)) continue;
      let sub: string | undefined;
      if (pathname === "/inventory/shipments/new") sub = "Register shipment";
      else if (pathname.startsWith("/inventory/shipments/")) sub = "Shipment details";
      else if (pathname.startsWith("/inventory/sales/") && pathname !== "/inventory/sales/new") sub = "Receipt";
      return { group: g.group, page: i.label, href: i.href, sub };
    }
  }
  return { group: "Overview", page: "Dashboard", href: "/inventory" };
}

export function InventoryShell({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "signed-out" | "ready" | "problem">("loading");
  const [profile, setProfile] = useState<InvProfile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // True after someone opens a "reset your password" email link: show the new-password screen.
  const [recovering, setRecovering] = useState(false);

  const loadProfile = useCallback(async (session: Session | null) => {
    if (!session) {
      setProfile(null);
      setState((s) => (s === "problem" ? s : "signed-out"));
      return;
    }
    // A dropped connection shows up as "Failed to fetch"; retry a few times before giving up.
    let { data, error } = await inv().from("inv_profiles").select("*").eq("id", session.user.id).maybeSingle();
    for (let attempt = 1; error && /fetch|network/i.test(error.message) && attempt <= 3; attempt++) {
      await new Promise((r) => setTimeout(r, 800 * attempt));
      ({ data, error } = await inv().from("inv_profiles").select("*").eq("id", session.user.id).maybeSingle());
    }
    if (error) {
      setProblem(`You are signed in, but your account details could not be loaded: ${error.message}`);
      setState("problem");
      return;
    }
    if (!data) {
      setProblem("You are signed in, but no inventory profile exists for this account. The database setup (SQL files) may have been run after this user was created. Delete the user in Supabase and create it again.");
      setState("problem");
      return;
    }
    setProblem(null);
    setProfile(data as InvProfile);
    setState("ready");
  }, []);

  useEffect(() => {
    if (!inventoryConfigured) return;
    const sb = inv();
    sb.auth.getSession().then(({ data }) => loadProfile(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") void loadProfile(null);
      else if (event === "SIGNED_IN" || event === "USER_UPDATED") setTimeout(() => void loadProfile(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    setProblem(null);
    setState("signed-out");
    await inv().auth.signOut();
  }, []);

  const value = useMemo<InvAuth | null>(
    () => (profile ? { profile, role: profile.role, isAdmin: profile.role === "admin", can: buildCan(profile.role), signOut } : null),
    [profile, signOut],
  );

  if (!inventoryConfigured) return <NotConfigured />;
  if (recovering) return <SetNewPassword onDone={() => setRecovering(false)} />;
  if (state === "loading") return <ShellSkeleton />;
  if (state === "problem")
    return (
      <AuthScreen>
        <h1 className="font-display text-xl font-extrabold">Could not open your account</h1>
        <div className="mt-4"><Alert tone="bad">{problem}</Alert></div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            onClick={async () => {
              setState("loading");
              const { data } = await inv().auth.getSession();
              await loadProfile(data.session);
            }}
            className={btnPrimary}
          >
            Try again
          </button>
          <button onClick={signOut} className={btnGhost}>
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </AuthScreen>
    );
  if (state === "signed-out" || !profile) return <SignIn />;
  if (!profile.active || profile.role === "pending") return <Pending profile={profile} onSignOut={signOut} />;

  return (
    <AuthContext.Provider value={value}>
      <Frame>{children}</Frame>
    </AuthContext.Provider>
  );
}

/* ---------------------------------------------------------------------------------------- */

const SIDEBAR_W = "lg:w-[264px]";
const CONTENT_PAD = "lg:pl-[264px]";

function Brand() {
  return (
    <Link href="/inventory" className="flex items-center gap-3 px-5 pb-6 pt-6">
      <Image src="/images/brand/logo-mark.png" alt="" width={354} height={163} className="h-8 w-auto" />
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-[13px] font-extrabold tracking-tight text-white">Africell Energy Solar</p>
        <p className="mt-0.5 text-[11px] font-medium text-white/50">Aba branch · Inventory</p>
      </div>
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { profile, role, signOut } = useInv();
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col bg-[#0b1628]">
      <Brand />
      <nav className="flex-1 space-y-7 overflow-y-auto px-3 pb-6" aria-label="Inventory">
        {NAV.map((g) => {
          const items = g.items.filter((i) => !i.roles || i.roles.includes(role));
          if (items.length === 0) return null;
          return (
            <div key={g.group}>
              <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/35">{g.group}</p>
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const active = isActive(pathname, i.href);
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition ${
                          active ? "bg-white/[0.09] text-white" : "text-white/60 hover:bg-white/[0.05] hover:text-white"
                        }`}
                      >
                        {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-sun" />}
                        <i.icon className={`size-[18px] shrink-0 ${active ? "text-sun" : "text-white/45 group-hover:text-white/80"}`} />
                        {i.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={profile.full_name ?? profile.email ?? "?"} dark />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold text-white">{profile.full_name ?? profile.email}</p>
            <p className="mt-0.5 truncate text-[11.5px] text-white/45">{roleLabel[role]}</p>
          </div>
          <button onClick={signOut} title="Sign out" aria-label="Sign out" className="grid size-8 shrink-0 place-items-center rounded-md text-white/45 transition hover:bg-white/10 hover:text-white">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Avatar({ name, dark = false }: { name: string; dark?: boolean }) {
  const initials = name
    .replace(/@.*/, "")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[12.5px] font-bold ${dark ? "bg-gradient-to-br from-sun to-sun-2 text-white" : "bg-brand-50 text-brand"}`}>
      {initials || "?"}
    </span>
  );
}

/** The bell in the top bar: low-stock alarm shared by Aba and Lagos, visible on every page. */
function StockAlarm() {
  const pathname = usePathname();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchStock()
      .then((s) => !cancelled && setRows(s.filter((r) => r.active && r.stock_status !== "ok").sort((a, b) => a.on_hand - b.on_hand)))
      .catch(() => undefined);
    setOpen(false);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const out = rows.filter((r) => r.stock_status === "out").length;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={rows.length ? `${rows.length} stock alerts` : "No stock alerts"}
        aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-ink"
      >
        <Bell className="size-[19px]" />
        {rows.length > 0 && (
          <span className={`absolute right-1.5 top-1.5 grid min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white ${out ? "bg-red-600" : "bg-amber-500"}`}>
            {rows.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[340px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="font-display text-sm font-bold text-ink">Stock alerts</p>
            <p className="text-xs text-slate-500">Shown to Aba and Lagos</p>
          </div>
          {rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Every product is above its reorder level.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {rows.slice(0, 8).map((r) => (
                <li key={r.product_id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{productTitle(r)}</p>
                    <p className="text-xs text-slate-500">
                      {formatNumber(r.on_hand)} left · reorder at {formatNumber(r.reorder_level)}
                      {r.incoming > 0 && ` · ${formatNumber(r.incoming)} on the way`}
                    </p>
                  </div>
                  <Badge tone={r.stock_status === "out" ? "bad" : "warn"}>{r.stock_status === "out" ? "Out" : "Low"}</Badge>
                </li>
              ))}
            </ul>
          )}
          <Link href="/inventory/stock" className="block border-t border-slate-100 px-4 py-3 text-center text-sm font-semibold text-brand hover:bg-slate-50">
            View stock levels
          </Link>
        </div>
      )}
    </div>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { can } = useInv();
  const pathname = usePathname();
  const c = crumbs(pathname);
  const today = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        <button onClick={onMenu} aria-label="Open menu" className="-ml-1 grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden">
          <Menu className="size-5" />
        </button>
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <span className="hidden text-slate-400 sm:inline">{c.group}</span>
          <ChevronRight className="hidden size-3.5 shrink-0 text-slate-300 sm:block" />
          {c.sub ? (
            <>
              <Link href={c.href} className="truncate text-slate-500 hover:text-ink">{c.page}</Link>
              <ChevronRight className="size-3.5 shrink-0 text-slate-300" />
              <span className="truncate font-semibold text-ink">{c.sub}</span>
            </>
          ) : (
            <span className="truncate font-semibold text-ink">{c.page}</span>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
          <span className="hidden text-[13px] text-slate-500 xl:inline">{today}</span>
          <span className="hidden h-6 w-px bg-slate-200 xl:block" />
          <StockAlarm />
          {can.sell && pathname !== "/inventory/sales/new" && (
            <Link href="/inventory/sales/new" className={`${btnSun} hidden sm:inline-flex`}>
              <Plus className="size-4" /> New sale
            </Link>
          )}
          {!can.sell && can.registerShipment && pathname !== "/inventory/shipments/new" && (
            <Link href="/inventory/shipments/new" className={`${btnSun} hidden sm:inline-flex`}>
              <Plus className="size-4" /> Register shipment
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="min-h-dvh bg-[#f5f7fa]">
      <aside className={`no-print fixed inset-y-0 left-0 z-40 hidden ${SIDEBAR_W} lg:block`}>
        <Sidebar />
      </aside>

      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-5 z-10 grid size-8 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white">
              <X className="size-4" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className={CONTENT_PAD}>
        <TopBar onMenu={() => setOpen(true)} />
        <main className="mx-auto max-w-[1360px] px-4 py-7 sm:px-6 lg:px-10 lg:py-9">{children}</main>
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="min-h-dvh bg-[#f5f7fa]">
      <div className={`fixed inset-y-0 left-0 hidden bg-[#0b1628] ${SIDEBAR_W} lg:block`} />
      <div className={CONTENT_PAD}>
        <div className="h-16 border-b border-slate-200/80 bg-white" />
        <div className="mx-auto max-w-[1360px] space-y-4 px-4 py-9 sm:px-6 lg:px-10">
          <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200/70" />
          <div className="grid gap-4 pt-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[104px] animate-pulse rounded-xl bg-white ring-1 ring-slate-200/80" />)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Sign-in and account states --------------------------------- */

function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#0b1628] px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_80%_0%,rgb(245_158_11_/_0.16),transparent_60%),radial-gradient(50%_50%_at_0%_100%,rgb(21_101_192_/_0.35),transparent_60%)]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-8 flex items-center justify-center gap-3">
          <Image src="/images/brand/logo-mark.png" alt="" width={354} height={163} className="h-10 w-auto" />
          <div className="leading-tight">
            <p className="font-display text-[15px] font-extrabold text-white">Africell Energy Solar</p>
            <p className="text-xs font-medium text-white/55">Aba branch · Inventory</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-8 shadow-2xl">{children}</div>
        <p className="mt-6 text-center text-xs text-white/45">Authorised staff only. Activity on this system is recorded.</p>
      </div>
    </div>
  );
}

/** Where email links (confirm account, reset password) send people back to. */
function inventoryLink() {
  return `${window.location.origin}/inventory`;
}

function friendlyAuthError(message: string) {
  if (message === "Invalid login credentials") return "That email or password is not right.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email first: open the link we sent you, then sign in.";
  if (/already registered|already been registered/i.test(message)) return "An account with this email already exists. Sign in, or use “Forgot password”.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a few minutes and try again.";
  if (/signups? not allowed|sign-?ups? (are )?disabled/i.test(message)) return "New accounts are switched off. Ask the administrator to add you.";
  return message;
}

type SignInMode = "signin" | "register" | "forgot";

function SignIn() {
  const [mode, setMode] = useState<SignInMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function switchTo(next: SignInMode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim().toLowerCase();

    if (mode === "register") {
      if (name.trim().length < 2) return setError("Please enter your full name.");
      if (password.length < 8) return setError("Your password needs at least 8 characters.");
    }

    setBusy(true);
    if (mode === "signin") {
      const { error: err } = await inv().auth.signInWithPassword({ email: cleanEmail, password });
      if (err) setError(friendlyAuthError(err.message));
    } else if (mode === "register") {
      const { data, error: err } = await inv().auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: name.trim() }, emailRedirectTo: inventoryLink() },
      });
      if (err) setError(friendlyAuthError(err.message));
      // With email confirmation on there is no session yet; with it off the shell opens "Waiting for approval".
      else if (!data.session) {
        switchTo("signin");
        setNotice(`Almost done. We sent a confirmation link to ${cleanEmail}: open it, then sign in. The administrator will then approve your access.`);
      }
    } else {
      const { error: err } = await inv().auth.resetPasswordForEmail(cleanEmail, { redirectTo: inventoryLink() });
      if (err && /rate limit|too many/i.test(err.message)) setError(friendlyAuthError(err.message));
      // Same answer whether or not the email has an account, so nobody can probe who works here.
      else setNotice(`If ${cleanEmail} has an account, a link to choose a new password is on its way. Check your inbox (and spam).`);
    }
    setBusy(false);
  }

  const title = mode === "signin" ? "Sign in" : mode === "register" ? "Request access" : "Reset your password";
  const intro =
    mode === "signin"
      ? "Africell staff in Aba and Lagos."
      : mode === "register"
        ? "Create your account. The administrator approves it and gives you your role (Aba or Lagos) before you can see anything."
        : "Enter your email and we’ll send you a link to choose a new password.";

  return (
    <AuthScreen>
      <h1 className="font-display text-[1.35rem] font-extrabold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-slate-500">{intro}</p>
      <form onSubmit={submit} className="mt-7 space-y-5" noValidate={mode === "register"}>
        {mode === "register" && (
          <Field label="Full name">
            <input className={inputCls} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
        <Field label="Email">
          <input className={inputCls} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {mode !== "forgot" && (
          <Field label={mode === "register" ? "Choose a password (8+ characters)" : "Password"}>
            <input
              className={inputCls}
              type="password"
              required
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {mode === "signin" && (
          <div className="-mt-2 text-right">
            <button type="button" onClick={() => switchTo("forgot")} className="text-[13px] font-semibold text-brand hover:underline">
              Forgot password?
            </button>
          </div>
        )}
        {error && <Alert tone="bad">{error}</Alert>}
        {notice && <Alert tone="ok">{notice}</Alert>}
        <button className={`${btnPrimary} h-11 w-full`} disabled={busy}>
          {busy && <Spinner />} {mode === "signin" ? "Sign in" : mode === "register" ? "Create account" : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
        {mode === "signin" ? (
          <>
            New to the team?{" "}
            <button type="button" onClick={() => switchTo("register")} className="font-semibold text-brand hover:underline">
              Request access
            </button>
          </>
        ) : (
          <button type="button" onClick={() => switchTo("signin")} className="font-semibold text-brand hover:underline">
            Back to sign in
          </button>
        )}
      </p>
    </AuthScreen>
  );
}

function SetNewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Your password needs at least 8 characters.");
    if (password !== confirm) return setError("The two passwords don’t match.");
    setBusy(true);
    const { error: err } = await inv().auth.updateUser({ password });
    setBusy(false);
    if (err) setError("We couldn’t update your password. The link may have expired: request a new one from the sign-in page.");
    else setDone(true);
  }

  if (done)
    return (
      <AuthScreen>
        <h1 className="font-display text-xl font-extrabold">Password updated</h1>
        <p className="mt-2 text-sm text-slate-500">Use your new password next time you sign in.</p>
        <button onClick={onDone} className={`${btnPrimary} mt-6 h-11 w-full`}>Continue to inventory</button>
      </AuthScreen>
    );

  return (
    <AuthScreen>
      <h1 className="font-display text-[1.35rem] font-extrabold tracking-tight">Choose a new password</h1>
      <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
        <Field label="New password (8+ characters)">
          <input className={inputCls} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Repeat new password">
          <input className={inputCls} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        {error && <Alert tone="bad">{error}</Alert>}
        <button className={`${btnPrimary} h-11 w-full`} disabled={busy}>
          {busy && <Spinner />} Save new password
        </button>
      </form>
    </AuthScreen>
  );
}

function Pending({ profile, onSignOut }: { profile: InvProfile; onSignOut: () => void }) {
  return (
    <AuthScreen>
      <span className="mb-4 grid size-11 place-items-center rounded-lg bg-amber-50 text-amber-600">
        <ShieldCheck className="size-5" />
      </span>
      <h1 className="font-display text-xl font-extrabold">{profile.active ? "Waiting for approval" : "Account switched off"}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">
        {profile.active
          ? `You are signed in as ${profile.email}, but an administrator has not given you a role yet. Ask them to approve your account, then sign in again.`
          : "This account has been switched off by an administrator."}
      </p>
      <button onClick={onSignOut} className={`${btnGhost} mt-6`}>
        <LogOut className="size-4" /> Sign out
      </button>
    </AuthScreen>
  );
}

function NotConfigured() {
  return (
    <AuthScreen>
      <h1 className="font-display text-xl font-extrabold">Inventory database not connected</h1>
      <p className="mt-2 text-sm text-slate-500">Add these two lines to the project&apos;s .env file, then restart the website:</p>
      <pre className="mt-4 overflow-x-auto rounded-lg bg-[#0b1628] p-4 text-xs leading-relaxed text-sky">
        NEXT_PUBLIC_INVENTORY_SUPABASE_URL=https://…supabase.co{"\n"}NEXT_PUBLIC_INVENTORY_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
      </pre>
      <p className="mt-3 text-xs text-slate-500">See supabase-inventory/README.md for the full setup steps.</p>
    </AuthScreen>
  );
}
