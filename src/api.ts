import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { Composio } from "@composio/core";

import { CACHE_DIR } from "./constants.ts";
import type { ToolDetail, ToolkitSlug } from "./types.ts";
import { asRecord, stringOrEmpty } from "./utils.ts";

type CoreRawTool = Record<string, unknown>;

export async function fetchToolkitDetails(
  toolkit: ToolkitSlug,
  composio: Composio
): Promise<ToolDetail[]> {
  const cacheFile = path.join(CACHE_DIR, `${toolkit}_tools.json`);
  if (process.env.REFRESH_TOOLS !== "1") {
    try {
      const cached = await readFile(cacheFile, "utf8");
      const parsed = JSON.parse(cached) as ToolDetail[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        console.log(`Using cached ${toolkit} tool details (${parsed.length})`);
        return parsed;
      }
    } catch {
      // Cache miss is expected on the first run.
    }
  }

  const rawTools = (await composio.tools.getRawComposioTools({
    toolkits: [toolkit],
    limit: 1000,
  })) as unknown as CoreRawTool[];

  const details = rawTools.map((raw) => normalizeCoreTool(raw, toolkit));
  await writeFile(cacheFile, JSON.stringify(details, null, 2), "utf8");
  return details;
}

function normalizeCoreTool(raw: CoreRawTool, toolkit: ToolkitSlug): ToolDetail {
  const record = asRecord(raw);

  const slug = stringOrEmpty(record.slug) || stringOrEmpty(record.name) || "unknown";
  const name = stringOrEmpty(record.name) || slug;
  const description = stringOrEmpty(record.description);

  const inputParameters =
    (record.inputParameters as Record<string, unknown> | undefined) ??
    (record.input_parameters as Record<string, unknown> | undefined) ??
    coerceSchemaObject(record.parameters) ??
    coerceSchemaObject(asRecord(record.schema).parameters);

  const outputParameters =
    (record.outputParameters as Record<string, unknown> | undefined) ??
    (record.output_parameters as Record<string, unknown> | undefined) ??
    coerceSchemaObject(record.output) ??
    coerceSchemaObject(record.returns) ??
    coerceSchemaObject(record.response) ??
    coerceSchemaObject(asRecord(record.schema).output) ??
    coerceSchemaObject(asRecord(record.schema).returns) ??
    coerceSchemaObject(asRecord(record.schema).response);

  const version = stringOrEmpty(record.version) || "latest";

  return {
    slug,
    name,
    description,
    toolkit: { slug: toolkit },
    input_parameters: inputParameters,
    output_parameters: outputParameters,
    version,
  };
}

function coerceSchemaObject(value: unknown): Record<string, unknown> | undefined {
  const schema = asRecord(value);
  const properties = asRecord(schema.properties);
  const required = Array.isArray(schema.required) ? schema.required : undefined;

  // We only return objects that look like JSON Schema objects for our collector.
  if (Object.keys(properties).length === 0) {
    return undefined;
  }

  const result: Record<string, unknown> = { properties };
  if (required) {
    result.required = required;
  }
  return result;
}
