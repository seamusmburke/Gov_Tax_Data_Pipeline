import "dotenv/config";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import express from "express";
import { getDb } from "./db.js";

import { lookupTax } from "./src/controllers/ratesController.js";
import { createMcpServer } from "./src/mcp.js";
import ratesRouter from "./src/routes/rates.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static("public"));

// REST API 
app.use("/api/rates", ratesRouter);
app.get("/api/tax", lookupTax);

// MCP endpoint 
app.post("/mcp", async (req, res, next) => {
  try {
    const server = createMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    next(err);
  }
});

// Stateless MCP has no SSE stream or session to manage
for (const method of ["get", "delete"] ) {
  app[method]("/mcp", (req, res) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed. POST JSON-RPC to /mcp." },
      id: null,
    });
  });
}

// Central error handler so controllers can just call next
app.use((err, req, res, next) => {
  console.error(err);
  if (!res.headersSent) res.status(500).json({ error: "internal server error" });
});
console.time("db warmup");
await getDb().command({ ping: 1 }); // connect now, not on the first request
console.timeEnd("db warmup");

app.listen(PORT, () => {
  console.log(`Gov Tax API listening on http://localhost:${PORT}`);
  console.log(`MCP endpoint: POST http://localhost:${PORT}/mcp`);
});
