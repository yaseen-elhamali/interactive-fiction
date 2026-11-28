import { HttpError } from "./errors.js";

// req.params and req.query are always strings: convert, then check.
export function toId(value, name = "id") {
  const isTextOrNumber = typeof value === "string" || typeof value === "number";
  const id = Number(value);
  if (!isTextOrNumber || !Number.isInteger(id) || id < 1) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }
  return id;
}

export function requiredText(value, name, max) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, `${name} is required`);
  }
  if (value.length > max) {
    throw new HttpError(400, `${name} must be at most ${max} characters`);
  }
  return value.trim();
}

// For PATCH: a field that is absent stays undefined, and Prisma leaves it alone.
export function optionalText(value, name, max) {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, `${name} must be a string`);
  }
  if (value.length > max) {
    throw new HttpError(400, `${name} must be at most ${max} characters`);
  }
  return value.trim();
}

export function optionalBoolean(value, name) {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw new HttpError(400, `${name} must be true or false`);
  }
  return value;
}
