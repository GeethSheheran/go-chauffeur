"use client";
import { useEffect, useState } from "react";

import { fixedAirportFare, type Trip } from "@/lib/quote";

type Result = { key: string; distanceKm?: number; durationMinutes?: number; error?: string };
export function useRouteDistance(trip: Trip | null) {
  const origin = trip?.pickupPlaceId;
  const destination = trip?.destinationPlaceId;
  const intermediates = trip?.stops?.slice(0, -1).map(stop => stop.id) ?? [];
  const key = trip && origin && destination && !fixedAirportFare(trip)
    ? JSON.stringify({ origin, destination, intermediates }) : "";
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/maps/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal: controller.signal });
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ key, ...(response.ok && Number.isFinite(data.distanceKm) && data.distanceKm > 0 ? data : { error: data.error || "Driving distance unavailable. Request a quotation." }) });
      } catch {
        if (!controller.signal.aborted) setResult({ key, error: "Driving distance is unavailable. Our team can quote this route." });
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key]);
  const current = result?.key === key ? result : null;
  return { distanceKm: current?.distanceKm ?? null, durationMinutes: current?.durationMinutes,
    loading: !!key && !current,
    status: !key ? "Select Google Maps suggestions for both locations to calculate driving distance." : !current ? "Calculating driving distance…" : current.error ?? `${current.distanceKm?.toFixed(1)} km by road · About ${current.durationMinutes} min · Google Maps` };
}
