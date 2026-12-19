import api from "@/services/apiClient";

export type BusTrip = {
  id: string;
  sourceCity: string;
  destinationCity: string;
  departureAt: string;
  arrivalAt: string;
  pricePerSeat: string | number;
  currency: string;
  status: string;
  bus: { busNumber: string; busType: string; isActive: boolean };
};
export type BusTripDetails = BusTrip & {
  seats: { id: string; seatNumber: string; status: string }[];
};
export const getBusTrips = (page: number, sourceCity: string, destinationCity: string) =>
  api.get<{ data: BusTrip[]; pagination: { totalPages: number; hasNextPage: boolean } }>("/bus-trips", {
    params: { page, limit: 10, status: "SCHEDULED", ...(sourceCity && { sourceCity }), ...(destinationCity && { destinationCity }) },
  });
export const getBusTrip = (id: string) => api.get<{ data: BusTripDetails }>(`/bus-trips/${id}`);
