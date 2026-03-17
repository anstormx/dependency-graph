export type ToolkitSlug = "googlesuper" | "github";

export type ToolSummary = {
  slug: string;
  name?: string;
};

export type ToolDetail = {
  slug: string;
  name: string;
  description: string;
  toolkit: {
    slug: string;
    name?: string;
  };
  input_parameters?: Record<string, unknown>;
  output_parameters?: Record<string, unknown>;
  version?: string;
};

export type ParameterField = {
  path: string;
  rawName: string;
  description: string;
  required: boolean;
  tokens: string[];
  canonical: string;
  baseResource: string;
  isLowSignal: boolean;
};

export type GraphNode = {
  id: string;
  kind: "tool" | "resource" | "user_input";
  label: string;
  toolkit?: string;
  detail?: string;
  aliases?: string[];
};

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  kind: "produces" | "requires" | "user_input";
  label: string;
  confidence?: number;
  reason?: string;
};

export type ToolRecord = {
  slug: string;
  name: string;
  description: string;
  toolkit: string;
  version: string;
  inputs: ParameterField[];
  requiredInputs: ParameterField[];
  outputs: ParameterField[];
  searchableText: string;
};

export type ProviderLink = {
  toolId: string;
  confidence: number;
  reason: string;
};

export type GraphData = {
  generatedAt: string;
  toolkits: ToolkitSlug[];
  toolCount: number;
  nodeCount: number;
  edgeCount: number;
  stats: {
    perToolkit: Record<string, number>;
    requiredInputs: number;
    resolvedInputs: number;
    unresolvedInputs: number;
  };
  tools: ToolRecord[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  providerMap: Record<string, ProviderLink[]>;
  unresolvedInputs: Array<{
    toolSlug: string;
    toolName: string;
    toolkit: string;
    input: string;
    canonical: string;
    description: string;
  }>;
  topResources: Array<{
    canonical: string;
    aliases: string[];
    providerCount: number;
    consumerCount: number;
  }>;
};
