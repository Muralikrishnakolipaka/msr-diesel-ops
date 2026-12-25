/** Drop-down lists an administrator can change. Machine types serve both the register and daily entry. */
export const LISTS = {
  vehicle_type: "Machine types",
  machine_status: "Machine status",
  breakdown_reason: "Idle and breakdown reasons",
} as const;

export type ListKey = keyof typeof LISTS;
export const isListKey = (value: string): value is ListKey => Object.hasOwn(LISTS, value);
export const VEHICLE_TYPES = "vehicle_type" satisfies ListKey;
export const STATUSES = "machine_status" satisfies ListKey;
export const REASONS = "breakdown_reason" satisfies ListKey;
