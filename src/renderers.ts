import type { GraphData } from "./types.ts";

export function renderSummary(graph: GraphData): string {
  const lines = [
    "# Dependency Graph Summary",
    "",
    `Generated: ${graph.generatedAt}`,
    "",
    "## Coverage",
    "",
    `- Toolkits: ${graph.toolkits.join(", ")}`,
    `- Tools: ${graph.toolCount}`,
    `- Nodes: ${graph.nodeCount}`,
    `- Edges: ${graph.edgeCount}`,
    `- Required inputs analyzed: ${graph.stats.requiredInputs}`,
    `- Resolved by inferred upstream tools: ${graph.stats.resolvedInputs}`,
    `- Unresolved and likely user-supplied: ${graph.stats.unresolvedInputs}`,
    "",
    "## Toolkit Counts",
    "",
    ...Object.entries(graph.stats.perToolkit)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([toolkit, count]) => `- ${toolkit}: ${count}`),
    "",
    "## Highest-Signal Resources",
    "",
    ...graph.topResources.map(
      (resource) =>
        `- ${resource.canonical}: ${resource.providerCount} providers, ${resource.consumerCount} consumers`
    ),
    "",
    "## Sample Unresolved Inputs",
    "",
    ...graph.unresolvedInputs.slice(0, 20).map(
      (item) =>
        `- ${item.toolSlug} -> ${item.input} (${item.canonical})${item.description ? `: ${item.description}` : ""
        }`
    ),
    "",
  ];

  return lines.join("\n");
}

export function renderHtml(graph: GraphData): string {
  const data = JSON.stringify(graph)
    .replaceAll("</script>", "<\\/script>")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Composio Dependency Graph</title>
  <style>
    :root {
      --bg: #0d1117;
      --surface: #161b22;
      --surface2: #21262d;
      --border: #30363d;
      --border2: #3d444d;
      --ink: #e6edf3;
      --ink2: #8b949e;
      --ink3: #6e7681;
      --github: #388bfd;
      --github-bg: #1c2d4a;
      --google: #e05d44;
      --google-bg: #3a1c18;
      --resource: #3fb950;
      --resource-bg: #1a3626;
      --user: #d29922;
      --user-bg: #372b13;
      --accent: #388bfd;
      --radius: 10px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--ink);
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    .topbar {
      height: 56px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 0 24px;
      flex-shrink: 0;
    }
    .topbar-title { font-size: 15px; font-weight: 600; color: var(--ink); white-space: nowrap; letter-spacing: -0.01em; }
    .topbar-badges { display: flex; gap: 10px; }
    .badge { font-size: 11px; font-weight: 600; padding: 4px 12px; border-radius: 20px; border: 1px solid var(--border2); color: var(--ink2); white-space: nowrap; }
    .badge-blue  { background: var(--github-bg);  color: var(--github);   border-color: #1f4170; }
    .badge-red   { background: var(--google-bg);  color: var(--google);   border-color: #5c2a1e; }
    .badge-green { background: var(--resource-bg);color: var(--resource); border-color: #1d4a2a; }
    .topbar-spacer { flex: 1; }
    .topbar-search { height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface2); color: var(--ink); font-size: 13px; width: 240px; transition: all 140ms; }
    .topbar-search::placeholder { color: var(--ink3); }
    .topbar-search:focus { outline: none; border-color: var(--accent); background: var(--bg); box-shadow: 0 0 0 3px rgba(56, 139, 253, 0.12); }
    .topbar-select { height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface2); color: var(--ink); font-size: 13px; cursor: pointer; transition: all 140ms; font-weight: 500; }
    .topbar-select:hover { border-color: var(--border2); background: var(--bg); }
    .topbar-select:focus { outline: none; border-color: var(--accent); }
    .body { display: flex; flex: 1; overflow: hidden; }
    .sidebar { width: 300px; background: var(--surface); border-right: 1px solid var(--border); display: flex; flex-direction: column; flex-shrink: 0; }
    .sidebar-section { padding: 14px 16px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
    .sidebar-label { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: var(--ink3); text-transform: uppercase; margin-bottom: 12px; }
    .stat-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .stat { background: var(--surface2); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
    .stat-val { font-size: 24px; font-weight: 700; color: var(--ink); letter-spacing: -0.04em; }
    .stat-lbl { font-size: 10px; color: var(--ink3); margin-top: 3px; text-transform: uppercase; letter-spacing: 0.05em; }
    .tool-list { flex: 1; overflow-y: auto; padding: 10px; }
    .tool-item { padding: 12px 14px; border-radius: 10px; cursor: pointer; border: 1px solid transparent; transition: all 140ms ease; margin-bottom: 4px; }
    .tool-item:hover { background: var(--surface2); border-color: var(--border); transform: translateX(2px); }
    .tool-item.active { background: #1c2d4a; border-color: #2f5a8f; box-shadow: 0 0 0 1px #1f4170; }
    .tool-item-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 4px; }
    .tool-item-name { font-size: 13px; font-weight: 500; color: var(--ink); line-height: 1.4; }
    .tool-item-badge { font-size: 10px; padding: 3px 8px; border-radius: 20px; font-weight: 600; white-space: nowrap; flex-shrink: 0; }
    .tool-item-slug { font-size: 11px; color: var(--ink3); font-family: "SF Mono", Monaco, monospace; }
    .main { flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
    .tabbar { height: 48px; background: var(--surface); border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 6px; padding: 0 18px; flex-shrink: 0; }
    .tab { height: 34px; padding: 0 16px; border-radius: 10px; border: 1px solid transparent; background: transparent; color: var(--ink2); font-size: 13px; cursor: pointer; transition: all 140ms ease; font-weight: 500; }
    .tab:hover { background: var(--surface2); color: var(--ink); }
    .tab.active { background: var(--surface2); border-color: var(--border2); color: var(--ink); font-weight: 600; box-shadow: inset 0 1px 2px rgba(0,0,0,0.1); }
    .legend-bar { height: 40px; background: var(--surface); border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 20px; padding: 0 18px; flex-shrink: 0; }
    .legend-item { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--ink2); font-weight: 500; }
    .legend-dot { width: 11px; height: 11px; border-radius: 50%; flex-shrink: 0; }
    .graph-wrap { flex: 1; overflow: auto; background: var(--bg); scroll-behavior: smooth; }
    #graph { display: block; }
    .detail-panel { width: 340px; background: var(--surface); border-left: 1px solid var(--border); display: flex; flex-direction: column; flex-shrink: 0; overflow-y: auto; }
    .detail-header { padding: 18px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
    .detail-title { font-size: 15px; font-weight: 600; color: var(--ink); line-height: 1.4; }
    .detail-desc { font-size: 12px; color: var(--ink2); margin-top: 6px; line-height: 1.6; }
    .detail-pills { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 12px; }
    .detail-pill { font-size: 11px; padding: 4px 11px; border-radius: 20px; border: 1px solid var(--border2); color: var(--ink2); font-weight: 500; }
    .detail-section { padding: 14px 18px; border-bottom: 1px solid var(--border); }
    .detail-section-label { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: var(--ink3); text-transform: uppercase; margin-bottom: 10px; }
    .dep-row { padding: 10px 12px; border-radius: 8px; background: var(--surface2); border: 1px solid var(--border); margin-bottom: 8px; transition: border-color 140ms; }
    .dep-row:hover { border-color: var(--border2); }
    .dep-row-via { font-size: 11px; color: var(--ink3); font-family: "SF Mono", Monaco, monospace; margin-bottom: 4px; }
    .dep-row-from { font-size: 12px; color: var(--ink); font-weight: 500; line-height: 1.4; }
    .dep-row-note { font-size: 11px; color: var(--ink3); margin-top: 4px; line-height: 1.5; font-style: italic; }
    .conf-pill { display: inline-block; padding: 2px 7px; border-radius: 5px; font-size: 10px; margin-left: 7px; font-weight: 600; }
    .conf-high   { background: #1a3626; color: var(--resource); border: 1px solid #2d5a3f; }
    .conf-medium { background: #372b13; color: var(--user); border: 1px solid #5c4a1e; }
    .conf-low    { background: #3d1f1f; color: #f85149; border: 1px solid #5c2a2a; }
    .empty-state { padding: 28px 18px; color: var(--ink3); font-size: 13px; text-align: center; line-height: 1.7; }
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--ink3); }
  </style>
</head>
<body>
<div class="topbar">
  <div class="topbar-title">🔗 Composio Dependency Graph</div>
  <div class="topbar-badges">
    <span class="badge badge-blue"  id="badgeGithub"></span>
    <span class="badge badge-red"   id="badgeGoogle"></span>
    <span class="badge badge-green" id="badgeResolved"></span>
  </div>
  <div class="topbar-spacer"></div>
  <select class="topbar-select" id="toolkitFilter"><option value="all">All toolkits</option></select>
  <input class="topbar-search" id="toolSearch" type="search" placeholder="Search tools…" />
</div>
<div class="body">
  <aside class="sidebar">
    <div class="sidebar-section">
      <div class="sidebar-label">Overview</div>
      <div class="stat-row">
        <div class="stat"><div class="stat-val" id="statTools"></div><div class="stat-lbl">Tools</div></div>
        <div class="stat"><div class="stat-val" id="statEdges"></div><div class="stat-lbl">Edges</div></div>
        <div class="stat"><div class="stat-val" id="statResolved"></div><div class="stat-lbl">Resolved</div></div>
        <div class="stat"><div class="stat-val" id="statUnresolved"></div><div class="stat-lbl">User input</div></div>
      </div>
    </div>
    <div class="sidebar-section" style="flex-shrink:0"><div class="sidebar-label">Tools</div></div>
    <div class="tool-list" id="toolList"></div>
  </aside>
  <div class="main">
    <div class="tabbar">
      <button class="tab active" id="tabGlobal">Global graph</button>
      <button class="tab" id="tabFocused">Focused view</button>
    </div>
    <div class="legend-bar">
      <div class="legend-item"><div class="legend-dot" style="background:var(--github)"></div>GitHub</div>
      <div class="legend-item"><div class="legend-dot" style="background:var(--google)"></div>Google Super</div>
      <div class="legend-item"><div class="legend-dot" style="background:var(--resource)"></div>Resource</div>
      <div class="legend-item"><div class="legend-dot" style="background:var(--user)"></div>User input</div>
    </div>
    <div class="graph-wrap" id="graphWrap"><svg id="graph"></svg></div>
  </div>
  <aside class="detail-panel" id="detailPanel">
    <div class="empty-state">Click a tool in the sidebar or a node in the graph to inspect its dependencies.</div>
  </aside>
</div>
<script>
const graph = ${data};
const nodesById = new Map(graph.nodes.map(n => [n.id, n]));
const toolsBySlug = new Map(graph.tools.map(t => [t.slug, t]));

document.getElementById("statTools").textContent      = graph.toolCount;
document.getElementById("statEdges").textContent      = graph.edgeCount;
document.getElementById("statResolved").textContent   = graph.stats.resolvedInputs;
document.getElementById("statUnresolved").textContent = graph.stats.unresolvedInputs;

const perTk = graph.stats.perToolkit;
document.getElementById("badgeGithub").textContent    = "GitHub: " + (perTk["github"] ?? 0);
document.getElementById("badgeGoogle").textContent    = "Google Super: " + (perTk["googlesuper"] ?? 0);
const pct = graph.stats.requiredInputs > 0 ? Math.round(graph.stats.resolvedInputs / graph.stats.requiredInputs * 100) : 0;
document.getElementById("badgeResolved").textContent  = pct + "% inputs resolved";

const tkFilter = document.getElementById("toolkitFilter");
for (const tk of Object.keys(perTk).sort()) {
  const o = document.createElement("option");
  o.value = tk; o.textContent = tk + " (" + perTk[tk] + ")";
  tkFilter.appendChild(o);
}

let selectedSlug = graph.tools[0]?.slug;
let activeView = "global";

function getVisibleTools() {
  const q = document.getElementById("toolSearch").value.trim().toLowerCase();
  const tk = tkFilter.value;
  return graph.tools.filter(t => {
    if (tk !== "all" && t.toolkit !== tk) return false;
    return q ? t.searchableText.toLowerCase().includes(q) : true;
  });
}

function toolBadgeStyle(toolkit) {
  if (toolkit === "github")      return "background:var(--github-bg);color:var(--github)";
  if (toolkit === "googlesuper") return "background:var(--google-bg);color:var(--google)";
  return "background:var(--surface2);color:var(--ink2)";
}

function renderToolList() {
  const tools = getVisibleTools();
  if (!tools.some(t => t.slug === selectedSlug)) selectedSlug = tools[0]?.slug;
  const list = document.getElementById("toolList");
  list.innerHTML = "";
  for (const t of tools.slice(0, 300)) {
    const el = document.createElement("div");
    el.className = "tool-item" + (t.slug === selectedSlug ? " active" : "");
    let res = 0;
    for (const inp of t.requiredInputs) {
      if ((graph.providerMap[t.slug + ":" + inp.path] || []).length > 0) res++;
    }
    const coverage = t.requiredInputs.length > 0 ? res + "/" + t.requiredInputs.length : "—";
    el.innerHTML =
      '<div class="tool-item-header">' +
        '<span class="tool-item-name">' + esc(t.name) + '</span>' +
        '<span class="tool-item-badge" style="' + toolBadgeStyle(t.toolkit) + '">' + coverage + '</span>' +
      '</div>' +
      '<div class="tool-item-slug">' + esc(t.slug) + '</div>';
    el.addEventListener("click", () => {
      selectedSlug = t.slug;
      renderToolList();
      renderDetailPanel(t.slug);
      if (activeView === "focused") drawFocused();
    });
    list.appendChild(el);
  }
}

function renderDetailPanel(slug) {
  const tool = toolsBySlug.get(slug);
  const panel = document.getElementById("detailPanel");
  if (!tool) { panel.innerHTML = '<div class="empty-state">Tool not found.</div>'; return; }
  const resolved = [], unresolved = [];
  for (const inp of tool.requiredInputs) {
    const providers = graph.providerMap[tool.slug + ":" + inp.path] || [];
    if (providers.length > 0) resolved.push({ inp, providers });
    else unresolved.push(inp);
  }
  const tkBadge = tool.toolkit === "github"
    ? '<span class="detail-pill" style="background:var(--github-bg);color:var(--github);border-color:#1f4170">GitHub</span>'
    : '<span class="detail-pill" style="background:var(--google-bg);color:var(--google);border-color:#5c2a1e">Google Super</span>';
  let html = '<div class="detail-header"><div class="detail-title">' + esc(tool.name) + '</div>' +
    '<div class="detail-desc">' + esc(tool.description || "No description.") + '</div>' +
    '<div class="detail-pills">' + tkBadge +
    '<span class="detail-pill">' + resolved.length + '/' + tool.requiredInputs.length + ' resolved</span></div></div>';
  if (resolved.length > 0) {
    html += '<div class="detail-section"><div class="detail-section-label">Auto-resolved (' + resolved.length + ')</div>';
    for (const { inp, providers } of resolved) {
      const best = providers[0];
      const pNode = nodesById.get(best.toolId);
      const confClass = best.confidence >= 0.85 ? "conf-high" : best.confidence >= 0.7 ? "conf-medium" : "conf-low";
      html += '<div class="dep-row"><div class="dep-row-via">' + esc(inp.path) +
        '<span class="conf-pill ' + confClass + '">' + Math.round(best.confidence*100) + '%</span></div>' +
        '<div class="dep-row-from">← ' + esc(pNode?.label || best.toolId) + '</div>' +
        '<div class="dep-row-note">' + esc(best.reason) + '</div></div>';
    }
    html += '</div>';
  }
  if (unresolved.length > 0) {
    html += '<div class="detail-section"><div class="detail-section-label">Needs user input (' + unresolved.length + ')</div>';
    for (const inp of unresolved) {
      html += '<div class="dep-row" style="border-color:#5c3b0c"><div class="dep-row-via">' + esc(inp.path) + '</div>' +
        '<div class="dep-row-from" style="color:var(--user)">👤 User must provide</div>' +
        (inp.description ? '<div class="dep-row-note">' + esc(inp.description) + '</div>' : '') + '</div>';
    }
    html += '</div>';
  }
  if (tool.requiredInputs.length === 0) {
    html += '<div class="empty-state">This tool requires no inputs — call it directly.</div>';
  }
  panel.innerHTML = html;
}

document.getElementById("tabGlobal").addEventListener("click", () => {
  activeView = "global";
  document.getElementById("tabGlobal").classList.add("active");
  document.getElementById("tabFocused").classList.remove("active");
  drawGlobal();
});
document.getElementById("tabFocused").addEventListener("click", () => {
  activeView = "focused";
  document.getElementById("tabFocused").classList.add("active");
  document.getElementById("tabGlobal").classList.remove("active");
  drawFocused();
});

const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}
function curve(svg, x1, y1, x2, y2, stroke, sw, dashed, cpDist) {
  // Use custom control point distance if provided, otherwise use midpoint
  const dist = cpDist !== undefined ? cpDist : (x2 - x1) * 0.5;
  const cx1 = x1 + dist;
  const cx2 = x2 - dist;
  svg.appendChild(svgEl("path", {
    d: "M"+x1+","+y1+" C"+cx1+","+y1+" "+cx2+","+y2+" "+x2+","+y2,
    fill:"none", stroke, "stroke-width":sw, opacity:"0.65",
    ...(dashed?{"stroke-dasharray":"6,4"}:{})
  }));
}
function drawNode(svg, x, y, w, h, label, sub, fill, bg, onClick) {
  const g = document.createElementNS(NS, "g");
  if (onClick) { g.style.cursor = "pointer"; g.addEventListener("click", onClick); }
  
  // Node background with subtle shadow
  g.appendChild(svgEl("rect",{x:x-w/2+1,y:y-h/2+1,width:w,height:h,rx:10,fill:"#00000020"}));
  g.appendChild(svgEl("rect",{x:x-w/2,y:y-h/2,width:w,height:h,rx:10,fill:bg,stroke:fill,"stroke-width":"2"}));
  
  // Left accent bar
  g.appendChild(svgEl("rect",{x:x-w/2+6,y:y-h/2+8,width:3,height:h-16,rx:1.5,fill:fill}));
  
  // Main label with better spacing
  const maxChars = w > 240 ? 32 : w > 200 ? 26 : 20;
  g.appendChild(svgEl("text",{
    x:x-w/2+18,
    y:sub ? y-8 : y,
    "font-size":"13",
    "font-weight":"600",
    fill:"#e6edf3",
    "dominant-baseline":"central"
  }, trunc(label, maxChars)));
  
  // Sublabel with improved styling
  if(sub) {
    const subMaxChars = w > 240 ? 40 : w > 200 ? 34 : 24;
    g.appendChild(svgEl("text",{
      x:x-w/2+18,
      y:y+11,
      "font-size":"11",
      fill:"#8b949e",
      "dominant-baseline":"central"
    }, trunc(sub, subMaxChars)));
  }
  
  svg.appendChild(g);
}

function drawGlobal() {
  const svg = document.getElementById("graph");
  svg.innerHTML = "";
  const resProd = new Map(), resCons = new Map();
  for (const e of graph.edges) {
    if (e.kind==="produces"&&e.target.startsWith("resource:")&&e.source.startsWith("tool:")) {
      const a=resProd.get(e.target)||[]; a.push(e.source); resProd.set(e.target,a);
    }
    if (e.kind==="requires"&&e.source.startsWith("resource:")&&e.target.startsWith("tool:")) {
      const a=resCons.get(e.source)||[]; a.push(e.target); resCons.set(e.source,a);
    }
  }
  const toolEdges=[], seen=new Set();
  for (const [rid,prods] of resProd.entries()) {
    for (const from of prods) for (const to of (resCons.get(rid)||[])) {
      if (from===to) continue;
      const k=from+"->"+to;
      if (!seen.has(k)){seen.add(k);toolEdges.push({from,to});}
    }
  }
  const toolNodes = graph.nodes.filter(n=>n.kind==="tool");
  const outDeg=new Map(), inDeg=new Map();
  for (const e of toolEdges) {
    outDeg.set(e.from,(outDeg.get(e.from)||0)+1);
    inDeg.set(e.to,(inDeg.get(e.to)||0)+1);
  }
  const topTools = toolNodes
    .map(n=>({n,deg:(outDeg.get(n.id)||0)+(inDeg.get(n.id)||0)}))
    .sort((a,b)=>b.deg-a.deg).slice(0,80).map(x=>x.n);
  const nodeSet=new Set(topTools.map(n=>n.id));
  const edges=toolEdges.filter(e=>nodeSet.has(e.from)&&nodeSet.has(e.to));
  const ghTools=topTools.filter(n=>n.toolkit==="github");
  const gsTools=topTools.filter(n=>n.toolkit==="googlesuper");

  const NW=250, NH=56, GAP=20, step=NH+GAP;
  const leftH  = ghTools.length * step + 100;
  const rightH = gsTools.length * step + 100;
  const canvasH = Math.max(leftH, rightH, 400);
  const canvasW = 1100;
  const COL_L=200, COL_R=900;

  svg.setAttribute("width",canvasW); svg.setAttribute("height",canvasH);
  svg.setAttribute("viewBox","0 0 "+canvasW+" "+canvasH);

  const mkCol=(x,label,color)=>{
    svg.appendChild(svgEl("rect",{x:x-125,y:8,width:250,height:42,rx:10,fill:color+"12",stroke:color+"30","stroke-width":"1.5"}));
    svg.appendChild(svgEl("text",{x,y:30,"text-anchor":"middle","font-size":"11","font-weight":"700",fill:color,"letter-spacing":"0.1em","dominant-baseline":"central"},label));
  };
  mkCol(COL_L,"GITHUB ("+ghTools.length+")","#388bfd");
  mkCol(COL_R,"GOOGLE SUPER ("+gsTools.length+")","#e05d44");

  const pos=new Map();
  ghTools.forEach((n,i)=>pos.set(n.id,{x:COL_L,y:80+i*step}));
  gsTools.forEach((n,i)=>pos.set(n.id,{x:COL_R,y:80+i*step}));

  for (const e of edges) {
    const f=pos.get(e.from),t=pos.get(e.to);
    if(!f||!t) continue;
    const x1=f.x>500?f.x-NW/2:f.x+NW/2;
    const x2=t.x>500?t.x-NW/2:t.x+NW/2;
    curve(svg,x1,f.y+NH/2,x2,t.y+NH/2,"#388bfd",1.2,false);
  }

  for (const n of topTools) {
    const p=pos.get(n.id); if(!p) continue;
    const fill=n.toolkit==="github"?"#388bfd":"#e05d44";
    const bg  =n.toolkit==="github"?"#0d1a2d":"#1f0f0d";
    const deg=(outDeg.get(n.id)||0)+(inDeg.get(n.id)||0);
    const sub=deg>0?(outDeg.get(n.id)||0)+" out · "+(inDeg.get(n.id)||0)+" in":"no connections";
    drawNode(svg,p.x,p.y+NH/2,NW,NH,n.label,sub,fill,bg,()=>{
      if(!n.id.startsWith("tool:")) return;
      const slug=n.id.slice(5);
      selectedSlug=slug; renderToolList(); renderDetailPanel(slug);
      activeView="focused";
      document.getElementById("tabFocused").classList.add("active");
      document.getElementById("tabGlobal").classList.remove("active");
      drawFocused();
    });
  }
  svg.appendChild(svgEl("text",{x:20,y:canvasH-14,"font-size":"11",fill:"#6e7681"},
    "Showing top "+topTools.length+" tools by connection count. Click a node to drill in."));
}

function drawFocused() {
  const tool=toolsBySlug.get(selectedSlug);
  const svg=document.getElementById("graph");
  svg.innerHTML="";
  if(!tool) return;

  const resolved=[], unresolved=[];
  for (const inp of tool.requiredInputs) {
    const providers=graph.providerMap[tool.slug+":"+inp.path]||[];
    if(providers.length>0) resolved.push({inp,providers});
    else unresolved.push(inp);
  }
  const providerIds=new Set(), providers=[];
  for (const {providers:ps} of resolved)
    for (const p of ps.slice(0,2)) if(!providerIds.has(p.toolId)){providerIds.add(p.toolId);providers.push(p);}

  const NW_UP=280, NW_RES=240, NW_TGT=300, NW_USR=200;
  const NH=64, GAP=24, rowStep=NH+GAP;
  const resItems=[...resolved.map(r=>r.inp),...unresolved];
  const maxRows=Math.max(providers.length,resItems.length,1);
  const canvasW=1200, canvasH=120+maxRows*rowStep+100;
  const COL_UP=180, COL_RES=540, COL_TGT=960;
  const TARGET_Y=canvasH/2;

  svg.setAttribute("width",canvasW); svg.setAttribute("height",canvasH);
  svg.setAttribute("viewBox","0 0 "+canvasW+" "+canvasH);

  const colHdr=(x,lbl,color,width)=>{
    svg.appendChild(svgEl("rect",{x:x-width/2,y:8,width:width,height:42,rx:10,fill:color+"12",stroke:color+"30","stroke-width":"1.5"}));
    svg.appendChild(svgEl("text",{x,y:30,"text-anchor":"middle","font-size":"11","font-weight":"700",
      fill:color,"letter-spacing":"0.1em","dominant-baseline":"central"},lbl.toUpperCase()));
  };
  colHdr(COL_UP,"Upstream Tools","#8b949e",280);
  colHdr(COL_RES,"Resources","#3fb950",240);
  colHdr(COL_TGT,"Selected Tool","#388bfd",300);

  const tkColor=tool.toolkit==="github"?"#388bfd":"#e05d44";
  const tkBg   =tool.toolkit==="github"?"#0d1a2d":"#1f0f0d";
  const tkLabel = tool.toolkit === "github" ? "GitHub" : "Google Super";
  drawNode(svg,COL_TGT,TARGET_Y,NW_TGT,76,tool.name,tkLabel,tkColor,tkBg,null);

  const resPos=new Map();
  resItems.forEach((inp,i)=>{
    const y=70+i*rowStep;
    resPos.set(inp.path,y+NH/2);
    const isUnresolved = unresolved.includes(inp);
    const label = titleize(inp.canonical);
    const sublabel = isUnresolved ? "⚠ user input required" : trunc(inp.path, 28);
    const color = isUnresolved ? "#d29922" : "#3fb950";
    const bg = isUnresolved ? "#1e1609" : "#0d1f15";
    drawNode(svg,COL_RES,y+NH/2,NW_RES,NH,label,sublabel,color,bg,null);
    
    // Curve from resource to target
    const cpDist = (COL_TGT - COL_RES) * 0.6;
    curve(svg,COL_RES+NW_RES/2,y+NH/2,COL_TGT-NW_TGT/2,TARGET_Y,color,1.6,false,cpDist);
  });

  providers.forEach((prov,i)=>{
    const y=70+i*rowStep;
    const pNode=nodesById.get(prov.toolId);
    const ptColor=pNode?.toolkit==="github"?"#388bfd":"#e05d44";
    const ptBg   =pNode?.toolkit==="github"?"#0d1a2d":"#1f0f0d";
    const confLabel=Math.round(prov.confidence*100)+"% confidence";
    drawNode(svg,COL_UP,y+NH/2,NW_UP,NH,pNode?.label||prov.toolId,confLabel,ptColor,ptBg,()=>{
      if(!prov.toolId.startsWith("tool:")) return;
      selectedSlug=prov.toolId.slice(5);
      renderToolList(); renderDetailPanel(selectedSlug); drawFocused();
    });
    const linked=resolved.filter(r=>r.providers.some(p=>p.toolId===prov.toolId)).map(r=>r.inp.path);
    for (const path of linked) {
      const ry=resPos.get(path); if(ry===undefined) continue;
      // Improved curve routing with less tangles
      const cpDist = (COL_RES - COL_UP) * 0.55;
      curve(svg,COL_UP+NW_UP/2,y+NH/2,COL_RES-NW_RES/2,ry,"#388bfd",1.4,false,cpDist);
    }
  });

  const note=resolved.length+" auto-resolved · "+unresolved.length+" need user input";
  svg.appendChild(svgEl("text",{x:16,y:canvasH-14,"font-size":"11",fill:"#6e7681"},note));
}

function titleize(s){return(s||\"\").split(\"_\").map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(\" \");}
function trunc(s,n){return s&&s.length>n?s.slice(0,n-1)+\"…\":(s||\"\");}
function esc(s){return(s||\"\").replaceAll(\"&\",\"&amp;\").replaceAll(\"<\",\"&lt;\").replaceAll(\">\",\"&gt;\").replaceAll('\"',\"&quot;\");}

tkFilter.addEventListener(\"change\",()=>{renderToolList();draw();});
document.getElementById(\"toolSearch\").addEventListener(\"input\",()=>{renderToolList();draw();});
function draw(){activeView===\"global\"?drawGlobal():drawFocused();}

renderToolList();
renderDetailPanel(selectedSlug);
drawGlobal();
</script>
</body>
</html>`;
}