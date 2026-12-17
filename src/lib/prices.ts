export const PRICING_VERSION = "2026-12-13.1";

export const services = [
  { id: "airport", label: "Airport transfer", short: "Airport transfer" },
  { id: "point-to-point", label: "Point-to-point", short: "Point-to-point" },
  { id: "day", label: "Chauffeur for a day", short: "Day hire" },
  { id: "multi-day", label: "Multi-day tour", short: "Multi-day tour" },
] as const;

export type Service = (typeof services)[number]["id"];

export type Vehicle = {
  id: string;
  name: string;
  seats: string;
  suitability: string;
  minTravellers: number;
  maxTravellers: number | null;
  multiDay: number | null;
  day: number | null;
  airport: number | null;
  transferBase: number | null;
  perKm: number | null;
  minimum: number | null;
  tourExcessPerKm: number | null;
  overtimePerHour: number | null;
  airportWaitingPer30Min: number | null;
};

export const allowances = {
  multiDayKm: 120,
  dayKm: 100,
  dayHours: 10,
  maxDayHours: 12,
  airportMaxKm: 250,
  airportWaitingFreeMinutes: 60,
};

// Only approved Google Place IDs qualify. An empty list enables no fixed fares.
export const centralColomboIds = (process.env.NEXT_PUBLIC_CENTRAL_COLOMBO_PLACE_IDS ?? "")
  .split(",").map(id => id.trim()).filter(Boolean);

export function perKmUsd(rate: number | null) {
  return rate === null ? "On request" : `US$${rate.toFixed(2)}`;
}

export const vehicles: Vehicle[] = [
  {
    id: "economy",
    name: "Economy",
    seats: "1–2",
    suitability: "1–2 guests; about 2 medium suitcases",
    minTravellers: 1,
    maxTravellers: 2,
    multiDay: 60,
    day: 65,
    airport: 20,
    transferBase: 4,
    perKm: 0.35,
    minimum: 10,
    tourExcessPerKm: 0.35,
    overtimePerHour: 5,
    airportWaitingPer30Min: 3,
  },
  {
    id: "comfort",
    name: "Comfort Sedan",
    seats: "1–3",
    suitability: "1–3, depending on luggage",
    minTravellers: 1,
    maxTravellers: 3,
    multiDay: 70,
    day: 80,
    airport: 25,
    transferBase: 5,
    perKm: 0.40,
    minimum: 12,
    tourExcessPerKm: 0.40,
    overtimePerHour: 5,
    airportWaitingPer30Min: 3,
  },
  {
    id: "suv",
    name: "Comfort SUV",
    seats: "1–3",
    suitability: "1–3 with luggage",
    minTravellers: 1,
    maxTravellers: 3,
    multiDay: 95,
    day: 100,
    airport: 35,
    transferBase: 7,
    perKm: 0.45,
    minimum: 18,
    tourExcessPerKm: 0.45,
    overtimePerHour: 7,
    airportWaitingPer30Min: 3,
  },
  {
    id: "family",
    name: "Family MPV / Van",
    seats: "4–6",
    suitability: "4–6, depending on seating/luggage",
    minTravellers: 4,
    maxTravellers: 6,
    multiDay: 105,
    day: 110,
    airport: 40,
    transferBase: 8,
    perKm: 0.55,
    minimum: 22,
    tourExcessPerKm: 0.50,
    overtimePerHour: 7,
    airportWaitingPer30Min: 5,
  },
  {
    id: "group",
    name: "Group Van",
    seats: "7–10",
    suitability: "7–10, depending on seating/luggage",
    minTravellers: 7,
    maxTravellers: 10,
    multiDay: 130,
    day: 135,
    airport: 50,
    transferBase: 10,
    perKm: 0.70,
    minimum: 30,
    tourExcessPerKm: 0.75,
    overtimePerHour: 7,
    airportWaitingPer30Min: 5,
  },
  {
    id: "luxury",
    name: "Executive / Luxury",
    seats: "On request",
    suitability: "Custom verified capacity",
    minTravellers: 1,
    maxTravellers: null,
    multiDay: null,
    day: null,
    airport: null,
    transferBase: null,
    perKm: null,
    minimum: null,
    tourExcessPerKm: null,
    overtimePerHour: null,
    airportWaitingPer30Min: null,
  },
];

export function usd(amount: number | null) {
  return amount === null ? "On request" : `US$${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function isVehicleSuitable(vehicle: Vehicle, travellerCount: number): { suitable: boolean; reason?: string } {
  if (vehicle.id === "luxury") {
    return { suitable: true };
  }
  if (travellerCount > 10) {
    return { suitable: false, reason: `Not suitable for ${travellerCount} travellers (Groups above 10 require custom quote)` };
  }
  if (travellerCount < vehicle.minTravellers || (vehicle.maxTravellers !== null && travellerCount > vehicle.maxTravellers)) {
    return { suitable: false, reason: `Not suitable for ${travellerCount} travellers` };
  }
  return { suitable: true };
}

export function getSmallestSuitableVehicle(travellerCount: number): Vehicle | null {
  if (travellerCount > 10) return null;
  const standardVehicles = vehicles.filter((v) => v.maxTravellers !== null);
  for (const v of standardVehicles) {
    if (isVehicleSuitable(v, travellerCount).suitable) {
      return v;
    }
  }
  return null;
}
