/** Keep typed answers inside the digit cap. Non-digits are ignored. */
export function appendDigit(current: string, digit: string, maxDigits: number): string {
  if (!/^[0-9]$/.test(digit)) return current;
  if (current.length >= maxDigits) return current;
  return current + digit;
}

export function backspaceDigit(current: string): string {
  return current.slice(0, -1);
}
