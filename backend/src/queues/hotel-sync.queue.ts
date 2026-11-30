import type { SearchArea } from "../services/nominatim.service.js";
import { Queue } from "bullmq";
import { connection } from "../config/redisConnection.js";

export type HotelSyncJobData = {
  areaId: string;
  city: string;
  state: string;
  country: string;
  searchArea?: SearchArea;
};

export const hotelSyncQueue = new Queue<HotelSyncJobData>(
  "hotel-sync",
  {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
      removeOnComplete: {
        count: 1000,
      },
      removeOnFail: {
        count: 5000,
      },
    },
  },
);