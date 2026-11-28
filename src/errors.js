export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Reached only when no route answered.
export function notFound(req, res) {
  res.status(404).json({ error: "not found" });
}

// Four arguments: this is how Express recognises an error handler.
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  // Prisma: unique constraint failed
  if (err.code === "P2002") {
    return res.status(409).json({ error: "this name is already used, choose another one" });
  }

  // Prisma: the record to read, update or delete does not exist
  if (err.code === "P2025") {
    return res.status(404).json({ error: "not found" });
  }

  // express.json() could not parse the body
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "the body is not valid JSON" });
  }

  console.error(err);
  res.status(500).json({ error: "internal server error" });
}
