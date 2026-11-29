import { Queue } from "bullmq";
import { connection } from "../config/redis.js";

export type HotelSyncJobData = {
  areaId: string;
  city: string;
  state: string;
  country: string;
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