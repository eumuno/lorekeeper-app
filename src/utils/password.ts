// Author: EuMuno (@eumuno)

export type PasswordStrengthLevel = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordRequirements {
  minLength: boolean;
  hasLower: boolean;
  hasUpper: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  level: PasswordStrengthLevel;
  requirements: PasswordRequirements;
}

export const PASSWORD_MIN_LENGTH = 8;

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const requirements: PasswordRequirements = {
    minLength: password.length >= PASSWORD_MIN_LENGTH,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  let rawScore = 0;
  if (requirements.minLength) rawScore += 1;
  if (requirements.hasLower && requirements.hasUpper) rawScore += 1;
  if (requirements.hasNumber) rawScore += 1;
  if (requirements.hasSymbol || password.length >= 14) rawScore += 1;

  if (!requirements.minLength && rawScore > 1) {
    rawScore = 1;
  }

  const score = Math.min(4, Math.max(0, rawScore)) as 0 | 1 | 2 | 3 | 4;

  let level: PasswordStrengthLevel = 'weak';
  if (score >= 4) level = 'strong';
  else if (score === 3) level = 'good';
  else if (score === 2) level = 'fair';

  return { score, level, requirements };
}
