// The contract a build speaks. Bump on any event or REST shape change; see ARCHITECTURE.md.
export const PROTOCOL = 1;
// The oldest client the server still accepts. Raise it only when an old shape is dropped.
export const MIN_PROTOCOL = 1;

export const PROTOCOL_HEADER = 'x-petal-protocol';

// Clients built before versioning send nothing, which reads as 0.
export const parseProtocol = (value: unknown): number => {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(n) && n > 0 ? n : 0;
};
