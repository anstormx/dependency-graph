import "dotenv/config";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { Composio } from "@composio/core";

import { fetchToolkitDetails } from "./api.ts";
import { ARTIFACTS_DIR, CACHE_DIR, TOOLKITS } from "./constants.ts";
import { buildGraph } from "./graph.ts";
import { normalizeTool } from "./inference.ts";
import { renderHtml, renderSummary } from "./renderers.ts";

async function main(): Promise<void> {
  // Translate --refresh CLI flag (used by build:refresh script) into the env var
  // that api.ts checks, so cache bypass works from both the CLI and env.
  if (process.argv.includes("--refresh")) {
    process.env.REFRESH_TOOLS = "1";
  }

  assertApiKey();
  await ensureDirectories();

  const composio = new Composio();

  console.log("Fetching tool metadata for", TOOLKITS.join(", "));
  const toolkitToolDetails = await Promise.all(
    TOOLKITS.map((toolkit) => fetchToolkitDetails(toolkit, composio))
  );
  const tools = toolkitToolDetails.flat().map(normalizeTool);
  const graph = buildGraph(tools);

  await Promise.all([
    writeArtifact("dependency-graph.json", JSON.stringify(graph, null, 2)),
    writeArtifact("dependency-graph.html", renderHtml(graph)),
    writeArtifact("graph-summary.md", renderSummary(graph)),
  ]);

  console.log(
    `Generated ${graph.toolCount} tools, ${graph.nodeCount} nodes, and ${graph.edgeCount} edges.`
  );
  console.log(`Artifacts written to ${path.resolve(ARTIFACTS_DIR)}`);
}

function assertApiKey(): void {
  if (!process.env.COMPOSIO_API_KEY) {
    throw new Error(
      "COMPOSIO_API_KEY is required. Run `sh scaffold.sh` first or add it to `.env`."
    );
  }
}

async function ensureDirectories(): Promise<void> {
  await Promise.all([
    mkdir(path.resolve(CACHE_DIR), { recursive: true }),
    mkdir(path.resolve(ARTIFACTS_DIR), { recursive: true }),
  ]);
}

async function writeArtifact(filename: string, contents: string): Promise<void> {
  await writeFile(path.join(path.resolve(ARTIFACTS_DIR), filename), contents, "utf8");
}

await main();
