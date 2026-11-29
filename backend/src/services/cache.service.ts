import { cacheConnection } from "../config/redisConnection.js";

export const cacheService = {
  async get<T>(key: string): Promise<T | null> {
    const cachedData = await cacheConnection.get(key);

    if (!cachedData) {
      return null;
    }

    return JSON.parse(cachedData) as T;
  },

  async set<T>(key: string, data: T, ttlSeconds: number = 3600): Promise<void> {
    await cacheConnection.set(key, JSON.stringify(data), "EX", ttlSeconds);
  },

  async delete(key: string): Promise<void> {
    await cacheConnection.del(key);
  },
};
