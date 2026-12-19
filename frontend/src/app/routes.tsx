import type { RouteObject } from "react-router-dom";
import HomePage from "@/features/home/pages/HomePage";
import UserDashboardPage from "@/features/dashboard/pages/UserDashboardPage";
import GuidesPage from "@/features/guides/pages/GuidesPage";
import HotelsPage from "@/features/hotels/pages/HotelsPage";
import HotelMap from "@/features/hotels/components/HotelMap";
import AdminDashboardPage from "@/features/admin/pages/AdminDashboardPage";
import AdminLoginPage from "@/features/admin/pages/AdminLoginPage";
import DealsPage from "@/features/deals/pages/DealsPage";
import BusBookingPage from "@/features/bookings/pages/BusBookingPage";
export const routes: RouteObject[] = [
  { path: "/", element: <HomePage /> },
  { path: "/user/dashboard", element: <UserDashboardPage /> },
  { path: "/user/guide", element: <GuidesPage /> },
  { path: "/user/hotel", element: <HotelsPage /> },
  { path: "/user/hotel/map", element: <HotelMap /> },
  { path: "/user/deals", element: <DealsPage /> },
  { path: "/user/bus", element: <BusBookingPage /> },
  { path: "/admin/dashboard", element: <AdminDashboardPage /> },
  { path: "/admin/login", element: <AdminLoginPage /> },
];
