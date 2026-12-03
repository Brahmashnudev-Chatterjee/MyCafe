import { afterEach, describe, expect, it } from "vitest";
import { createCsrfToken, csrfProtection, sanitizeRequest } from "../middleware/security.js";

const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

function runCsrf(cookieToken, headerToken) {
  process.env.NODE_ENV = "development";
  const req = {
    method: "POST",
    cookies: cookieToken ? { cafe_rasa_csrf: cookieToken } : {},
    get: () => headerToken
  };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  let continued = false;
  csrfProtection(req, res, () => { continued = true; });
  return { res, continued };
}

describe("request security middleware", () => {
  it("requires matching cookie and header CSRF tokens for mutations", () => {
    const token = createCsrfToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(runCsrf(token, token).continued).toBe(true);
    expect(runCsrf(token, `${token}x`).res.statusCode).toBe(403);
    expect(runCsrf(undefined, undefined).res.statusCode).toBe(403);
  });

  it("strips Mongo operators from parsed bodies and query parameters", () => {
    const req = {
      body: { name: "Rasa", filter: { $ne: "" } },
      params: {},
      query: { status: "Open", $where: "true" }
    };
    sanitizeRequest(req, {}, () => {});
    expect(req.body).toEqual({ name: "Rasa", filter: {} });
    expect(req.sanitizedQuery).toEqual({ status: "Open" });
  });
});
