import { type Attributes, metrics } from "@opentelemetry/api";

// Looked up on each use: an instrument made before telemetry starts would stay silent for good.
const meter = () => metrics.getMeter("msr");

export const count = (name: string, attributes: Attributes = {}) => meter().createCounter(name).add(1, attributes);

export const seconds = (name: string, value: number, attributes: Attributes = {}) =>
  meter()
    .createHistogram(name, { unit: "s", advice: { explicitBucketBoundaries: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60] } })
    .record(value, attributes);
