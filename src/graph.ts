import { TOOLKITS } from "./constants.ts";
import { inferProviders } from "./inference.ts";
import type {
  GraphData,
  GraphEdge,
  GraphNode,
  ProviderLink,
  ToolRecord,
} from "./types.ts";
import { toTitleCase } from "./utils.ts";

export function buildGraph(tools: ToolRecord[]): GraphData {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const providerMap: Record<string, ProviderLink[]> = {};
  const resourceAliases = new Map<string, Set<string>>();
  const resourceProviders = new Map<string, Set<string>>();
  const resourceConsumers = new Map<string, Set<string>>();
  const unresolvedInputs: GraphData["unresolvedInputs"] = [];

  for (const tool of tools) {
    const toolId = `tool:${tool.slug}`;
    nodes.set(toolId, {
      id: toolId,
      kind: "tool",
      label: tool.name,
      toolkit: tool.toolkit,
      detail: tool.description,
    });

    for (const output of tool.outputs) {
      if (!output.canonical) {
        continue;
      }

      const resourceId = `resource:${output.canonical}`;
      ensureResourceNode(nodes, resourceId, output.canonical);
      addAlias(resourceAliases, output.canonical, output.path);
      addEdge(edges, {
        id: `${toolId}->${resourceId}`,
        source: toolId,
        target: resourceId,
        kind: "produces",
        label: output.path,
      });
      addMembership(resourceProviders, output.canonical, tool.slug);
    }
  }

  for (const tool of tools) {
    const toolId = `tool:${tool.slug}`;

    for (const input of tool.requiredInputs) {
      if (!input.canonical) {
        continue;
      }

      const resourceId = `resource:${input.canonical}`;
      ensureResourceNode(nodes, resourceId, input.canonical);
      addAlias(resourceAliases, input.canonical, input.path);
      addMembership(resourceConsumers, input.canonical, tool.slug);
      addEdge(edges, {
        id: `${resourceId}->${toolId}`,
        source: resourceId,
        target: toolId,
        kind: "requires",
        label: input.path,
      });

      const providers = inferProviders(input, tool, tools)
        .filter((provider) => provider.toolId !== toolId)
        .slice(0, 4);
      providerMap[`${tool.slug}:${input.path}`] = providers;

      if (providers.length === 0) {
        const userNodeId = `user_input:${input.canonical}`;
        nodes.set(userNodeId, {
          id: userNodeId,
          kind: "user_input",
          label: toTitleCase(input.canonical.replaceAll("_", " ")),
          detail: "Needs to be supplied by the user or prior conversation context.",
        });
        addEdge(edges, {
          id: `${userNodeId}->${resourceId}`,
          source: userNodeId,
          target: resourceId,
          kind: "user_input",
          label: input.path,
        });
        unresolvedInputs.push({
          toolSlug: tool.slug,
          toolName: tool.name,
          toolkit: tool.toolkit,
          input: input.path,
          canonical: input.canonical,
          description: input.description,
        });
        continue;
      }

      for (const provider of providers) {
        addEdge(edges, {
          id: `${provider.toolId}->${resourceId}:${tool.slug}:${input.path}`,
          source: provider.toolId,
          target: resourceId,
          kind: "produces",
          label: input.path,
          confidence: provider.confidence,
          reason: provider.reason,
        });
      }
    }
  }

  for (const [canonical, aliases] of resourceAliases) {
    const node = nodes.get(`resource:${canonical}`);
    if (node) {
      node.aliases = [...aliases].sort();
    }
  }

  const topResources = [...resourceAliases.entries()]
    .map(([canonical, aliases]) => ({
      canonical,
      aliases: [...aliases].sort(),
      providerCount: resourceProviders.get(canonical)?.size ?? 0,
      consumerCount: resourceConsumers.get(canonical)?.size ?? 0,
    }))
    .sort((left, right) => {
      const delta =
        right.providerCount + right.consumerCount - (left.providerCount + left.consumerCount);
      if (delta !== 0) {
        return delta;
      }
      return left.canonical.localeCompare(right.canonical);
    })
    .slice(0, 20);

  const perToolkit = tools.reduce<Record<string, number>>((acc, tool) => {
    acc[tool.toolkit] = (acc[tool.toolkit] ?? 0) + 1;
    return acc;
  }, {});

  const requiredInputs = tools.reduce((sum, tool) => sum + tool.requiredInputs.length, 0);
  const unresolvedCount = unresolvedInputs.length;

  return {
    generatedAt: new Date().toISOString(),
    toolkits: [...TOOLKITS],
    toolCount: tools.length,
    nodeCount: nodes.size,
    edgeCount: edges.size,
    stats: {
      perToolkit,
      requiredInputs,
      resolvedInputs: requiredInputs - unresolvedCount,
      unresolvedInputs: unresolvedCount,
    },
    tools: tools.sort((left, right) => left.slug.localeCompare(right.slug)),
    nodes: [...nodes.values()].sort((left, right) => left.id.localeCompare(right.id)),
    edges: [...edges.values()].sort((left, right) => left.id.localeCompare(right.id)),
    providerMap,
    unresolvedInputs: unresolvedInputs.sort((left, right) => {
      const toolkitCompare = left.toolkit.localeCompare(right.toolkit);
      if (toolkitCompare !== 0) {
        return toolkitCompare;
      }
      const toolCompare = left.toolSlug.localeCompare(right.toolSlug);
      if (toolCompare !== 0) {
        return toolCompare;
      }
      return left.input.localeCompare(right.input);
    }),
    topResources,
  };
}

function ensureResourceNode(
  nodes: Map<string, GraphNode>,
  resourceId: string,
  canonical: string
): void {
  if (!nodes.has(resourceId)) {
    nodes.set(resourceId, {
      id: resourceId,
      kind: "resource",
      label: toTitleCase(canonical.replaceAll("_", " ")),
    });
  }
}

function addAlias(map: Map<string, Set<string>>, canonical: string, alias: string): void {
  const aliases = map.get(canonical) ?? new Set<string>();
  aliases.add(alias);
  map.set(canonical, aliases);
}

function addMembership(map: Map<string, Set<string>>, key: string, value: string): void {
  const entries = map.get(key) ?? new Set<string>();
  entries.add(value);
  map.set(key, entries);
}

function addEdge(edges: Map<string, GraphEdge>, edge: GraphEdge): void {
  if (!edges.has(edge.id)) {
    edges.set(edge.id, edge);
  }
}
