import mongoose from "mongoose";

export class MongoRateLimitStore {
  constructor({ getCollection = () => mongoose.connection.collection("express_rate_limits"), now = Date.now } = {}) {
    this.getCollection = getCollection;
    this.now = now;
    this.windowMs = 0;
    this.indexPromise = null;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  bucketFor(key) {
    if (!this.windowMs) throw new Error("Rate-limit store must be initialized before use");
    const bucket = Math.floor(this.now() / this.windowMs);
    const resetTime = new Date((bucket + 1) * this.windowMs);
    return { id: `${key}:${bucket}`, resetTime };
  }

  async ensureExpiryIndex(collection) {
    if (!this.indexPromise) {
      this.indexPromise = collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    }
    await this.indexPromise;
  }

  async increment(key) {
    const collection = this.getCollection();
    await this.ensureExpiryIndex(collection);
    const { id, resetTime } = this.bucketFor(key);
    const update = {
      $inc: { totalHits: 1 },
      $setOnInsert: { expiresAt: new Date(resetTime.getTime() + this.windowMs) }
    };
    let result;
    try {
      result = await collection.findOneAndUpdate(
        { _id: id },
        update,
        { upsert: true, returnDocument: "after" }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      result = await collection.findOneAndUpdate({ _id: id }, { $inc: { totalHits: 1 } }, { returnDocument: "after" });
    }
    const record = result && Object.prototype.hasOwnProperty.call(result, "value") ? result.value : result;
    if (!record) throw new Error("Failed to increment shared rate-limit counter");
    return { totalHits: record.totalHits, resetTime };
  }

  async decrement(key) {
    const { id } = this.bucketFor(key);
    await this.getCollection().updateOne({ _id: id, totalHits: { $gt: 0 } }, { $inc: { totalHits: -1 } });
  }

  async get(key) {
    const { id, resetTime } = this.bucketFor(key);
    const record = await this.getCollection().findOne({ _id: id });
    return record ? { totalHits: record.totalHits, resetTime } : undefined;
  }

  async resetKey(key) {
    const { id } = this.bucketFor(key);
    await this.getCollection().deleteOne({ _id: id });
  }

  async shutdown() {}
}
