/**
 * Express entry point: serves the HTML front end from public/ and the
 * REST API under /api/rates.
 *
 * Usage:
 *     npm run initdb   # load raw_tax_rates.csv into MongoDB first
 *     npm run dev      # start with auto-reload
 */
import "dotenv/config";
import express from "express";

import ratesRouter from "./src/routes/rates.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static("public"));
app.use("/api/rates", ratesRouter);

// Central error handler so controllers can just call next(err)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

app.listen(PORT, () => {
  console.log(`Gov Tax API listening on http://localhost:${PORT}`);
});
