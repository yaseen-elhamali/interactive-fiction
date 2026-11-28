import express from "express";
import { stories } from "./routes/stories.js";
import { scenes } from "./routes/scenes.js";
import { choices } from "./routes/choices.js";
import { plays } from "./routes/plays.js";
import { notFound, errorHandler } from "./errors.js";

export const app = express();

app.use(express.json());
app.use(express.static("public"));

app.use("/api/stories", stories);
app.use("/api/scenes", scenes);
app.use("/api/choices", choices);
app.use("/api/plays", plays);

// Order matters: the 404 layer after every route, the error handler last.
app.use(notFound);
app.use(errorHandler);
