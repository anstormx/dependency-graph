import {
  DISCOVERY_VERBS,
  LOW_SIGNAL_INPUTS,
  PATH_WRAPPER_SEGMENTS,
  TOKEN_SYNONYMS,
  VALUE_HINT_TOKENS,
} from "./constants.ts";
import type { ParameterField, ProviderLink, ToolDetail, ToolRecord } from "./types.ts";
import {
  asRecord,
  booleanOrDefault,
  dedupeStrings,
  isObject,
  stringOrEmpty,
} from "./utils.ts";

export function normalizeTool(tool: ToolDetail): ToolRecord {
  const name = tool.name ?? tool.slug;
  const description = tool.description ?? "";
  const inputs = collectParameterFields(tool.input_parameters ?? {});
  const outputs = collectParameterFields(tool.output_parameters ?? {}, false);

  return {
    slug: tool.slug,
    name,
    description,
    toolkit: tool.toolkit.slug,
    version: tool.version ?? "latest",
    inputs,
    requiredInputs: inputs.filter((input) => input.required && !input.isLowSignal),
    outputs,
    searchableText: [tool.slug, name, description, ...inputs.map((input) => input.path)].join(" "),
  };
}

export function inferProviders(
  input: ParameterField,
  consumer: ToolRecord,
  tools: ToolRecord[]
): ProviderLink[] {
  const candidates: ProviderLink[] = [];

  for (const tool of tools) {
    if (tool.slug === consumer.slug) {
      continue;
    }

    const crossToolkit = tool.toolkit !== consumer.toolkit;
    let score = 0;
    const reasons: string[] = [];
    let bestOverlap = 0;

    for (const output of tool.outputs) {
      if (!output.canonical) {
        continue;
      }

      if (output.canonical === input.canonical) {
        score = Math.max(score, 1);
        reasons.length = 0;
        reasons.push(`exact output match on ${output.path}`);
        break;
      }

      if (!crossToolkit && output.baseResource && output.baseResource === input.baseResource) {
        score = Math.max(score, 0.72);
        reasons.push(`same base resource via output ${output.path}`);
      }

      const overlap = tokenOverlap(output.tokens, input.tokens);
      if (overlap >= 0.75) {
        score = Math.max(score, 0.7);
        bestOverlap = Math.max(bestOverlap, overlap);
        reasons.push(`high token overlap with output ${output.path}`);
      }
    }

    if (!crossToolkit) {
      const nameTokens = normalizeTokens(`${tool.slug} ${tool.name}`);
      if (
        input.baseResource &&
        input.baseResource.split("_").every((token) => nameTokens.includes(token)) &&
        nameTokens.some((token) => DISCOVERY_VERBS.has(token))
      ) {
        score = Math.max(score, 0.64);
        reasons.push("tool name suggests a discovery step for the same resource");
      }
    }

    if (
      score < 0.6 &&
      input.baseResource &&
      !crossToolkit &&
      descriptionSuggestsResource(tool.description, input.baseResource)
    ) {
      score = Math.max(score, 0.61);
      reasons.push("tool description references the same resource family");
    }

    if (crossToolkit) {
      const isExact = score >= 1;
      const isHighOverlap = bestOverlap >= 0.75;
      if (!(isExact || isHighOverlap)) {
        continue;
      }
      // Prefer same-toolkit edges when both exist.
      score = Math.max(0, score - 0.08);
    }

    if (score >= 0.6) {
      candidates.push({
        toolId: `tool:${tool.slug}`,
        confidence: Number(score.toFixed(2)),
        reason: dedupeStrings(reasons).join("; "),
      });
    }
  }

  return candidates.sort((left, right) => {
    const confidenceDelta = right.confidence - left.confidence;
    if (confidenceDelta !== 0) {
      return confidenceDelta;
    }
    return left.toolId.localeCompare(right.toolId);
  });
}

function collectParameterFields(
  schema: Record<string, unknown>,
  defaultRequired = true,
  parentPath = "",
  parentRequired = false
): ParameterField[] {
  const schemaRecord = asRecord(schema);
  const properties = asRecord(schemaRecord.properties);
  const requiredEntries = Array.isArray(schemaRecord.required)
    ? new Set(schemaRecord.required.filter((value): value is string => typeof value === "string"))
    : new Set<string>();
  const fields: ParameterField[] = [];

  for (const [rawName, rawValue] of Object.entries(properties)) {
    const value = asRecord(rawValue);
    const pathName = parentPath ? `${parentPath}.${rawName}` : rawName;
    const description = stringOrEmpty(value.description);
    const required =
      parentRequired ||
      requiredEntries.has(rawName) ||
      booleanOrDefault(value.required, defaultRequired);
    const tokens = normalizePathTokens(pathName);
    const canonical = canonicalizeField(tokens);
    const baseResource = baseResourceFromCanonical(canonical);
    const isLowSignal = LOW_SIGNAL_INPUTS.has(canonical) || canonical === "";

    fields.push({
      path: pathName,
      rawName,
      description,
      required,
      tokens,
      canonical,
      baseResource,
      isLowSignal,
    });

    if (value.properties && isObject(value.properties)) {
      fields.push(...collectParameterFields(value, false, pathName, required));
    }

    if (value.items && isObject(value.items)) {
      const itemValue = asRecord(value.items);
      if (itemValue.properties && isObject(itemValue.properties)) {
        fields.push(...collectParameterFields(itemValue, false, `${pathName}[]`, required));
      }
    }
  }

  return fields;
}

function canonicalizeField(tokens: string[]): string {
  if (tokens.length === 0) {
    return "";
  }

  const filtered = tokens.filter((token) => token && token !== "the");
  if (filtered.length === 0) {
    return "";
  }

  const key = filtered.join("_");
  return LOW_SIGNAL_INPUTS.has(key) ? "" : key;
}

function baseResourceFromCanonical(canonical: string): string {
  if (!canonical) {
    return "";
  }

  const tokens = canonical.split("_").filter(Boolean);
  const base = tokens.filter((token) => !VALUE_HINT_TOKENS.has(token));
  return (base.length > 0 ? base : tokens).join("_");
}

function normalizeTokens(value: string): string[] {
  const snake = value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toLowerCase();

  const rawTokens = snake.split("_").filter(Boolean);
  const normalized = rawTokens.map((token) => {
    const synonym = TOKEN_SYNONYMS[token] ?? token;
    if (synonym.length > 4 && synonym.endsWith("ies")) {
      return synonym.slice(0, -3) + "y";
    }
    if (synonym.length > 4 && synonym.endsWith("s") && !synonym.endsWith("ss")) {
      return synonym.slice(0, -1);
    }
    return synonym;
  });

  return dedupeStrings(normalized);
}

function normalizePathTokens(pathName: string): string[] {
  const segments = pathName
    .split(".")
    .map((segment) => segment.replace(/\[\]/g, ""))
    .filter(Boolean);
  const filteredSegments = segments.filter(
    (segment) => !PATH_WRAPPER_SEGMENTS.has(segment.toLowerCase())
  );
  const source = (filteredSegments.length > 0 ? filteredSegments : segments).join("_");
  return normalizeTokens(source);
}

function tokenOverlap(left: string[], right: string[]): number {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }

  const leftSet = new Set(left);
  const rightSet = new Set(right);
  let matches = 0;
  for (const token of leftSet) {
    if (rightSet.has(token)) {
      matches += 1;
    }
  }

  return matches / Math.max(leftSet.size, rightSet.size);
}

function descriptionSuggestsResource(description: string, baseResource: string): boolean {
  if (!description || !baseResource) {
    return false;
  }

  const descriptionTokens = new Set(normalizeTokens(description));
  return baseResource
    .split("_")
    .every((token) => descriptionTokens.has(token) || descriptionTokens.has(token + "s"));
}
