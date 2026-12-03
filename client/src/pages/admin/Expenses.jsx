import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { useNotifications } from "../../context/NotificationContext";
import LoadingSkeleton from "../../components/LoadingSkeleton";

const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = () => ({ category: "Payroll", title: "", staffMemberName: "", basePay: 0, bonus: 0, deductions: 0, amount: 0, expenseDate: today() });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function Expenses() {
  const { notify } = useNotifications();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [expenses, setExpenses] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const { expenses: entries } = await apiRequest(`/admin/expenses?month=${month}`);
      setExpenses(entries);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [month]);

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        basePay: Number(form.basePay), bonus: Number(form.bonus), deductions: Number(form.deductions), amount: Number(form.amount),
        expenseDate: new Date(`${form.expenseDate}T12:00:00`).toISOString()
      };
      await apiRequest("/admin/expenses", { method: "POST", body: JSON.stringify(payload) });
      setForm(emptyForm());
      await load();
      notify("Expense saved.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this expense record?")) return;
    try {
      await apiRequest(`/admin/expenses/${id}`, { method: "DELETE" });
      await load();
      notify("Expense deleted.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  const payrollTotal = form.category === "Payroll" ? Number(form.basePay) + Number(form.bonus) - Number(form.deductions) : 0;
  return (
    <main className="operations-page expenses-page">
      <div className="page-heading-row"><div><h1>Payroll & Expenditure</h1><p className="page-intro">Record payroll, stock purchases, utilities and rent.</p></div><label>Reporting month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label></div>
      {message && <p role="status" className="notice">{message}</p>}
      <form className="expense-form" onSubmit={submit}>
        <h2>Record a cost</h2><label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{["Payroll", "InventoryRestock", "Utilities", "Rent"].map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
        <div className="inline-fields"><label>Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label><label>Date<input type="date" value={form.expenseDate} onChange={(event) => setForm({ ...form, expenseDate: event.target.value })} required /></label></div>
        {form.category === "Payroll" ? <><label>Staff member<input value={form.staffMemberName} onChange={(event) => setForm({ ...form, staffMemberName: event.target.value })} /></label><div className="inline-fields"><label>Base pay<input type="number" min="0" step="0.01" value={form.basePay} onChange={(event) => setForm({ ...form, basePay: event.target.value })} required /></label><label>Bonus / overtime<input type="number" min="0" step="0.01" value={form.bonus} onChange={(event) => setForm({ ...form, bonus: event.target.value })} /></label><label>Deductions<input type="number" min="0" step="0.01" value={form.deductions} onChange={(event) => setForm({ ...form, deductions: event.target.value })} /></label></div><p className="calculated-total">Calculated payroll <strong>{money.format(payrollTotal)}</strong></p></> : <label>Amount<input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required /></label>}
        <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save expense"}</button>
      </form>
      <section className="management-section"><div className="page-heading-row"><h2>Recorded costs</h2><span>{expenses.length} expense{expenses.length === 1 ? "" : "s"}</span></div>{loading ? <LoadingSkeleton lines={4} /> : expenses.length === 0 ? <p className="empty-state">No costs have been recorded for this month.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="Recorded costs table"><table><thead><tr><th>Date</th><th>Category</th><th>Title</th><th>Staff</th><th>Amount</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{expenses.map((expense) => <tr key={expense._id}><td>{new Date(expense.expenseDate).toLocaleDateString()}</td><td>{expense.category}</td><td>{expense.title}</td><td>{expense.staffMemberName || "—"}</td><td>{money.format(expense.amount)}</td><td><button type="button" onClick={() => remove(expense._id)}>Delete</button></td></tr>)}</tbody></table></div>}</section>
    </main>
  );
}
