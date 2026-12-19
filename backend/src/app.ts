import express from "express";
import type { Request, Response } from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import travellerRouter from "./routes/travellerRouter.js";
import hotelRouter from "./routes/hotelRouter.js";
import busRouter from "./routes/bus.routes.js";
import busTripRouter from "./routes/bus-trip.routes.js";
import adminRouter from "./routes/admin.routes.js";

dotenv.config();

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);

const PORT = process.env.PORT || 5000;

app.get("/", (req: Request, res: Response) => {
  res.send("hey it's working");
});

app.use("/api/traveller", travellerRouter);
app.use("/api/hotels", hotelRouter);
app.use("/api/buses", busRouter);
app.use("/api/admin", adminRouter);
app.use("/api/bus-trips", busTripRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
