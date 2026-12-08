/**
 * Express entry point: serves the HTML front end from public/, the REST API
 * under /api, and the MCP tool interface at POST /mcp.
 *
 * Usage:
 *     npm run initdb   # load Pub 718 rates + TB-ST-65 rules into MongoDB
 *     npm run dev      # start with auto-reload
 *
 * Verify the MCP endpoint with MCP Inspector:
 *     npx @modelcontextprotocol/inspector
 *     -> transport "Streamable HTTP", URL http://localhost:3000/mcp
 */
import "dotenv/config";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import express from "express";

import { lookupTax } from "./src/controllers/ratesController.js";
import { createMcpServer } from "./src/mcp.js";
import ratesRouter from "./src/routes/rates.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static("public"));

// REST API (used by the front end)
app.use("/api/rates", ratesRouter);
app.get("/api/tax", lookupTax);

// MCP endpoint — stateless: a fresh server + transport per request, so
// concurrent clients (MCP Inspector, Claude Desktop) never share state.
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

// Central error handler so controllers can just call next(err)
app.use((err, req, res, next) => {
  console.error(err);
  if (!res.headersSent) res.status(500).json({ error: "internal server error" });
});

app.listen(PORT, () => {
  console.log(`Gov Tax API listening on http://localhost:${PORT}`);
  console.log(`MCP endpoint: POST http://localhost:${PORT}/mcp`);
});
