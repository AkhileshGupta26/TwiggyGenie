/**
 * Haversine distance & realistic city-traffic ETA calculation.
 * Brief requirement: Delivery ETA = prep_minutes + distance-based travel time.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Estimate travel minutes from distance in km:
 * ~3.0 min/km urban rider average + 4 min pickup/handoff buffer.
 */
export function estimateTravelMinutes(distanceKm: number): number {
  const clamped = Math.max(0.5, Math.min(distanceKm, 25));
  return Math.round(clamped * 3 + 4);
}

export function calculateEtaMinutes(prepMinutes: number, distanceKm: number): number {
  return Math.round(prepMinutes + estimateTravelMinutes(distanceKm));
}
