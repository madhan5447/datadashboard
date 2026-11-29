"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Inv = { invoice_id: string; inv_date: string | null; invoice_no: string | null; customer_name: string; status: string | null; due_date: string | null; amount: number; balance: number; phone: string | null; address: string | null };
type Cust = { key: string; name: string; phone: string | null; inv: Inv[]; orders: number; total: number; avg: number; outstanding: number; first: string | null; last: string | null; type: string };

const COLORS = ["#9a2a38", "#d9a441", "#2d6a4f", "#1d6fa5", "#b5452f", "#6a4c93", "#3a9d8f", "#8a7a6b"];
const PER = 12;
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const short = (n: number) => (n >= 100000 ? (n / 100000).toFixed(1) + "L" : n >= 1000 ? Math.round(n / 1000) + "k" : String(Math.round(n)));
const keyOf = (s: string) => s.toLowerCase().replace(/^(mr|mrs|ms|miss|dr|smt|sri|shri|thiru)\.?\s+/, "").replace(/\s+/g, " ").trim();
const dstr = (d?: string | null) => (d ? new Date(d + "T00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
const num = (v: string) => parseFloat(v.replace(/[₹,\s]/g, "")) || 0;
const toDate = (v: string) => { const [d, m, y] = v.split("/"); return d && m && y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : null; };
const toPhone = (v: string) => { const dg = v.replace(/\D/g, ""); return dg.length >= 10 ? dg.slice(-10) : null; };

function parseCsv(text: string) {
  const rows: string[][] = []; let cur = [""], q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; } else q = false; } else cur[cur.length - 1] += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") cur.push("");
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; rows.push(cur); cur = [""]; }
    else cur[cur.length - 1] += ch;
  }
  rows.push(cur);
  return rows.filter((r) => r.some((c) => c.trim()));
}

function Pie3D({ data }: { data: [string, number][] }) {
  const total = data.reduce((s, d) => s + d[1], 0); let acc = 0;
  const stops = data.map(([, v], i) => { const a = (acc / total) * 100; acc += v; return `${COLORS[i % 8]} ${a}% ${(acc / total) * 100}%`; }).join(",");
  return (
    <div className="pieRow">
      <div className="pieStage"><div className="pie3d">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="layer" style={{ transform: `translateZ(${-i * 3}px)`, filter: i ? "brightness(.55)" : "none", background: `conic-gradient(${stops || "#ddd 0 100%"})` }} />
        ))}
      </div></div>
      <div>{data.map(([k, v], i) => <div key={k} className="leg"><i style={{ background: COLORS[i % 8] }} />{k} <b>{v}</b> <small className="muted">({total ? Math.round((v / total) * 100) : 0}%)</small></div>)}</div>
    </div>
  );
}

function Cols3D({ data, money }: { data: [string, number][]; money?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  if (!data.length) return <p className="muted">No data available</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="cols3d" style={{ minWidth: data.length * 74 }}>
        {data.map(([k, v], i) => (
          <div key={k} className="c3"><b>{money ? "₹" + short(v) : v}</b>
            <div className="b3" style={{ height: (v / max) * 140 + 12, background: `linear-gradient(180deg,${COLORS[i % 8]},${COLORS[i % 8]}bb)` }} />
            <small title={k}>{k}</small></div>
        ))}
      </div>
    </div>
  );
}

export default function Invoices() {
  const [rows, setRows] = useState<Inv[]>([]);
  const [loading, setLoading] = useState(true); const [msg, setMsg] = useState("");
  const [q, setQ] = useState(""); const [type, setType] = useState("all"); const [sort, setSort] = useState("total");
  const [page, setPage] = useState(1); const [openKey, setOpenKey] = useState<string | null>(null);
  const [range, setRange] = useState("all"); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [gran, setGran] = useState("month");

  const load = async () => {
    setLoading(true); let all: Inv[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("invoices").select("*").range(from, from + 999);
      if (error) { setMsg("Invoices table not found. Run invoices.sql in the Supabase SQL Editor. (" + error.message + ")"); break; }
      all = all.concat(data as Inv[]); if (!data || data.length < 1000) break;
    }
    setRows(all); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (list: Inv[], status: string) => {
    if (!list.length) return;
    let err: string | null = null;
    if (status === "Paid") {
      const { error } = await supabase.from("invoices").update({ status, balance: 0 }).in("invoice_id", list.map((i) => i.invoice_id));
      err = error?.message || null;
    } else {
      for (const i of list) {
        const { error } = await supabase.from("invoices").update({ status, balance: status === "Draft" ? 0 : i.amount }).eq("invoice_id", i.invoice_id);
        if (error) { err = error.message; break; }
      }
    }
    if (err) return setMsg("Error: " + err);
    setMsg(`✅ ${list.length} invoice(s) marked as ${status}`); load();
  };

  const importCsv = async (file: File) => {
    const t = parseCsv(await file.text()); const head = t[0].map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ""));
    const g = (c: string[], k: string) => c[head.indexOf(k)]?.trim() || "";
    const map = new Map<string, any>();
    t.slice(1).forEach((c) => {
      const id = g(c, "invoice_id") && !/e\+/i.test(g(c, "invoice_id")) ? g(c, "invoice_id") : g(c, "invoice#");
      if (!id || !g(c, "customer name")) return;
      map.set(id, { invoice_id: id, inv_date: toDate(g(c, "date")), invoice_no: g(c, "invoice#") || null, customer_name: g(c, "customer name"), status: g(c, "invoice status") || null, due_date: toDate(g(c, "due date")), amount: num(g(c, "invoice amount")), balance: num(g(c, "balance")), phone: toPhone(g(c, "phone")), address: g(c, "billing address") || null });
    });
    const paid = new Set(rows.filter((r) => r.status === "Paid").map((r) => r.invoice_id));
    const data = Array.from(map.values()).map((o) => (paid.has(o.invoice_id) && o.status !== "Paid" ? { ...o, status: "Paid", balance: 0 } : o));
    for (let i = 0; i < data.length; i += 200) {
      const { error } = await supabase.from("invoices").upsert(data.slice(i, i + 200), { onConflict: "invoice_id" });
      if (error) return setMsg("Error: " + error.message);
    }
    setMsg(`✅ ${data.length} invoices imported (existing invoices are updated)`); load();
  };

  const [rf, rt] = useMemo<[Date | null, Date | null]>(() => {
    const now = new Date(), day = 86400000, t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === "today") return [t0, null];
    if (range === "7") return [new Date(+t0 - 6 * day), null];
    if (range === "30") return [new Date(+t0 - 29 * day), null];
    if (range === "month") return [new Date(now.getFullYear(), now.getMonth(), 1), null];
    if (range === "last") return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)];
    if (range === "year") return [new Date(now.getFullYear(), 0, 1), null];
    if (range === "custom") return [from ? new Date(from + "T00:00") : null, to ? new Date(+new Date(to + "T00:00") + day) : null];
    return [null, null];
  }, [range, from, to]);
  const scoped = useMemo(() => rows.filter((r) => { if (!rf && !rt) return true; const d = new Date((r.inv_date || "1970-01-01") + "T00:00"); return (!rf || d >= rf) && (!rt || d < rt); }), [rows, rf, rt]);

  const build = (src: Inv[]): Cust[] => {
    const m = new Map<string, Inv[]>();
    src.forEach((r) => { const k = keyOf(r.customer_name); m.set(k, [...(m.get(k) || []), r]); });
    return Array.from(m.entries()).map(([key, inv]) => {
      inv.sort((a, b) => (b.inv_date || "").localeCompare(a.inv_date || ""));
      const real = inv.filter((i) => i.status !== "Draft");
      const total = real.reduce((s, i) => s + Number(i.amount), 0);
      const dates = real.map((i) => i.inv_date).filter(Boolean) as string[];
      return {
        key, inv, name: inv[0].customer_name, phone: inv.find((i) => i.phone)?.phone || null,
        orders: real.length, total, avg: real.length ? total / real.length : 0,
        outstanding: real.reduce((s, i) => s + Number(i.balance), 0),
        first: dates.length ? dates[dates.length - 1] : null, last: dates[0] || null,
        type: real.length >= 2 ? "Repeat" : real.length === 1 ? "One-time" : "Draft only",
      };
    });
  };
  const custs = useMemo(() => build(scoped), [scoped]);
  const allCusts = useMemo(() => build(rows), [rows]);
  const open = openKey ? allCusts.find((c) => c.key === openKey) || null : null;

  const st = useMemo(() => {
    const act = custs.filter((c) => c.orders > 0), real = scoped.filter((r) => r.status !== "Draft");
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en", { month: "short" }) + " " + String(d.getFullYear()).slice(2), v: 0 }; });
    real.forEach((r) => { const m = months.find((x) => x.key === (r.inv_date || "").slice(0, 7)); if (m) m.v += Number(r.amount); });
    const status: Record<string, number> = {}; scoped.forEach((r) => { const k = r.status || "Other"; status[k] = (status[k] || 0) + 1; });
    return {
      revenue: real.reduce((s, r) => s + Number(r.amount), 0), customers: act.length, invoices: real.length,
      repeat: act.filter((c) => c.type === "Repeat").length, outstanding: real.reduce((s, r) => s + Number(r.balance), 0),
      top: [...act].sort((a, b) => b.total - a.total).slice(0, 6).map((c) => [c.name.replace(/^(Mr|Mrs|Ms)\.?\s+/i, ""), c.total] as [string, number]),
      repeatTop: [...act].sort((a, b) => b.orders - a.orders).slice(0, 6).map((c) => [c.name.replace(/^(Mr|Mrs|Ms)\.?\s+/i, ""), c.orders] as [string, number]),
      months: months.map((m) => [m.label, m.v] as [string, number]), status: Object.entries(status),
    };
  }, [custs, scoped]);

  const report = useMemo(() => {
    const m = new Map<string, { inv: number; sales: number; pending: number; cust: Set<string> }>();
    scoped.filter((r) => r.status !== "Draft" && r.inv_date).forEach((r) => {
      const d = r.inv_date as string, k = gran === "day" ? d : gran === "year" ? d.slice(0, 4) : d.slice(0, 7);
      const e = m.get(k) || { inv: 0, sales: 0, pending: 0, cust: new Set<string>() };
      e.inv++; e.sales += Number(r.amount); e.pending += Number(r.balance); e.cust.add(keyOf(r.customer_name)); m.set(k, e);
    });
    return Array.from(m.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [scoped, gran]);
  const plabel = (k: string) => (gran === "day" ? dstr(k) : gran === "year" ? k : new Date(k + "-01T00:00").toLocaleString("en", { month: "short", year: "numeric" }));
  const chartData = report.slice(0, 12).reverse().map(([k, e]) => [gran === "day" ? new Date(k + "T00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : plabel(k), e.sales] as [string, number]);
  const tot = report.reduce((a, [, e]) => ({ inv: a.inv + e.inv, sales: a.sales + e.sales, pending: a.pending + e.pending }), { inv: 0, sales: 0, pending: 0 });

  const list = custs.filter((c) => {
    const t = q.toLowerCase();
    const ok = !t || c.name.toLowerCase().includes(t) || (c.phone || "").includes(t.replace(/\D/g, "") || "~~");
    const ty = type === "all" || (type === "repeat" && c.type === "Repeat") || (type === "one" && c.type === "One-time") || (type === "due" && c.outstanding > 0);
    return ok && ty;
  }).sort((a, b) => sort === "orders" ? b.orders - a.orders : sort === "recent" ? (b.last || "").localeCompare(a.last || "") : sort === "due" ? b.outstanding - a.outstanding : b.total - a.total);
  const pages = Math.max(1, Math.ceil(list.length / PER)); const shown = list.slice((page - 1) * PER, page * PER);

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([["name,phone,orders,total_spent,avg_order,first_purchase,last_purchase,outstanding,type", ...list.map((c) => [c.name, c.phone, c.orders, c.total, Math.round(c.avg), c.first, c.last, c.outstanding, c.type].map(esc).join(","))].join("\n")], { type: "text/csv" }));
    a.download = "customers-purchases.csv"; a.click();
  };

  const overdue = rows.filter((r) => r.status === "Overdue").sort((a, b) => (b.inv_date || "").localeCompare(a.inv_date || ""));
  const kpis = [["Total Sales", inr(st.revenue), "💰"], ["Customers", st.customers, "👥"], ["Invoices", st.invoices, "🧾"], ["Repeat Customers", `${st.repeat} (${st.customers ? Math.round((st.repeat / st.customers) * 100) : 0}%)`, "🔁"], ["Pending Amount", inr(st.outstanding), "⏳"]];
  const tcls = (t: string) => ({ background: t === "Repeat" ? "#d9a44133" : "var(--soft)", color: t === "Repeat" ? "#a8731a" : "var(--pri)" });

  return (<>
    <div className="rangebar">
      <label className="btn">⬆️ Import Invoices CSV<input type="file" accept=".csv" hidden onChange={(e) => e.target.files && importCsv(e.target.files[0])} /></label>
      <button className="btn alt" onClick={exportCsv}>⬇️ Export customers</button>
    </div>
    <div className="rangebar">📅
      {[["all", "All time"], ["today", "Today"], ["7", "7 days"], ["30", "30 days"], ["month", "This month"], ["last", "Last month"], ["year", "This year"], ["custom", "Custom"]].map(([k, l]) => (
        <button key={k} className={range === k ? "pill on" : "pill"} onClick={() => { setRange(k); setPage(1); }}>{l}</button>))}
      {range === "custom" && <><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="muted">to</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></>}
    </div>
    {msg && <p style={{ color: msg.startsWith("✅") ? "green" : "crimson" }}>{msg}</p>}
    {loading && <p className="muted">Loading...</p>}
    {!loading && !rows.length && !msg && <div className="card"><h4>No invoices imported yet</h4><p className="muted">Click "Import Invoices CSV" above and upload your invoice export file.</p></div>}

    {rows.length > 0 && <>
      <div className="kpis">{kpis.map(([l, v, i], n) => <div className={"kpi3d k" + n} key={l as string}><span className="kico">{i}</span><small>{l}</small><h2 style={{ fontSize: 28 }}>{v}</h2></div>)}</div>
      <div className="grid">
        <div className="card"><h4>🔁 Repeat vs One-time Customers</h4><Pie3D data={[["Repeat", st.repeat], ["One-time", st.customers - st.repeat]]} /></div>
        <div className="card"><h4>🧾 Invoice Status</h4><Pie3D data={st.status as [string, number][]} /></div>
        <div className="card wide"><h4>💎 Top Customers by Spend</h4><Cols3D data={st.top} money /></div>
        <div className="card wide"><h4>🔁 Most Frequent Buyers (orders)</h4><Cols3D data={st.repeatTop} /></div>
        <div className="card" style={{ gridColumn: "1 / -1" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <h4 style={{ margin: 0 }}>📈 Sales Report</h4>
            <div className="rangebar" style={{ margin: 0 }}>{[["day", "Daily"], ["month", "Monthly"], ["year", "Yearly"]].map(([k, l]) => <button key={k} className={gran === k ? "pill on" : "pill"} onClick={() => setGran(k)}>{l}</button>)}</div>
          </div>
          <Cols3D data={chartData} money />
          <div style={{ overflow: "auto", maxHeight: 380, marginTop: 12 }}><table><thead><tr>{["Period", "Invoices", "Customers", "Sales", "Pending"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{report.map(([k, e]) => <tr key={k}><td><b>{plabel(k)}</b></td><td>{e.inv}</td><td>{e.cust.size}</td><td>{inr(e.sales)}</td><td style={{ color: e.pending > 0 ? "crimson" : undefined }}>{e.pending > 0 ? inr(e.pending) : "—"}</td></tr>)}
              <tr><td><b>Total</b></td><td><b>{tot.inv}</b></td><td>—</td><td><b>{inr(tot.sales)}</b></td><td><b>{tot.pending > 0 ? inr(tot.pending) : "—"}</b></td></tr></tbody></table></div>
        </div>
      </div>

      {overdue.length > 0 && <div className="card" style={{ marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h4 style={{ margin: 0 }}>⏳ Overdue Invoices - all time ({overdue.length}) · {inr(overdue.reduce((s, r) => s + Number(r.balance), 0))}</h4>
          <button className="btn" onClick={() => confirm(`Mark all ${overdue.length} overdue invoices as Paid?`) && setStatus(overdue, "Paid")}>✔ Mark all as Paid</button>
        </div>
        <div style={{ overflowX: "auto", marginTop: 12 }}><table><thead><tr>{["Invoice #", "Customer", "Date", "Amount", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{overdue.map((r) => <tr key={r.invoice_id}><td>{r.invoice_no}</td><td><b>{r.customer_name}</b></td><td>{dstr(r.inv_date)}</td><td>{inr(Number(r.amount))}</td>
            <td><button className="btn" style={{ padding: "6px 12px" }} onClick={() => setStatus([r], "Paid")}>✔ Paid</button></td></tr>)}</tbody></table></div>
      </div>}

      <div className="card" style={{ marginTop: 16 }}>
        <h4>👥 Customers ({list.length})</h4>
        <div className="filters">
          <input placeholder="🔍 Name / phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="all">All customers</option><option value="repeat">Repeat only</option><option value="one">One-time only</option><option value="due">Pending amount</option></select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="total">Sort: Total spent</option><option value="orders">Sort: Orders</option><option value="recent">Sort: Recent</option><option value="due">Sort: Pending</option></select>
        </div>
        <div style={{ overflowX: "auto" }}><table><thead><tr>{["Customer", "Phone", "Orders", "Total Spent", "Avg Order", "Last Purchase", "Pending", "Type"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{shown.map((c) => <tr key={c.key} onClick={() => setOpenKey(c.key)} style={{ cursor: "pointer" }}>
            <td><div className="who"><i className="av">{c.name.replace(/^(Mr|Mrs|Ms)\.?\s+/i, "").charAt(0).toUpperCase()}</i><b>{c.name}</b></div></td>
            <td>{c.phone}</td><td><b>{c.orders}</b></td><td>{inr(c.total)}</td><td>{inr(c.avg)}</td><td>{dstr(c.last)}</td>
            <td style={{ color: c.outstanding > 0 ? "crimson" : undefined }}>{c.outstanding > 0 ? inr(c.outstanding) : "—"}</td>
            <td><span className="chip" style={tcls(c.type)}>{c.type}</span></td></tr>)}</tbody></table></div>
        <div className="pager"><small>{list.length} customers · click a row for full details</small><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button> {page}/{pages} <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next ›</button></div></div>
      </div>
    </>}

    {open && <div className="modal" onClick={() => setOpenKey(null)}><div className="card form" style={{ width: 760 }} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div className="who"><i className="av" style={{ width: 48, height: 48, fontSize: 20 }}>{open.name.replace(/^(Mr|Mrs|Ms)\.?\s+/i, "").charAt(0).toUpperCase()}</i>
          <div><h3 style={{ margin: 0 }}>{open.name}</h3><span className="chip" style={tcls(open.type)}>{open.type}</span> <small className="muted">{open.phone || "No phone"}</small></div></div>
        <div className="acts">{open.phone && <a href={`https://wa.me/91${open.phone}`} target="_blank">💬</a>}<button onClick={() => setOpenKey(null)}>✖</button></div>
      </div>
      <div className="two" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        {[["Total Spent", inr(open.total)], ["Orders", open.orders], ["Avg Order", inr(open.avg)], ["Pending", inr(open.outstanding)]].map(([l, v]) => <div key={l as string} className="card" style={{ padding: 12 }}><small className="muted">{l}</small><h3 style={{ margin: "2px 0 0" }}>{v}</h3></div>)}
      </div>
      {open.inv.some((i) => i.status === "Overdue") && <div><button className="btn" onClick={() => setStatus(open.inv.filter((i) => i.status === "Overdue"), "Paid")}>✔ Mark this customer's overdue invoices as Paid</button></div>}
      <p className="muted" style={{ margin: 0 }}>First purchase: <b>{dstr(open.first)}</b> · Last purchase: <b>{dstr(open.last)}</b></p>
      <div style={{ overflowX: "auto" }}><table><thead><tr>{["Invoice #", "Date", "Status", "Amount", "Balance", "Change status"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{open.inv.map((i) => <tr key={i.invoice_id}><td>{i.invoice_no}</td><td>{dstr(i.inv_date)}</td>
          <td><span className="chip" style={i.status === "Overdue" ? { background: "#c1121f22", color: "#c1121f" } : i.status === "Draft" ? {} : { background: "#2d6a4f22", color: "#2d6a4f" }}>{i.status}</span></td>
          <td>{inr(Number(i.amount))}</td><td>{Number(i.balance) > 0 ? inr(Number(i.balance)) : "—"}</td>
          <td><select value={i.status || ""} onChange={(e) => setStatus([i], e.target.value)} style={{ padding: 6, width: "auto" }}><option>Paid</option><option>Overdue</option><option>Draft</option></select></td></tr>)}</tbody></table></div>
    </div></div>}
  </>);
}
