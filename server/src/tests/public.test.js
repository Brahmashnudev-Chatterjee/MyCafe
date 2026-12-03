import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import Blog from "../models/Blog.js";
import Enquiry from "../models/Enquiry.js";

let mongo;
const app = createApp();

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
  process.env.CLIENT_URL = "http://localhost:5173";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  await Blog.deleteMany({});
  await Enquiry.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("Phase 2 public portal", () => {
  it("returns only published blogs", async () => {
    await Blog.create([
      { title: "Published story", slug: "published-story", summary: "A public story.", content: "Story body.", isPublished: true },
      { title: "Draft story", slug: "draft-story", summary: "A private draft.", content: "Draft body.", isPublished: false }
    ]);

    const response = await request(app).get("/api/v1/public/blogs");
    expect(response.status).toBe(200);
    expect(response.body.blogs).toHaveLength(1);
    expect(response.body.blogs[0].title).toBe("Published story");
  });

  it("validates and stores an enquiry", async () => {
    const invalid = await request(app).post("/api/v1/public/enquiries").send({ name: "A" });
    expect(invalid.status).toBe(422);

    const valid = await request(app).post("/api/v1/public/enquiries").send({
      name: "Café Guest",
      email: "guest@example.com",
      phone: "9876543210",
      subject: "Table booking",
      message: "I would like to enquire about a table."
    });
    expect(valid.status).toBe(201);
    expect(await Enquiry.countDocuments()).toBe(1);
  });
});
