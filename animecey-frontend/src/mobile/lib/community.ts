export const communityDue = (last: number, now: number) => !Number.isFinite(last) || now - last >= 2 * 86400000;
