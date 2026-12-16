/** Pure policy projection for a verified Hub meter snapshot. Never sends,
 * persists state, grants credits or decides dispatch eligibility.
 * Caller must supply the correct holder/cycle and durable alert history. */
export type UsageAlertLevel = 0 | 50 | 80 | 95 | 100;
const uint = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
export function projectUsageAlert(input: {
  total: number; consumed: number; available: number;
  // Most recent complete days, including zero-use days, same holder/meter.
  dailyUsage: readonly number[];
  minCompleteDays: number; forecastDays: 3 | 4 | 5;
}) {
  const invalid = { kind: 'unavailable' as const, notificationAllowed: false as const };
  if (!input || !uint(input.total) || !uint(input.consumed) || !uint(input.available) ||
      input.total === 0 || input.consumed > input.total || input.available > input.total - input.consumed ||
      !Array.isArray(input.dailyUsage) || input.dailyUsage.length > 90 || !input.dailyUsage.every(uint) ||
      !uint(input.minCompleteDays) || input.minCompleteDays < 2 || input.minCompleteDays > 90 ||
      ![3,4,5].includes(input.forecastDays)) return invalid;
  // Use integer arithmetic for thresholds; reservations can reduce availability
  // to zero without proving actual exhaustion of purchased units.
  const used = BigInt(input.consumed) * 100n;
  const total = BigInt(input.total);
  const level: UsageAlertLevel = used >= total * 100n ? 100 :
    used >= total * 95n ? 95 : used >= total * 80n ? 80 : used >= total * 50n ? 50 : 0;
  const sum = input.dailyUsage.reduce((a,b)=>a+b,0);
  if (!uint(sum)) return invalid;
  const predictedDays = input.dailyUsage.length >= input.minCompleteDays && sum > 0 && input.available > 0
    ? input.available / (sum / input.dailyUsage.length) : null;
  const forecastCandidate = predictedDays !== null && predictedDays <= input.forecastDays;
  return {
    kind: 'shadow_alert' as const, notificationAllowed: false as const,
    level, exhausted: level === 100, noAvailableUnits: input.available === 0,
    predictedDays, forecastCandidate,
    // Threshold 50 only appears inside app. No provider dispatch here.
    proactiveCandidate: level >= 80 || forecastCandidate,
  };
}
