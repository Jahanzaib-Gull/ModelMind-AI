"use client";

import { useState } from "react";
import { api } from "../lib/api";

export function Account({ username, disabled, onSignOut }: {
  username: string;
  disabled: boolean;
  onSignOut: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setWorking(true);
    setError("");
    try {
      const response = await fetch(api + "/account/logout", {method:"POST", credentials:"include"});
      if (!response.ok) throw Error("Sign-out failed. Try again.");
      onSignOut();
    } catch {
      setError("Sign-out failed. Try again.");
    } finally {
      setWorking(false);
    }
  }

  return <div className="flex items-center gap-2 text-xs">
    <span className="hidden max-w-32 truncate sm:inline" title={username}>{username}</span>
    <button type="button" className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 disabled:opacity-50" disabled={disabled || working} onClick={()=>void signOut()}>{working ? "Signing out…" : "Sign out"}</button>
    {error && <span role="alert" className="text-rose-400">{error}</span>}
  </div>;
}
