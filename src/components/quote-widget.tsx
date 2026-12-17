"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { allowances, services, usd, vehicles, getSmallestSuitableVehicle, isVehicleSuitable, type Service } from "@/lib/prices";
import { estimateQuote, fareBasis, fixedAirportFare, numberInRange, quoteMessage, tripReview, type Trip } from "@/lib/quote";
import { track } from "@/lib/analytics";
import { useRouteDistance } from "./use-route-distance";
import { DatePicker } from "./date-picker";
import { VehicleSelect } from "./vehicle-select";
import { LocationInput } from "./location-input";
import { EnquiryButton } from "./enquiry";

export function QuoteWidget() {
  const search = useSearchParams();
  const initial = search.get("service");
  return <Planner key={initial} initial={services.some((s) => s.id === initial) ? initial as Service : "multi-day"} />;
}

function Planner({ initial }: { initial: Service }) {
  const id = useId();
  const [service, setService] = useState<Service>(initial);
  const [vehicleId, setVehicleId] = useState("comfort");
  const [days, setDays] = useState("5");
  const [travellers, setTravellers] = useState("2");
  const [pickup, setPickup] = useState("");
  const [airportDropoff, setAirportDropoff] = useState(false);
  const [stops, setStops] = useState<Trip["stops"]>();
  const [hours, setHours] = useState(allowances.dayHours);
  const [destination, setDestination] = useState("");
  const [pickupPlaceId, setPickupPlaceId] = useState<string>();
  const [destinationPlaceId, setDestinationPlaceId] = useState<string>();
  const [date, setDate] = useState("");
  const [vehicleNotice, setVehicleNotice] = useState<string | null>(null);

  const vehicle = vehicles.find((v) => v.id === vehicleId) || vehicles[1];

  const t = Number(travellers);
  const isPositiveIntTravellers = travellers.trim() !== "" && Number.isInteger(t) && t > 0;
  const isLargeGroup = isPositiveIntTravellers && t > 10;
  const validTravellers = isPositiveIntTravellers;

  const validDays = service === "multi-day" ? numberInRange(days, 2, 30) : true;
  const isSingleDayDuration = service === "multi-day" && days.trim() === "1";

  const plan = { service, vehicle, days, travellers, pickup, destination, date, pickupPlaceId, destinationPlaceId, stops, airportDropoff, hours };
  const route = useRouteDistance(plan);
  const trip = { ...plan, distanceKm: route.distanceKm };
  const estimate = estimateQuote(trip);

  function select(next: Service) {
    if (next === service) return;
    if (service === "airport" || next === "airport") {
      setAirportDropoff(false);
      setPickup("");
      setPickupPlaceId(undefined);
      setDestination("");
      setDestinationPlaceId(undefined);
      setStops(undefined);
    }
    setService(next);
    track("widget_service_select", { service: next });
  }

  function handleTravellersChange(val: string) {
    setTravellers(val);
    const n = Number(val);
    const isValid = val.trim() !== "" && Number.isInteger(n) && n > 0;
    if (!isValid) {
      setVehicleNotice(null);
      return;
    }

    if (n > 10) {
      if (vehicleId !== "luxury") {
        setVehicleNotice("Groups above 10 travellers require a custom quotation or multi-vehicle arrangement.");
      }
      return;
    }

    const currentVehicle = vehicles.find((v) => v.id === vehicleId);
    if (currentVehicle && !isVehicleSuitable(currentVehicle, n).suitable) {
      // Current vehicle is unsuitable -> auto-select smallest suitable alternative
      const alternative = getSmallestSuitableVehicle(n);
      if (alternative) {
        setVehicleId(alternative.id);
        setVehicleNotice("We've updated your vehicle selection to comfortably accommodate your group.");
      }
    } else {
      // Keep the selection while it remains within the category’s passenger range.
      setVehicleNotice(null);
    }
  }

  function handleVehicleChange(newId: string) {
    setVehicleId(newId);
    setVehicleNotice(null);
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % services.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + services.length - 1) % services.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = services.length - 1;
    else return;
    event.preventDefault();
    select(services[next].id);
    document.getElementById(`${id}-${services[next].id}`)?.focus();
  }

  const message = quoteMessage(trip);

  function saveTrip(next: Trip) {
    setAirportDropoff(!!next.airportDropoff);
    setPickupPlaceId(next.pickupPlaceId);
    setPickup(next.pickup);
    setStops(next.stops);
    setHours(next.hours ?? allowances.dayHours);
    setDestinationPlaceId(next.destinationPlaceId);
    setService(next.service);
    setVehicleId(next.vehicle.id);
    setDays(next.days);
    setTravellers(next.travellers);
    setVehicleNotice(null);
    setDestination(next.destination);
    setDate(next.date);
  }

  const canProceed = isPositiveIntTravellers && (service !== "day" || (hours >= allowances.dayHours && hours <= allowances.maxDayHours && Number.isInteger(hours * 2))) && (service !== "multi-day" || validDays);

  return (
    <div className="quote-widget" id="services" aria-labelledby={`${id}-title`} data-lenis-prevent>
      <div className="widget-lead">
        <h2 id={`${id}-title`}>Plan your ride.</h2>
        <p className="widget-intro">Tell us the basics. We’ll send you a confirmed quotation on WhatsApp.</p>
        <div className="service-tabs" role="tablist" aria-label="Choose your service">
          {services.map((s, index) => (
            <button
              key={s.id}
              id={`${id}-${s.id}`}
              role="tab"
              aria-selected={service === s.id}
              aria-controls={`${id}-panel`}
              tabIndex={service === s.id ? 0 : -1}
              onKeyDown={(e) => keyboard(e, index)}
              onClick={() => select(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${service}`}>
        <div className="widget-fields">
          {service === "airport" && <button className="text-action field-full" type="button" onClick={() => {
            setAirportDropoff(!airportDropoff);
            setPickup(destination);
            setPickupPlaceId(destinationPlaceId);
            setDestination(pickup);
            setDestinationPlaceId(pickupPlaceId);
          }}>{airportDropoff ? "Switch to airport pickup" : "Switch to airport drop-off"}</button>}
          <LocationInput
            autoSelectAirport={service === "airport" && !airportDropoff}
            label={service === "airport" && !airportDropoff ? "Pickup airport" : "Pickup"}
            value={pickup}
            onChange={(value, placeId) => { setPickup(value); setPickupPlaceId(placeId); }}
            placeholder="Hotel, city or airport"
          />
          <LocationInput
            key={service}
            autoSelectAirport={service === "airport" && airportDropoff}
            label={service === "multi-day" ? "Places you want to see" : service === "airport" ? airportDropoff ? "Drop-off airport" : "Drop-off hotel or area" : "Destination"}
            value={destination}
            stops={stops}
            onChange={(value, placeId, selected) => { setDestination(value); setDestinationPlaceId(placeId); setStops(selected); }}
            placeholder={service === "multi-day" ? "e.g. Sigiriya, Kandy, Ella" : "Hotel, city or area"}
            multiple={service !== "airport"}
          />
          {service === "day" && <div className="field field-full">
            <label htmlFor={`${id}-hours`}>Hours</label>
            <input id={`${id}-hours`} aria-describedby={`${id}-hours-help`} type="number" min={allowances.dayHours} max={allowances.maxDayHours} step="0.5" value={hours || ""} onChange={e => setHours(Number(e.target.value))} />
            <span className="location-hint" id={`${id}-hours-help`}>{allowances.dayHours} hours included. Add up to {allowances.maxDayHours - allowances.dayHours} hours in 30-minute steps.</span>
          </div>}
          <DatePicker
            className={service !== "multi-day" ? "field-date" : ""}
            label={service === "multi-day" ? "Start date" : "Date"}
            value={date}
            onChange={setDate}
          />
          {service === "multi-day" ? (
            <label className="field field-small">
              Days
              <input
                type="number"
                min="2"
                max="30"
                inputMode="numeric"
                value={days}
                aria-invalid={!validDays}
                aria-describedby={!validDays ? `${id}-days-error` : undefined}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
          ) : null}
          <label className="field field-small">
            Travellers
            <input
              type="number"
              min="1"
              max="20"
              inputMode="numeric"
              value={travellers}
              aria-invalid={!validTravellers}
              aria-describedby={!validTravellers ? `${id}-travellers-error` : undefined}
              onChange={(e) => handleTravellersChange(e.target.value)}
            />
          </label>
          <div className="field field-full">
            <label htmlFor={`${id}-vehicle`}>Vehicle</label>
            <VehicleSelect
              id={`${id}-vehicle`}
              value={vehicleId}
              onChange={handleVehicleChange}
              travellers={travellers}
            />
            {vehicleNotice && (
              <div className="vehicle-auto-update-notice" role="status" aria-live="polite">
                {vehicleNotice}
              </div>
            )}
          </div>
        </div>

        {service === "multi-day" && isSingleDayDuration ? (
          <p id={`${id}-days-error`} className="field-error">
            Multi-day tours require at least 2 consecutive days. For a single day, please select
            <button type="button" className="field-error-action" onClick={() => select("day")}>
              Chauffeur for a day
            </button>
            .
          </p>
        ) : service === "multi-day" && !validDays ? (
          <p id={`${id}-days-error`} className="field-error">
            Choose 2–30 whole days for an estimate. You can still enquire.
          </p>
        ) : null}

        {!isPositiveIntTravellers ? (
          <p id={`${id}-travellers-error`} className="field-error">
            Validation error: Please enter a positive whole number of travellers.
          </p>
        ) : isLargeGroup ? (
          <p id={`${id}-travellers-error`} className="field-error" style={{ color: "var(--forest)" }}>
            Groups of 11 or more travellers require a custom quotation or multi-vehicle arrangement.
          </p>
        ) : null}

        {!fixedAirportFare(trip) && <p className="small-note" role="status">{route.status}</p>}
        <div className="quote-estimate" aria-live="polite" aria-atomic="true">
          <div>
            <span className="estimate-detail">
              {isLargeGroup ? "Groups of 11+ · Custom quotation" : !validDays ? "Choose 2–30 days" : fareBasis(trip)}
            </span>
            <strong>
              {isLargeGroup
                ? "On request"
                : service === "point-to-point" && route.distanceKm === null && estimate.amount !== null
                ? "From "
                : ""}
              {!isLargeGroup ? usd(estimate.amount) : null}
            </strong>
          </div>
          <span className="estimate-payment">
            10% to secure your booking.<br />Balance at pickup.
          </span>
        </div>

        <EnquiryButton
          className="action widget-submit"
          location="widget"
          message={message}
          review={tripReview(trip)}
          trip={trip}
          onSaveTrip={saveTrip}
          disabled={!canProceed || route.loading}
          lead={{
            service,
            vehicle: vehicle.name,
            days: service === "multi-day" && validDays ? Number(days) : null,
            estimate_usd: estimate.amount,
          }}
        >
          Review my ride
        </EnquiryButton>
        <p className="widget-disclaimer">
          Indicative price per vehicle, not per person. Your confirmed quotation is final. Opening WhatsApp does not confirm a booking.
        </p>
      </div>
    </div>
  );
}
