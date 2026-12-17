import { PRICING_VERSION, allowances, centralColomboIds, isVehicleSuitable, perKmUsd, services, type Service, type Vehicle, usd } from "./prices.ts";

export type Trip = {
  service: Service;
  vehicle: Vehicle;
  pickup: string;
  destination: string;
  date: string;
  days: string;
  travellers: string;
  distanceKm?: number | null;
  pickupPlaceId?: string;
  destinationPlaceId?: string;
  stops?: { label: string; id: string }[];
  airportDropoff?: boolean;
  hours?: number;
};

export function numberInRange(value: string, min: number, max: number) {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
}

export function isPositiveInteger(value: string) {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n > 0;
}

type Extras = {
  fixedAirport?: boolean;
  hours?: number;
  // Only confirmed, customer-caused waiting after actual arrival is billable.
  customerWaitMinutes?: number;
};

export function fixedAirportFare(trip: Trip, ids = centralColomboIds) {
  if (trip.service !== "airport") return false;
  const other = trip.airportDropoff ? trip.pickupPlaceId : trip.destinationPlaceId;
  return !!other && ids.includes(other);
}

export function estimateQuote(trip: Trip) {
  return estimateTrip(trip.service, trip.vehicle, trip.days, trip.travellers, trip.distanceKm,
    { fixedAirport: fixedAirportFare(trip), hours: trip.hours });
}

export function estimateTrip(
  service: Service, vehicle: Vehicle, days: string, travellers?: string,
  distanceKm?: number | null, extras: Extras = {},
) {
  const unavailable = { amount: null, km: null };
  if (vehicle.id === "luxury" || (travellers !== undefined &&
    (!isPositiveInteger(travellers) || !isVehicleSuitable(vehicle, Number(travellers)).suitable))) return unavailable;

  // Keep Google metres and cents intact until the final whole-dollar rounding.
  const metres = distanceKm && Number.isFinite(distanceKm) && distanceKm > 0 ? Math.round(distanceKm * 1000) : 0;
  const distanceCharge = (m: number, rate: number) => m * Math.round(rate * 100);
  const total = (base: number, charge: number) => Math.round((base * 100000 + charge) / 100000);

  if (service === "day" || service === "multi-day") {
    const single = service === "day";
    if (!single && !numberInRange(days, 2, 30)) return unavailable;
    const count = single ? 1 : Number(days);
    const rate = single ? vehicle.day : vehicle.multiDay;
    const km = single ? allowances.dayKm : count * allowances.multiDayKm;
    const hours = single ? extras.hours ?? allowances.dayHours : allowances.dayHours;
    if (rate === null || vehicle.tourExcessPerKm === null || vehicle.overtimePerHour === null ||
        !Number.isFinite(hours) || hours <= 0 || hours > allowances.maxDayHours) return unavailable;
    const overtime = Math.ceil(Math.max(0, hours - allowances.dayHours) * 2) * vehicle.overtimePerHour / 2;
    const excess = Math.max(0, metres - km * 1000);
    return { amount: total(count * rate + overtime, distanceCharge(excess, vehicle.tourExcessPerKm)), km };
  }

  const { minimum, transferBase, perKm } = vehicle;
  if (minimum === null || transferBase === null || perKm === null) return unavailable;
  let waiting = 0;
  if (service === "airport") {
    const minutes = extras.customerWaitMinutes ?? 0;
    if (!Number.isFinite(minutes) || minutes < 0 || vehicle.airportWaitingPer30Min === null) return unavailable;
    waiting = Math.ceil(Math.max(0, minutes - allowances.airportWaitingFreeMinutes) / 30) * vehicle.airportWaitingPer30Min;
    if (extras.fixedAirport && vehicle.airport !== null) return { amount: vehicle.airport + waiting, km: null };
    if (!metres || metres > allowances.airportMaxKm * 1000) return unavailable;
  }
  if (!metres) return { amount: minimum, km: null };
  return { amount: Math.max(minimum, total(transferBase, distanceCharge(metres, perKm))) + waiting, km: metres / 1000 };
}

export function fareBasis(trip: Trip) {
  const { service, distanceKm, vehicle } = trip;
  if (vehicle.id === "luxury" || Number(trip.travellers) > 10) return "Custom quotation";
  if (service === "airport" && fixedAirportFare(trip)) return "CMB ↔ Central Colombo fixed rate";
  if (service === "airport" || service === "point-to-point") {
    if (service === "airport" && (!distanceKm || distanceKm > allowances.airportMaxKm)) return "Request a quotation for this airport transfer.";
    return distanceKm ? `${usd(vehicle.transferBase)} + ${perKmUsd(vehicle.perKm)}/km · ${usd(vehicle.minimum)} minimum` : "Starting fare only. Request a route quotation.";
  }
  if (service === "multi-day" && !numberInRange(trip.days, 2, 30)) return "Choose 2–30 whole days for an estimate.";
  const km = service === "day" ? allowances.dayKm : allowances.multiDayKm * Number(trip.days);
  const excess = distanceKm ? Math.max(0, distanceKm - km) : 0;
  const note = distanceKm ? (excess ? `${Number(excess.toFixed(3))} extra km at ${perKmUsd(vehicle.tourExcessPerKm)}/km` : "Within allowance")
    : "Base estimate only. Excess distance and supplements may apply.";
  const overtime = service === "day" && trip.hours && trip.hours > allowances.dayHours
    ? ` · ${trip.hours - allowances.dayHours} extra hours at ${usd(vehicle.overtimePerHour)}/hour` : "";
  return `${km} km included${overtime} · ${note}`;
}

export function tripReview(trip: Trip) {
  const value = (s: string) => s.trim() || "To discuss";
  const estimate = estimateQuote(trip);
  const destination = trip.destination.split(";").map((s) => s.trim()).filter(Boolean).join(" → ");
  const t = Number(trip.travellers);
  const validTravellerInt = trip.travellers.trim() !== "" && Number.isInteger(t) && t > 0;
  const isLargeGroup = validTravellerInt && t > 10;

  return [
    { label: "Service", value: services.find((s) => s.id === trip.service)!.label },
    { label: "Pickup", value: value(trip.pickup) },
    { label: trip.service === "multi-day" ? "Places to visit" : "Drop-off", value: value(destination) },
    { label: trip.service === "multi-day" ? "Start date" : "Date", value: value(trip.date) },
    ...(trip.service === "multi-day" ? [{ label: "Days", value: numberInRange(trip.days, 2, 30) ? trip.days : "To discuss" }] : []),
    {
      label: "Travellers",
      value: validTravellerInt
        ? isLargeGroup
          ? `${trip.travellers} (Custom quotation)`
          : trip.travellers
        : "To discuss",
    },
    { label: "Vehicle", value: trip.vehicle.name },
    ...(trip.service === "day" ? [{ label: "Hours", value: String(trip.hours ?? allowances.dayHours) }] : []),
    ...(trip.distanceKm && trip.distanceKm > 0 ? [{ label: "Driving distance", value: `${trip.distanceKm.toFixed(1)} km · Google Maps` }] : []),
    { label: "Fare basis", value: fareBasis(trip) },
    { label: "Pricing version", value: PRICING_VERSION },
    {
      label: "Indicative price",
      value: isLargeGroup
        ? "On request (Custom quotation)"
        : estimate.amount !== null
        ? `${trip.service === "point-to-point" && estimate.km === null ? "From " : ""}${usd(estimate.amount)} per vehicle`
        : "On request",
    },
  ];
}

export function quoteMessage(trip: Trip) {
  return [
    "Hello GoChauffeur, I would like a confirmed quotation for my ride.",
    "",
    "*MY TRIP*",
    ...tripReview(trip).map(({ label, value }) => `${label}: ${value}`),
    "",
    "Please confirm availability and the confirmed quotation. Thank you!",
  ].join("\n");
}

export function whatsappUrl(number: string, message: string) {
  const digits = number.replace(/[\s+()-]/g, "");
  if (!/^[1-9]\d{6,14}$/.test(digits)) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

// Confirmed public business contact; deployments do not receive .env.local.
export function businessWhatsappUrl(message: string, number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER) {
  return whatsappUrl(number?.trim() || "94775088164", message);
}
