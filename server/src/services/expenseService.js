export function calculatePayroll({ basePay, bonus = 0, deductions = 0 }) {
  for (const [field, value] of Object.entries({ basePay, bonus, deductions })) {
    if (!Number.isFinite(value) || value < 0) {
      throw Object.assign(new TypeError(`${field} must be a non-negative number`), { status: 422 });
    }
  }
  if (deductions > basePay + bonus) {
    throw Object.assign(new RangeError("Deductions cannot exceed base pay plus bonus"), { status: 422 });
  }
  return Math.round((basePay + bonus - deductions + Number.EPSILON) * 100) / 100;
}
