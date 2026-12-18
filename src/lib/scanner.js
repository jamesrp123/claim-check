// The public build has no automated Instagram browsing. These stubs keep the imports valid.
export const SCAN_DEFAULTS = {};
export function scanStatus() { return null; }
export function cancelScan() {}
export async function runScan() { throw new Error('Auto-browse is not included in the public build.'); }
