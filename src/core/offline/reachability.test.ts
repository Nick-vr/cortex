import { ClientResponseError } from "pocketbase";
import { describe, expect, it } from "vitest";
import { isClientError, isTransportError } from "./reachability";

describe("error classification", () => {
  it("classifies transport errors separately from HTTP responses", () => {
    expect(isTransportError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isTransportError({ status: 0 })).toBe(true);
    expect(isTransportError({ name: "AbortError" })).toBe(true);
    expect(isTransportError(new ClientResponseError({ status: 401 }))).toBe(false);
    expect(isTransportError(new ClientResponseError({ status: 502 }))).toBe(false);
  });

  it("identifies non-retryable 4xx client errors", () => {
    expect(isClientError(new ClientResponseError({ status: 400 }))).toBe(true);
    expect(isClientError(new ClientResponseError({ status: 401 }))).toBe(true);
    expect(isClientError(new ClientResponseError({ status: 404 }))).toBe(true);
    expect(isClientError(new ClientResponseError({ status: 429 }))).toBe(false);
    expect(isClientError(new ClientResponseError({ status: 500 }))).toBe(false);
    expect(isClientError({ status: 0 })).toBe(false);
  });
});
