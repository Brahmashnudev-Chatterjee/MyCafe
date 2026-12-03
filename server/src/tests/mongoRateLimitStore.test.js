import { describe, expect, it } from "vitest";
import { MongoRateLimitStore } from "../services/mongoRateLimitStore.js";

describe("shared Mongo rate-limit store", () => {
  it("increments atomically within fixed windows and resets in the next window", async () => {
    let now = 120_000;
    const documents = new Map();
    const collection = {
      async createIndex() {},
      async findOneAndUpdate({ _id }, update) {
        const document = documents.get(_id) || { _id, totalHits: 0 };
        document.totalHits += update.$inc.totalHits;
        if (!document.expiresAt) document.expiresAt = update.$setOnInsert.expiresAt;
        documents.set(_id, document);
        return { value: { ...document } };
      },
      async findOne({ _id }) {
        const document = documents.get(_id);
        return document ? { ...document } : null;
      },
      async updateOne({ _id, totalHits }, update) {
        const document = documents.get(_id);
        if (document && document.totalHits > totalHits.$gt) document.totalHits += update.$inc.totalHits;
      },
      async deleteOne({ _id }) {
        documents.delete(_id);
      }
    };
    const store = new MongoRateLimitStore({ getCollection: () => collection, now: () => now });
    store.init({ windowMs: 60_000 });

    expect(await store.increment("127.0.0.1")).toMatchObject({
      totalHits: 1,
      resetTime: new Date(180_000)
    });
    expect((await store.increment("127.0.0.1")).totalHits).toBe(2);
    const secondInstance = new MongoRateLimitStore({ getCollection: () => collection, now: () => now });
    secondInstance.init({ windowMs: 60_000 });
    expect((await secondInstance.increment("127.0.0.1")).totalHits).toBe(3);
    await secondInstance.decrement("127.0.0.1");
    expect((await store.get("127.0.0.1")).totalHits).toBe(2);

    now += 60_000;
    expect((await store.increment("127.0.0.1")).totalHits).toBe(1);
    await store.resetKey("127.0.0.1");
    expect(await store.get("127.0.0.1")).toBeUndefined();
  });
});
