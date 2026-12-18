"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Arrow } from "@/components/icons";
import { Gift3D } from "@/components/gift-3d";
import { businessWhatsappUrl } from "@/lib/quote";
import { track } from "@/lib/analytics";
import styles from "./festive-gifts.module.css";

type Gift = {
  id: number; x: number; height: number; drift: number; roll: number;
  tilt: number; bounce: number; duration: number; yaw: number; color: string;
};
type Selection = { gift: Gift; x: number; y: number; scale: number };
const COLORS = ["#286346", "#53c66a", "#e8e1c9"];
const YAWS = [-.55, .45, -.25];
const random = (min: number, max: number) => min + Math.random() * (max - min);

export function FestiveGifts() {
  const sleigh = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const origin = useRef<HTMLButtonElement | null>(null);
  const [modelsReady, setModelsReady] = useState(0);
  const modelReady = useCallback(() => setModelsReady((count) => count + 1), []);
  const [ready, setReady] = useState(false);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [departing, setDeparting] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [flightReady, setFlightReady] = useState(false);
  const [phase, setPhase] = useState<"opening" | "offer">("opening");
  const whatsapp = businessWhatsappUrl("Hello GoChauffeur! I opened a festive gift on your website. I'd like to claim the festive chauffeur offer. Please share the available offer and terms for my trip.");
  const startFlight = useCallback(() => setFlightReady(true), []);
  const revealOffer = useCallback(() => setPhase("offer"), []);

  useEffect(() => {
    if (!ready || modelsReady < 3) return;
    const car = sleigh.current;
    if (!car) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let drive: Animation | undefined;
    let frame = 0;
    let previous = 0;
    let elapsed = 20000;
    let dropped = 0;
    let sequence = 0;
    let cleared = false;
    let exiting = false;
    let targets: number[] = [];
    const makeGift = (x: number, index: number): Gift => ({
      id: ++sequence, x, height: car.offsetHeight * random(.4, .62),
      drift: random(-18, 18), roll: (index % 2 ? -1 : 1) * random(160, 330),
      tilt: random(-22, 22), bounce: random(9, 26), duration: random(900, 1450),
      yaw: YAWS[index], color: COLORS[index % COLORS.length],
    });
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const delta = previous ? now - previous : 0;
      previous = now;
      // Pause the cycle while the visitor interacts; no gifts disappear under focus.
      if (document.hidden || busy.current || document.querySelector(".analytics-consent, dialog[open]") || document.getElementById("site-content")?.inert) { drive?.pause(); return; }
      if (drive?.playState === "paused") drive.play();
      if (elapsed >= 16500 && document.activeElement?.closest("[data-festive-gift]")) return;
      elapsed += delta;
      if (elapsed >= 20000) {
        elapsed = 0;
        dropped = 0;
        cleared = false;
        exiting = false;
        setDeparting(false);
        setGifts([]);
        // Separate randomized lanes keep drops staggered and tappable, even on mobile.
        const space = Math.max(110, window.innerWidth - 185);
        targets = [.86, .5, .14].map((fraction) => 40 + space * (fraction + random(-.045, .045)));
        car.style.visibility = motion.matches ? "hidden" : "visible";
        drive?.cancel();
        if (!motion.matches) drive = car.animate([
          { transform: `translate3d(${window.innerWidth}px, 0, 0)` },
          { transform: `translate3d(${-car.offsetWidth}px, 0, 0)` },
        ], { duration: 10000, fill: "forwards", easing: "linear" });
        if (motion.matches) {
          setGifts(targets.map((x, index) => makeGift(x, index)));
          dropped = targets.length;
        }
      }
      if (elapsed <= 10000 && !motion.matches) {
        const width = car.offsetWidth;
        const x = window.innerWidth - elapsed / 10000 * (window.innerWidth + width);
        const cartX = x + width * .8;
        if (dropped < targets.length && cartX <= targets[dropped]) {
          const gift = makeGift(cartX, dropped);
          setGifts((current) => [...current, gift]);
          dropped += 1;
        }
      } else car.style.visibility = "hidden";
      if (elapsed >= 16500 && !exiting) { exiting = true; setDeparting(true); }
      if (elapsed >= 18900 && !cleared) { cleared = true; setGifts([]); }
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); drive?.cancel(); };
  }, [ready, modelsReady]);

  function openGift(gift: Gift, button: HTMLButtonElement) {
    if (busy.current || departing) return;
    busy.current = true;
    origin.current = button;
    const bounds = button.getBoundingClientRect();
    const stageSize = Math.min(320, window.innerWidth * .8);
    setSelection({ gift, x: bounds.left + bounds.width / 2 - window.innerWidth / 2, y: bounds.top + bounds.height / 2 - window.innerHeight / 2, scale: bounds.width / stageSize });
    setFlightReady(false);
    setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "offer" : "opening");
    dialog.current?.showModal();
  }

  function closeOffer() {
    busy.current = false;
    setSelection(null);
    setFlightReady(false);
    origin.current?.focus({ preventScroll: true });
  }

  return <>
    <div className={styles.scene} data-gift-models>
      <div ref={sleigh} className={styles.sleigh} aria-hidden="true">
        <Image src="/images/illustrations/Santa's Red Coupe and Gift Sleigh.png" alt="" width={1930} height={818} sizes="(max-width: 600px) 280px, 420px" onLoad={() => setReady(true)} />
      </div>
      {COLORS.map((color, index) => {
        const gift = gifts[index];
        return <div key={color} hidden={!gift} className={`${styles.drop} ${gift ? styles.tumble : ""} ${departing ? styles.departing : ""}`} data-gift-drop={gift ? "" : undefined} data-exiting={departing} style={gift ? { left: `clamp(32px, ${gift.x}px, calc(100vw - 132px))`, "--drop-height": `${-gift.height}px`, "--drift": `${gift.drift}px`, "--roll": `${gift.roll}deg`, "--tilt": `${gift.tilt}deg`, "--bounce": `${-gift.bounce}px`, "--fall-duration": `${gift.duration}ms`, "--exit-delay": `${index * 750}ms` } as CSSProperties : undefined}>
          <button type="button" data-festive-gift={gift ? "" : undefined} className={styles.gift} data-selected={selection?.gift.id === gift?.id && !!gift} aria-label={`Open festive gift ${index + 1}`} aria-haspopup="dialog" aria-disabled={selection !== null || departing} onClick={(event) => { if (gift) openGift(gift, event.currentTarget); }}>
            <Gift3D color={color} yaw={YAWS[index]} onReady={modelReady} />
          </button>
        </div>;
      })}
    </div>
    <dialog ref={dialog} className={styles.dialog} aria-label="Your festive chauffeur offer" data-phase={phase} data-lenis-prevent onClose={closeOffer} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <button type="button" className={`dialog-close ${styles.close}`} aria-label="Close festive offer" onClick={() => dialog.current?.close()}>×</button>
      {selection && phase === "opening" && <>
        <div className={styles.flight} data-gift-flight data-ready={flightReady} style={{ "--flight-x": `${selection.x}px`, "--flight-y": `${selection.y}px`, "--flight-scale": selection.scale } as CSSProperties}>
          <Gift3D color={selection.gift.color} yaw={selection.gift.yaw} opening onReady={startFlight} onComplete={revealOffer} />
        </div>
        <p className={styles.openingLabel} role="status">Unwrapping a little festive magic…</p>
      </>}
      {selection && phase === "offer" && <div className={styles.offer} data-offer-card>
        <div className={styles.offerArt}><span className={styles.offerGift}><Gift3D color={selection.gift.color} yaw={selection.gift.yaw} size={280} /></span><span>A little festive magic</span></div>
        <div className={styles.offerBody}>
          <h2>Your festive<br />chauffeur offer<span>.</span></h2>
          <p>A little gift for your Sri Lankan adventure. Chat with our team to discover the festive offer available for your trip.</p>
          {whatsapp && <a className={`action ${styles.claim}`} href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => track("whatsapp_click", { location: "festive_gift" })}><svg className="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 10h16v11H4zM3 6h18v4H3zM12 6v15" /><path d="M12 6H8.5A2.5 2.5 0 1 1 11 3.5L12 6Zm0 0h3.5A2.5 2.5 0 1 0 13 3.5L12 6Z" /></svg><span>Claim Christmas offer</span><Arrow diagonal /></a>}
        </div>
      </div>}
    </dialog>
  </>;
}
