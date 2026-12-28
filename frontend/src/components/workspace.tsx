"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { api, SESSION_EXPIRED } from "../lib/api";
import { StudioShell } from "./studio/StudioShell";

type Session = { username: string | null; google_enabled: boolean; is_admin: boolean };

const inputStyle = "mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2";
const buttonStyle = "rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50";

function studioDestination() {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";

  return /^\/studio(?:\/[a-z0-9_-]+){0,2}\/?$/i.test(next) && !/^\/studio\/(login|admin)\/?$/i.test(next)
    ? next
    : "/studio";
}

function clearExperimentDraft() {
  try {
    sessionStorage.removeItem("modelmind-experiment-draft");
  } catch (failure) {
    console.warn("Could not clear the experiment draft.", failure);
  }
}

export function Workspace() {
  const router = useRouter();
  const pathname = usePathname();
  const adminLogin = pathname === "/admin/login";
  const isLogin = adminLogin || pathname === "/studio/login";
  const [session, setSession] = useState<Session>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const loadSession = useCallback(async () => {
    setLoadFailed(false);
    setError("");
    try {
      const response = await fetch(api + "/account/me", {credentials:"include", cache:"no-store"});
      if (!response.ok) throw Error(`Session check failed (HTTP ${response.status}).`);
      const result = await response.json();
      setSession({ username: result.username ?? null, is_admin:result.is_admin === true, google_enabled: result.google_enabled === true });
      return true;
    } catch (failure) {
      setLoadFailed(true);
      setError(
        failure instanceof TypeError
          ? `Could not reach ${api}. Check the API service and try again.`
          : failure instanceof Error
            ? failure.message
            : "Could not verify your session. Try again."
      );
      return false;
    }
  }, []);

  useEffect(() => {
    void loadSession();
    const expire = () => {
      clearExperimentDraft();
      setSession(current => current && {...current, username:null});
      setError("Your session expired. Sign in to continue.");
    };
    window.addEventListener(SESSION_EXPIRED, expire);
    if (new URLSearchParams(window.location.search).get("auth") === "google-failed") {
      setError("Google sign-in did not complete. Please try again.");
    }
    return () => window.removeEventListener(SESSION_EXPIRED, expire);
  }, [loadSession]);

  useEffect(() => {
    if (session?.username && session.is_admin) {
      router.replace("/admin");
    } else if (session?.username && adminLogin) {
      return;
    } else if (session?.username && isLogin) {
      router.replace(studioDestination());
    } else if (!isLogin && (session?.username === null || loadFailed)) {
      const query = new URLSearchParams({next: pathname});
      if (new URLSearchParams(window.location.search).get("auth") === "google-failed") {
        query.set("auth", "google-failed");
      }
      router.replace("/studio/login?" + query.toString());
    }
  }, [adminLogin, isLogin, loadFailed, pathname, router, session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (register && values.password !== values.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setWorking(true);
    setError("");
    try {
      delete values.confirmPassword;
      const response = await fetch(api + "/account/" + (register ? "register" : "login"), {
        method:"POST", credentials:"include", headers:{"Content-Type":"application/json"}, body:JSON.stringify(values),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw Error(typeof result?.detail === "string" ? result.detail : "Check your username and password.");
      if (!await loadSession()) {
        setError("Your credentials were accepted, but your session could not be confirmed. Retry or refresh this page.");
      }
    } catch (failure) {
      setError(
        failure instanceof TypeError
          ? `Could not reach ${api}. Check the API service and try again.`
          : failure instanceof Error
            ? failure.message
            : "Sign-in failed."
      );
    } finally {
      setWorking(false);
    }
  }

  if (session?.username && !session.is_admin && !isLogin) {
    return <StudioShell username={session.username} onSignOut={()=> {
      clearExperimentDraft();
      setError("");
      setSession({...session, username:null});
    }}/>;
  }

  if (!isLogin || session?.username) {
    return <main className="grid min-h-dvh place-items-center"><p role="status">Opening ModelMind Studio…</p></main>;
  }

  return <main className={"grid min-h-dvh place-items-center px-4 py-12 "+(adminLogin?"admin-signin bg-grid-pattern":"")}>
    <section className={(adminLogin?"glass-panel":"surface-card")+" w-full max-w-md space-y-5 rounded-2xl p-6 sm:p-8"}>
      <Link href="/" className="text-sm text-[var(--text-muted)]">Back to ModelMind AI</Link>
      <h1 className="font-display text-2xl font-bold">{adminLogin ? "Administrator sign in" : register ? "Create your Studio account" : "Sign in to ModelMind Studio"}</h1>
      {adminLogin && session?.username && !session.is_admin ? (
        <div className="space-y-4" role="status">
          <p className="text-sm text-[var(--text-secondary)]">This account does not have administrator access.</p>
          <Link className={buttonStyle + " inline-flex"} href="/studio">Continue to Studio</Link>
        </div>
      ) : loadFailed ? <div className="space-y-3">
        <p role="alert">{error || "Could not verify your session."}</p>
        <button className={buttonStyle} type="button" onClick={()=>void loadSession()}>Retry connection</button>
      </div> : !session ? <p role="status" aria-live="polite">Checking your session…</p> : <>
        <p className="text-sm text-[var(--text-muted)]">{adminLogin ? "Sign in with your administrator account to manage the database." : "Your experiments and results are saved to your account."}</p>
        {!adminLogin && <div className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--bg-canvas)] p-1" aria-label="Account options">
          {([false, true] as const).map(mode =>
            <button key={String(mode)} type="button" disabled={working} aria-pressed={register === mode}
              onClick={()=>{setRegister(mode);setError("");setShowPassword(false);}}
              className={register === mode ? buttonStyle : "rounded-lg px-4 py-2 text-sm"}>
              {mode ? "Sign up" : "Login"}
            </button>
          )}
        </div>}
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 text-sm" htmlFor="account-username">
            Username
            <input id="account-username" className={inputStyle} name="username" required minLength={3} maxLength={64} pattern="[A-Za-z0-9_.-]+" title="Use 3–64 letters, numbers, dots, underscores, or hyphens." autoComplete="username"/>
            {register && <span className="text-xs text-[var(--text-muted)]">3–64 characters: letters, numbers, dots, underscores, or hyphens.</span>}
          </label>
          <label className="grid gap-1 text-sm" htmlFor="account-password">
            Password
            <span className="relative block">
              <input id="account-password" className={inputStyle + " pr-12"} name="password" type={showPassword ? "text" : "password"} required minLength={10} maxLength={128} autoComplete={register?"new-password":"current-password"}/>
              <button type="button" className="absolute inset-y-0 right-1 inline-flex min-h-0 items-center justify-center rounded-md px-3 text-[var(--text-muted)] hover:text-[var(--text-primary)]" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>
                {showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}
              </button>
            </span>
            {register && <span className="text-xs text-[var(--text-muted)]">Use at least 10 characters.</span>}
          </label>
          {register && (
            <label className="grid gap-1 text-sm" htmlFor="account-confirm-password">
              Confirm password
              <input id="account-confirm-password" className={inputStyle} name="confirmPassword" type={showPassword ? "text" : "password"} required minLength={10} maxLength={128} autoComplete="new-password"/>
            </label>
          )}
          <button className={buttonStyle} disabled={working}>{working ? "Please wait…" : register ? "Create Studio account" : "Sign in"}</button>
        </form>
        {session.google_enabled && (
          <a
            className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-white px-3 py-2.5 text-sm font-medium text-[#1f1f1f] shadow-sm hover:bg-[#f8faff] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500 active:bg-[#e8f0fe] active:shadow-inner motion-safe:transition motion-safe:duration-150 motion-safe:active:scale-[0.98]"
            href={api + "/account/google" + (adminLogin ? "?portal=admin" : "")}
          >
            <img src="https://developers.google.com/static/identity/images/g-logo.png" width={18} height={18} alt="" className="h-[18px] w-[18px] shrink-0 object-contain"/>
            Continue with Google
          </a>
        )}
        {error && <p role="alert" aria-live="assertive" className="text-sm text-rose-400">{error}</p>}
      </>}
      {!adminLogin && <footer className="border-t border-[var(--border-subtle)] pt-4 text-center">
        <Link href="/admin/login" className="text-sm text-[var(--text-muted)] underline underline-offset-4">Admin login</Link>
      </footer>}
    </section>
  </main>;
}



