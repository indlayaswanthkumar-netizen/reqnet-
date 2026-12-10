export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.';
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  return null;
}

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
