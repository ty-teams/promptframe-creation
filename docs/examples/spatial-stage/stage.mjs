const width = 1920;
const height = 1080;
const fps = 24;

export function box(name, center, size, color) {
  return { name, node: { type: "Container" }, layer: { kind: "box", center, size, color } };
}

export function text(name, value, x, y, { size = 36, color = "#ffffff", weight = 500, span = 1600 } = {}) {
  return {
    name,
    node: { type: "Typography", props: { text: value, fontSize: size, fontWeight: weight, color } },
    layer: { kind: "text", x, y, width: span, height: Math.ceil(size * 1.35) },
  };
}

export function stage({ id, title, duration, background, view, elements }) {
  const rootNodeId = id + "-root";
  const nodes = {};
  const layers = [];
  for (const { name, node, layer } of elements) {
    const nodeId = id + "-" + name;
    nodes[nodeId] = node;
    layers.push({ ...layer, nodeId });
  }
  return {
    scene: {
      id, label: title, rootNodeId, durationInFrames: duration,
      spatial: { background, views: { main: view }, primaryViewId: "main", layers },
    },
    nodes: { ...nodes, [rootNodeId]: { type: "Container", children: Object.keys(nodes) } },
  };
}

export function video(title, shots) {
  const scenes = shots.map(({ scene }) => scene);
  return {
    meta: { title, width, height, fps, totalDurationInFrames: scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0) },
    theme: { fontPrimary: "sans-serif", spatialToneMapping: "none" },
    rootId: "stage",
    nodes: Object.assign({ stage: { type: "Container" } }, ...shots.map(({ nodes }) => nodes)),
    scenes,
  };
}
