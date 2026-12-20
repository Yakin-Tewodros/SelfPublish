const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'moderator',
  'root',
  'system',
  'support',
  'selfpublish',
  'staff',
  'official',
]);

const USERNAME_PATTERN =
  /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,'_-]*[\p{L}\p{N}\p{M}.]$/u;

export const USERNAME_MIN_LENGTH = 2;
export const USERNAME_MAX_LENGTH = 40;

export function validateUsername(raw: string): string | null {
  const name = raw.trim();
  if (name.length < USERNAME_MIN_LENGTH) {
    return `Name must be at least ${USERNAME_MIN_LENGTH} characters.`;
  }
  if (name.length > USERNAME_MAX_LENGTH) {
    return `Name must be ${USERNAME_MAX_LENGTH} characters or fewer.`;
  }
  if (/\s{2,}/.test(name)) {
    return 'Name cannot contain consecutive spaces.';
  }
  if (!USERNAME_PATTERN.test(name)) {
    return 'Please enter a valid name';
  }
  if (RESERVED_USERNAMES.has(name.toLowerCase())) {
    return 'This name is reserved. Please choose another.';
  }
  return null;
}
