// Plain data, kept out of the client component so that server components can read it.
export const LAYERS = [
  { key: "reporting", label: "Reporting", hint: "How the need becomes known", slot: 1 },
  { key: "coordination", label: "Coordination", hint: "Who decides and agrees", slot: 2 },
  { key: "delivery", label: "Delivery", hint: "What the public receives", slot: 3 },
  { key: "documentation", label: "Documentation", hint: "What is written down", slot: 7 },
  { key: "learning", label: "Learning", hint: "What changes afterwards", slot: 6 },
] as const;
export type LayerKey = (typeof LAYERS)[number]["key"];
