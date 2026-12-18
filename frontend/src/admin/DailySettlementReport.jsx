import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
} from "lucide-react";
import { authenticatedFetch } from "./auth";
import { buildSettlementPdfBlob } from "./pdfExport";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const money = (value) => currencyFormatter.format(Number(value || 0));

function todayIstDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function orderStatusLabel(status) {
  if (status === "COLLECTED") return "Delivered";
  if (status === "CANCELLED" || status === "REJECTED") return "Cancelled";
  return "Pending";
}

export default function DailySettlementReport({ restaurants }) {
  const [reportDate, setReportDate] = useState(todayIstDate);
  const [restaurantFilter, setRestaurantFilter] = useState("all");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        date: reportDate,
        restaurant: restaurantFilter,
      });
      const response = await authenticatedFetch(
        `/api/cms/reports/daily-settlement/?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.summary) {
        throw new Error(
          data?.message || data?.detail || "Unable to load daily settlement report."
        );
      }
      setReport(data);
    } catch (err) {
      setError(err.message || "Unable to load daily settlement report.");
    } finally {
      setLoading(false);
    }
  }, [reportDate, restaurantFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadReport();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadReport]);

  function handleDownloadPdf() {
    if (!report) return;
    const blob = buildSettlementPdfBlob(report, restaurantFilter);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `daily-settlement-${report.date}-${restaurantFilter}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="menu-management admin-settlement-report">
      <div className="menu-page-header">
        <div>
          <span className="menu-eyebrow">DAILY SETTLEMENT</span>
          <h1>Daily Settlement Report</h1>
          <p>Daily settled orders and revenue summary (IST).</p>
        </div>

        <div className="admin-settlement-actions">
          <button
            type="button"
            className="menu-refresh-button"
            onClick={loadReport}
            disabled={loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <button
            type="button"
            className="menu-refresh-button"
            onClick={handleDownloadPdf}
            disabled={!report || loading}
          >
            <Download size={16} /> Download PDF
          </button>
          <button
            type="button"
            className="menu-add-button"
            onClick={() => window.print()}
            disabled={!report || loading}
          >
            <Printer size={16} /> Print Report
          </button>
        </div>
      </div>

      <section className="menu-category-panel admin-settlement-filters">
        <label className="admin-category-field">
          <span>
            <Calendar size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />
            Date (IST)
          </span>
          <input
            type="date"
            value={reportDate}
            onChange={(event) => setReportDate(event.target.value)}
          />
        </label>

        <label className="admin-category-field">
          <span>Restaurant</span>
          <select
            value={restaurantFilter}
            onChange={(event) => setRestaurantFilter(event.target.value)}
          >
            <option value="all">All (Amirtham + Meridian)</option>
            {restaurants.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {error && (
        <div className="admin-alert admin-alert-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="menu-loading">Loading daily settlement report...</div>
      ) : report ? (
        <section className="menu-items-panel">
          <div className="menu-panel-heading">
            <div>
              <h2>Settlement Summary — {report.date}</h2>
              <p>
                Delivered: <strong>{report.summary.settled_count}</strong> ·
                Pending: <strong>{report.summary.pending_count}</strong> ·
                Cancelled: <strong>{report.summary.cancelled_count}</strong>
              </p>
            </div>
            <FileSpreadsheet size={20} />
          </div>

          <div className="admin-table-wrap">
            <table className="admin-report-table">
              <thead>
                <tr>
                  <th>Restaurant</th>
                  <th>Delivered Orders</th>
                  <th>Subtotal</th>
                  <th>Discount</th>
                  <th>GST</th>
                  <th>Net Settlement</th>
                </tr>
              </thead>
              <tbody>
                {report.by_restaurant.map((row) => (
                  <tr key={row.restaurant_slug}>
                    <td>
                      <strong>{row.restaurant_name}</strong>
                    </td>
                    <td>{row.settled_count}</td>
                    <td>{money(row.gross_subtotal)}</td>
                    <td>{money(row.discount_total)}</td>
                    <td>{money(row.gst_total)}</td>
                    <td>
                      <strong>{money(row.settled_total)}</strong>
                    </td>
                  </tr>
                ))}
                <tr className="admin-report-total-row">
                  <td>
                    <strong>Total</strong>
                  </td>
                  <td>
                    <strong>{report.summary.settled_count}</strong>
                  </td>
                  <td>
                    <strong>{money(report.summary.gross_subtotal)}</strong>
                  </td>
                  <td>
                    <strong>{money(report.summary.discount_total)}</strong>
                  </td>
                  <td>
                    <strong>{money(report.summary.gst_total)}</strong>
                  </td>
                  <td>
                    <strong>{money(report.summary.settled_total)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="admin-settlement-orders-wrap">
            <h3>Orders ({report.orders.length})</h3>
            {report.orders.length === 0 ? (
              <p className="menu-empty-small">No orders recorded for this date.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-report-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Restaurant</th>
                      <th>Customer Name</th>
                      <th>Mobile Number</th>
                      <th>Status</th>
                      <th>Subtotal</th>
                      <th>Discount</th>
                      <th>GST</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.orders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <strong>{order.order_code}</strong>
                        </td>
                        <td>{order.restaurant_name}</td>
                        <td>{order.customer_name}</td>
                        <td>{order.customer_mobile}</td>
                        <td>{orderStatusLabel(order.status)}</td>
                        <td>{money(order.subtotal)}</td>
                        <td>{money(order.discount_amount)}</td>
                        <td>{money(order.gst_amount)}</td>
                        <td>
                          <strong>{money(order.total)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
