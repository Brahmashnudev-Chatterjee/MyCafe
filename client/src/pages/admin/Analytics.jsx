import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../../api";
import AnimatedNumber from "../../components/AnimatedNumber";
import LoadingSkeleton from "../../components/LoadingSkeleton";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const axisCurrency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const goldSeries = { fill: "var(--color-primary)", stroke: "var(--surface)" };
const tealSeries = { fill: "var(--color-accent-teal)", stroke: "var(--surface)" };
const tickStyle = { fill: "var(--color-text-secondary)", fontSize: 12 };
const tooltipStyle = { backgroundColor: "var(--surface)", borderColor: "var(--secondary-edge)", color: "var(--ink)" };
const tooltipItemStyle = { color: "var(--ink)" };

function legendLabel(value) {
  return <span className="chart-legend-label">{value}</span>;
}

export default function Analytics() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    setData(null);
    setError("");
    apiRequest(`/admin/analytics?month=${month}`)
      .then((result) => { if (isCurrent) setData(result); })
      .catch((cause) => { if (isCurrent) setError(cause.message); });
    return () => { isCurrent = false; };
  }, [month]);

  const cards = data ? [
    ["Monthly sales", data.kpis.totalMonthlySales, (value) => currency.format(value)],
    ["Today’s orders", data.kpis.todayOrders, (value) => Math.round(value).toLocaleString("en-IN")],
    ["Registered customers", data.kpis.registeredCustomers, (value) => Math.round(value).toLocaleString("en-IN")],
    ["Monthly expenditure", data.kpis.totalMonthlyExpenditure, (value) => currency.format(value)],
    ["Net margin", data.kpis.netMargin, (value) => currency.format(value)]
  ] : [];

  return (
    <main className="operations-page analytics-page">
      <div className="page-heading-row"><div><h1>Analytics Dashboard</h1><p className="page-intro">Review sales, costs and order activity by month.</p></div>
        <label>Reporting month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      {!data ? !error && <LoadingSkeleton lines={5} /> : <>
        <section className="kpi-grid" aria-label="Key performance indicators">
          {cards.map(([label, value, format]) => <article className="kpi-card" key={label}><span>{label}</span><strong><AnimatedNumber value={value} format={format} /></strong></article>)}
        </section>
        <section className="chart-grid" aria-label="Sales charts">
          <article className="chart-card"><h2>Revenue vs expenditure</h2><p>Six-month rolling view ending in {data.month}.</p>
            <div className="chart-viewport">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.trend} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={tickStyle} minTickGap={16} />
                  <YAxis width={62} tick={tickStyle} tickFormatter={(value) => axisCurrency.format(value)} />
                  <Tooltip formatter={(value) => currency.format(value)} contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} cursor={{ fill: "var(--tint)" }} />
                  <Legend formatter={legendLabel} />
                  <Bar dataKey="sales" name="Revenue" {...goldSeries} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="expenditure" name="Expenditure" {...tealSeries} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
          <article className="chart-card"><h2>Paid sales mix</h2><p>Based only on line items from bills paid in the selected month.</p>
            {data.salesBreakdown.length === 0 ? <p className="empty-state chart-empty">No paid sales exist for this reporting month.</p> : <div className="chart-viewport">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.salesBreakdown} dataKey="value" nameKey="name" outerRadius="72%" isAnimationActive={false}>
                    {data.salesBreakdown.map((entry) => <Cell key={entry.name} {...(entry.name === "Offers" ? tealSeries : goldSeries)} />)}
                  </Pie>
                  <Tooltip formatter={(value) => currency.format(value)} contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} />
                  <Legend verticalAlign="bottom" formatter={legendLabel} />
                </PieChart>
              </ResponsiveContainer>
            </div>}
          </article>
        </section>
      </>}
    </main>
  );
}
