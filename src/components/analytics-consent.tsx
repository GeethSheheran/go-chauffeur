"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { configureAnalytics, configureMetaPixel, CONSENT_KEY } from "@/lib/analytics";

let choice: string | null = null;
function snapshot() {
  try { return localStorage.getItem(CONSENT_KEY) || choice; } catch { return choice; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("analytics-consent", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("analytics-consent", callback);
  };
}

export function AnalyticsConsent() {
  const consent = useSyncExternalStore(subscribe, snapshot, () => "pending");
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const page = `${pathname}?${search}`;
  const [editing, setEditing] = useState(false);
  useEffect(() => { configureAnalytics(consent === "accepted"); }, [consent]);
  useEffect(() => {
    const sync = () => configureMetaPixel(consent === "accepted", page);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [consent, page]);
  function choose(value: "accepted" | "declined") {
    choice = value;
    configureAnalytics(value === "accepted");
    if (value === "declined") configureMetaPixel(false, page);
    try { localStorage.setItem(CONSENT_KEY, value); } catch { /* Keep the choice for this visit. */ }
    window.dispatchEvent(new Event("analytics-consent"));
    setEditing(false);
  }
  return <>
    <button className="analytics-settings" type="button" onClick={() => setEditing(true)}>Cookie settings</button>
    {(consent === null || editing) && createPortal(<section className="analytics-consent" aria-label="Analytics and advertising cookie preferences">
      <p>May we use Google Analytics and Meta Pixel cookies to understand visits, improve this website and measure advertising? You can change your choice in Cookie settings. <Link href="/privacy">Privacy notice</Link></p>
      <div><button type="button" onClick={() => choose("declined")}>Decline cookies</button><button type="button" onClick={() => choose("accepted")}>Accept cookies</button></div>
    </section>, document.body)}
  </>;
}
