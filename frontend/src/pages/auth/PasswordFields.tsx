export interface NewPassword { password: string; confirmPassword: string }
export const passwordProblem = ({ password, confirmPassword }: NewPassword) =>
  password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) ? "Use at least 8 characters with upper case, lower case and a number."
    : password !== confirmPassword ? "Passwords do not match." : "";

export function PasswordFields({ value, onChange }: { value: NewPassword; onChange(v: NewPassword): void }) {
  const field = (key: keyof NewPassword, label: string) => <label className="block text-sm font-medium">{label}<input className="input mt-1" type="password" autoComplete="new-password" maxLength={72} value={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })} /></label>;
  const problem = passwordProblem(value);
  return <>{field("password", "New password")}{field("confirmPassword", "Confirm new password")}{value.password && problem && <p className="text-xs text-amber-700">{problem}</p>}</>;
}
