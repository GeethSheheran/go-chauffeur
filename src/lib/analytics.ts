export type AnalyticsEvent = "whatsapp_click" | "generate_lead" | "widget_service_select" | "select_content" | "faq_open" | "filter_select";

export const GA_ID = "G-S7JNWFEMBM";
export const META_PIXEL_ID = "1934397974639478";
export const CONSENT_KEY = "gochauffeur:analytics-consent:v2";
type MetaPixel = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: MetaPixel;
  loaded: boolean;
  version: string;
  disablePushState: boolean;
};
type MetaState = { accepted: boolean; ready: boolean; page: string; sent: boolean };
type MetaWindow = Window & { fbq?: MetaPixel; _fbq?: MetaPixel; gochauffeurMeta?: MetaState };
const PUBLIC_PATHS = new Set(["/", "/destinations", "/things-to-do", "/privacy", "/terms"]);

// Meta includes the document URL/referrer itself. Fail closed on arbitrary URL
// data rather than forwarding query strings, fragments or unknown path segments.
function safeMetaLocation() {
  if (window.location.origin !== "https://gochauffeur.lk" ||
      !PUBLIC_PATHS.has(window.location.pathname) || window.location.search || window.location.hash) return false;
  if (!document.referrer) return true;
  try {
    const referrer = new URL(document.referrer);
    return !referrer.search && !referrer.hash &&
      (referrer.origin === window.location.origin ? PUBLIC_PATHS.has(referrer.pathname) : referrer.pathname === "/");
  } catch { return false; }
}

function sendMetaPageView(browser: MetaWindow) {
  const state = browser.gochauffeurMeta;
  if (!state?.accepted || !state.ready || state.sent || !safeMetaLocation()) return;
  state.sent = true;
  browser.fbq?.("trackSingle", META_PIXEL_ID, "PageView");
}

export function configureMetaPixel(accepted: boolean, page: string) {
  const browser = window as MetaWindow;
  // The browser-document state also survives React remounts and effect replays.
  const state = browser.gochauffeurMeta ??= { accepted: false, ready: false, page, sent: false };
  if (state.page !== page) {
    state.page = page;
    state.sent = false;
  }
  const eligible = accepted && safeMetaLocation();
  if (state.accepted !== eligible) browser.fbq?.("consent", eligible ? "grant" : "revoke");
  state.accepted = eligible;
  if (!eligible) return;
  if (browser.fbq) {
    sendMetaPageView(browser);
    return;
  }
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as MetaPixel;
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  // Only the committed App Router effect owns navigation events.
  fbq.disablePushState = true;
  browser.fbq = fbq;
  browser._fbq = browser._fbq || fbq;
  fbq("consent", "grant");
  fbq("set", "autoConfig", false, META_PIXEL_ID);
  fbq("init", META_PIXEL_ID);
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  script.referrerPolicy = "no-referrer";
  script.onload = () => {
    state.ready = true;
    // Recheck consent and URL after download; never replay stale page events.
    sendMetaPageView(browser);
  };
  document.head.appendChild(script);
}
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } & Partial<Record<`ga-disable-${string}`, boolean>>;

export function configureAnalytics(accepted: boolean) {
  const browser = window as unknown as AnalyticsWindow;
  browser[`ga-disable-${GA_ID}`] = !accepted;
  if (!accepted) return;
  if (browser.gtag) return;
  browser.dataLayer = browser.dataLayer || [];
  // Google tag's command queue expects an Arguments object, not an array.
  // eslint-disable-next-line prefer-rest-params
  browser.gtag = function () { browser.dataLayer!.push(arguments); };
  browser.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  browser.gtag("js", new Date());
  browser.gtag("config", GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}

export function track(event: AnalyticsEvent, parameters: Record<string, string | number | null> = {}) {
  window.dispatchEvent(new CustomEvent("gochauffeur:analytics", { detail: { event, ...parameters } }));
  // These existing handoff handlers run once, immediately before opening WhatsApp.
  // Allowlist placements so no enquiry data or unrelated WhatsApp actions reach Meta.
  const placement = parameters.location === "header" ? "header"
    : parameters.location === "widget" ? "ride_planner" : null;
  const meta = window as MetaWindow;
  if (event === "whatsapp_click" && placement && meta.gochauffeurMeta?.accepted && safeMetaLocation()) {
    meta.fbq?.("trackCustom", "WhatsAppClick", { placement });
  }
  const browser = window as unknown as AnalyticsWindow;
  if (browser[`ga-disable-${GA_ID}`] === false) {
    // A WhatsApp handoff is an enquiry attempt, not a confirmed lead.
    if (event === "generate_lead") return;
    browser.gtag?.("event", event, parameters);
  }
}

export function campaignReference() {
  const key = "gochauffeur:landing:v1";
  try {
    const stored = sessionStorage.getItem(key);
    if (stored) return stored;
    const search = new URLSearchParams(window.location.search);
    const reference = ["utm_source", "utm_medium", "utm_campaign"]
      .map((name) => search.get(name)?.replace(/[\r\n]/g, " ").slice(0, 100) || "-")
      .join(" / ");
    const value = reference === "- / - / -" ? "direct" : reference;
    sessionStorage.setItem(key, value);
    return value;
  } catch { return "direct"; }
}
