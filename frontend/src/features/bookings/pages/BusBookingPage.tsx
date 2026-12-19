import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import DashboardHeader from "@/features/dashboard/components/DashboardHeader";
import DashboardFooter from "@/features/dashboard/components/DashboardFooter";
import { useLanguage } from "@/hooks/useLanguage";
import { getBusTrip, getBusTrips } from "../api/busTrips.api";

const money = (amount: number | string, currency: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(amount));
const errorMessage = (error: Error) =>
  isAxiosError(error) && typeof error.response?.data?.message === "string"
    ? error.response.data.message : "Unable to load trips. Please try again.";

function TripSeats({ id }: { id: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  const trip = useQuery({ queryKey: ["bus-trip", id], queryFn: () => getBusTrip(id) });
  if (trip.isPending) return <p role="status">Loading seats...</p>;
  if (trip.isError) return <div role="alert">{errorMessage(trip.error)} <button onClick={() => void trip.refetch()}>Retry</button></div>;
  const data = trip.data.data;
  const seats = data.seats.filter((seat) => selected.includes(seat.id) && seat.status === "AVAILABLE");
  return (
    <section className="space-y-4 rounded-lg border border-border p-5" aria-label="Trip seats">
      <h3 className="text-lg font-semibold">Seats: {data.sourceCity} to {data.destinationCity}</h3>
      <p>Held and booked seats are unavailable.</p>
      <div className="grid max-w-sm grid-cols-4 gap-3">
        {data.seats.map((seat) => (
          <button key={seat.id} type="button" disabled={seat.status !== "AVAILABLE" || data.status !== "SCHEDULED" || new Date(data.departureAt) <= new Date()}
            aria-pressed={seats.some((item) => item.id === seat.id)} aria-label={`Seat ${seat.seatNumber}, ${seat.status.toLowerCase()}`}
            className={`rounded border p-3 disabled:opacity-40 ${selected.includes(seat.id) ? "bg-primary text-primary-foreground" : "bg-card"}`}
            onClick={() => setSelected((previous) => previous.includes(seat.id) ? previous.filter((value) => value !== seat.id) : [...previous, seat.id])}>
            {seat.seatNumber}
          </button>
        ))}
      </div>
      {data.seats.length === 0 && <p>No seats available.</p>}
      <p>Selected seats: {seats.map((seat) => seat.seatNumber).join(", ") || "None"}</p>
      <p className="font-semibold">Total: {money(seats.length * Number(data.pricePerSeat), data.currency)}</p>
      <p className="text-sm text-muted-foreground">Seat selection is a preview. Seats have not been reserved.</p>
    </section>
  );
}

export default function BusBookingPage() {
  const language = useLanguage();
  const [filters, setFilters] = useState({ sourceCity: "", destinationCity: "" });
  const [page, setPage] = useState(1);
  const [tripId, setTripId] = useState<string | null>(null);
  const trips = useQuery({ queryKey: ["bus-trips", page, filters], queryFn: () => getBusTrips(page, filters.sourceCity, filters.destinationCity) });
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setFilters({ sourceCity: String(form.get("sourceCity") ?? "").trim(), destinationCity: String(form.get("destinationCity") ?? "").trim() });
    setPage(1);
    setTripId(null);
  };
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <DashboardHeader t={language.t} />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8">
        <h2 className="text-2xl font-bold">Bus Booking</h2>
        <form onSubmit={search} className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1">From<input name="sourceCity" maxLength={100} placeholder="Source city" className="rounded border border-input bg-background p-2" /></label>
          <label className="flex flex-col gap-1">To<input name="destinationCity" maxLength={100} placeholder="Destination city" className="rounded border border-input bg-background p-2" /></label>
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground">Search trips</button>
        </form>
        {trips.isPending && <p role="status">Loading bus trips...</p>}
        {trips.isError && <div role="alert">{errorMessage(trips.error)} <button onClick={() => void trips.refetch()}>Retry</button></div>}
        {trips.data && <>
          {trips.data.data.length === 0 && <p>No scheduled trips found.</p>}
          {trips.data.data.map((trip) => (
            <article key={trip.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-5">
              <div className="space-y-1">
                <h3 className="font-semibold">{trip.sourceCity} to {trip.destinationCity}</h3>
                <p>{trip.bus.busNumber} · {trip.bus.busType.replaceAll("_", " ")}</p>
                <p>Departure: {new Date(trip.departureAt).toLocaleString()}</p>
                <p>Arrival: {new Date(trip.arrivalAt).toLocaleString()}</p>
                <p>{money(trip.pricePerSeat, trip.currency)} per seat</p>
              </div>
              <button type="button" disabled={!trip.bus.isActive || new Date(trip.departureAt) <= new Date()} aria-expanded={tripId === trip.id}
                className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-40" onClick={() => setTripId(tripId === trip.id ? null : trip.id)}>View seats</button>
            </article>
          ))}
          <nav aria-label="Trip pages" className="flex items-center gap-4">
            <button disabled={page === 1 || trips.isFetching} onClick={() => { setPage(page - 1); setTripId(null); }}>Previous</button>
            <span>Page {page} of {Math.max(1, trips.data.pagination.totalPages)}</span>
            <button disabled={!trips.data.pagination.hasNextPage || trips.isFetching} onClick={() => { setPage(page + 1); setTripId(null); }}>Next</button>
          </nav>
        </>}
        {tripId && <TripSeats key={tripId} id={tripId} />}
      </main>
      <DashboardFooter language={language} />
    </div>
  );
}
