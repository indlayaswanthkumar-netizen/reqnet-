export function validatePositiveInt(value: number, label: string): string | null {
  if (!Number.isFinite(value) || value <= 0 || !Number.isInteger(value)) {
    return `${label} must be a positive whole number.`;
  }
  return null;
}

export function validateNonNegativeInt(value: number, label: string): string | null {
  if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
    return `${label} must be zero or a positive whole number.`;
  }
  return null;
}

export function validateCoordinates(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return 'Latitude must be between -90 and 90.';
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return 'Longitude must be between -180 and 180.';
  }
  return null;
}
