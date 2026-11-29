import { hotelSyncQueue } from "../queues/hotel-sync.queue.js";
import type { HotelSyncJobData } from "../queues/hotel-sync.queue.js";

export async function enqueueHotelSync(
  data: HotelSyncJobData,
) {
  const jobId = `hotel-sync-${data.areaId}`;

  const existingJob = await hotelSyncQueue.getJob(jobId);

  if (existingJob) {
    const status = await existingJob.getState();

    if (
      status === "waiting" ||
      status === "active" ||
      status === "delayed" ||
      status === "waiting-children"
    ) {
      return {
        queued: false,
        reason: "sync-already-queued-or-running",
      };
    }

    // Remove completed or failed job so a fresh sync
    // can be queued for this destination.
    await existingJob.remove();
  }

  await hotelSyncQueue.add("sync-hotels", data, {
    jobId,
  });

  return {
    queued: true,
    jobId,
  };
}