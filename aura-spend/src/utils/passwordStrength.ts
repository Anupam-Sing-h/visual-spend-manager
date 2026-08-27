/**
 * Password Strength Meter (S06-T05 · PRD FR-VLT-01).
 * Evaluates passwords for minimum 8 characters and calculates a 0–4 strength rating.
 */

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  colorClass: string;
  isValid: boolean;
  issues: string[];
}

export function calculatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password || password.length === 0) {
    return {
      score: 0,
      label: "Too short",
      colorClass: "bg-hairline",
      isValid: false,
      issues: ["Password must be at least 8 characters"],
    };
  }

  const issues: string[] = [];
  if (password.length < 8) {
    issues.push("Must be at least 8 characters");
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);

  if (password.length < 8) {
    return {
      score: 0,
      label: "Too short",
      colorClass: "bg-coral",
      isValid: false,
      issues,
    };
  }

  let points = 1; // Passed length >= 8

  if (password.length >= 12) points += 1;
  if (hasLower && hasUpper) points += 1;
  if (hasNumber) points += 0.5;
  if (hasSpecial) points += 0.5;

  const score = Math.min(4, Math.max(1, Math.floor(points))) as 1 | 2 | 3 | 4;

  let label: "Weak" | "Fair" | "Good" | "Strong" = "Weak";
  let colorClass = "bg-coral";

  switch (score) {
    case 1:
      label = "Weak";
      colorClass = "bg-coral";
      break;
    case 2:
      label = "Fair";
      colorClass = "bg-amber";
      break;
    case 3:
      label = "Good";
      colorClass = "bg-mint";
      break;
    case 4:
      label = "Strong";
      colorClass = "bg-emerald-500";
      break;
  }

  return {
    score,
    label,
    colorClass,
    isValid: true,
    issues,
  };
}
