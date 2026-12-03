import { createClient } from "redis";

const memoryCache = new Map();
let redisClient;
let redisUnavailable = false;

function memoryGet(key) {
  const entry = memoryCache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

async function getRedisClient() {
  if (!process.env.REDIS_URL || redisUnavailable) return null;
  if (!redisClient) {
    redisClient = createClient({ url: process.env.REDIS_URL });
    redisClient.on("error", () => { redisUnavailable = true; });
    try {
      await redisClient.connect();
    } catch {
      redisUnavailable = true;
      redisClient = null;
      return null;
    }
  }
  return redisClient;
}

export async function getAnalyticsCache(key) {
  const client = await getRedisClient();
  if (client) {
    try {
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    } catch {
      redisUnavailable = true;
    }
  }
  return memoryGet(key);
}

export async function setAnalyticsCache(key, value, ttlSeconds = 60) {
  const client = await getRedisClient();
  if (client) {
    try {
      await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
      return;
    } catch {
      redisUnavailable = true;
    }
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function invalidateAnalyticsCache() {
  memoryCache.clear();
  const client = await getRedisClient();
  if (!client) return;
  try {
    for await (const key of client.scanIterator({ MATCH: "cafe-rasa:analytics:*" })) {
      await client.del(key);
    }
  } catch {
    redisUnavailable = true;
  }
}

export function resetAnalyticsCacheForTests() {
  memoryCache.clear();
}
