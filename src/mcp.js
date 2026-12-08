/**
 * MCP server: exposes the tax data as tools over the Model Context Protocol
 * (Session 3). Tool inputs are validated with Zod; all queries go through
 * taxService so the MCP and REST layers share one implementation.
 */
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import * as taxService from "./taxService.js";

const SERVER_INFO = { name: "gov-tax-data", version: "1.0.0" };

function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function err(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Build a fresh McpServer (one per request in stateless HTTP mode). */
export function createMcpServer() {
  const server = new McpServer(SERVER_INFO);

  server.registerTool(
    "get_tax_rate",
    {
      title: "Get NY sales tax rate",
      description:
        "Look up the sales tax rate for a New York jurisdiction by name (e.g. 'Albany', " +
        "'New York City') or 4-digit reporting code (e.g. '0181'). Returns the combined " +
        "rate and its state/local/MCTD breakdown, from NY Publication 718.",
      inputSchema: z.object({
        jurisdiction: z
          .string()
          .min(1)
          .describe("Jurisdiction name or 4-digit reporting code"),
      }),
    },
    async ({ jurisdiction }) => {
      const juris = await taxService.findJurisdiction(jurisdiction);
      if (!juris) return err(`No NY jurisdiction matched '${jurisdiction}'`);
      return ok(juris);
    }
  );

  server.registerTool(
    "check_exemption",
    {
      title: "Check beverage tax exemption",
      description:
        "Determine whether a food/beverage product is subject to NY sales tax or exempt, " +
        "per Tax Bulletin TB-ST-65 (e.g. 'bottled water' is taxable, 'orange juice' is " +
        "exempt, 'sparkling apple cider' is taxable because it is carbonated).",
      inputSchema: z.object({
        product: z.string().min(1).describe("Product name, e.g. 'chocolate milk'"),
      }),
    },
    async ({ product }) => {
      const { rule, alternates } = await taxService.checkExemption(product);
      if (!rule) return err(`No TB-ST-65 beverage rule matched '${product}'`);
      return ok({
        product,
        category: rule.name,
        taxable: rule.taxable,
        conditions: rule.conditions,
        source: rule.source,
        alternate_categories: alternates.map((a) => a.name),
      });
    }
  );

  server.registerTool(
    "calculate_tax",
    {
      title: "Calculate sales tax for a product in a jurisdiction",
      description:
        "Look up the sales tax treatment of a food/beverage product in a specific NY " +
        "jurisdiction, combining the TB-ST-65 exemption rules with the Publication 718 " +
        "rate table. Optionally computes the tax on a price.",
      inputSchema: z.object({
        product: z.string().min(1).describe("Product name, e.g. 'energy drink'"),
        jurisdiction: z
          .string()
          .min(1)
          .describe("Jurisdiction name or 4-digit reporting code"),
        price: z
          .number()
          .positive()
          .optional()
          .describe("Optional pre-tax price in dollars"),
      }),
    },
    async ({ product, jurisdiction, price }) => {
      const started = Date.now();
      const result = await taxService.lookupProductTax({ product, jurisdiction, price });
      if (result.error) return err(result.error);
      return ok({ ...result, latency_ms: Date.now() - started });
    }
  );

  return server;
}
