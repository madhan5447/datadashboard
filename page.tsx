"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase, Contact } from "@/lib/supabase";

type C = Contact & { created_at?: string };
const empty: C = { name: "", phone: "", email: "", city: "", community: "", tags: "", notes: "", consent: false };
const COLORS = ["#8a4b0f", "#2d6a4f", "#1d3557", "#c1121f", "#e9a23b", "#6a4c93", "#118ab2", "#7a7a7a"];
const PER = 12;
const tagsOf = (r: C) => (r.tags || "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
const cityOf = (r: C) => (r.city || "").trim().toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
const count = (a: string[]) =>
  Object.entries(a.filter(Boolean).reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {} as Record<string, number>)).sort((x, y) => y[1] - x[1]);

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

function Bars({ data, color }: { data: [string, number][]; color: string }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  if (!data.length) return <p className="muted">Data illa</p>;
  return <>{data.slice(0, 7).map(([k, v]) => (
    <div key={k} className="brow"><span>{k}</span><div className="track"><div style={{ width: `${(v / max) * 100}%`, background: color }} /></div><b>{v}</b></div>
  ))}</>;
}

function Donut({ data }: { data: [string, number][] }) {
  const total = data.reduce((s, d) => s + d[1], 0); let acc = 0;
  const stops = data.map(([, v], i) => { const s = (acc / total) * 100; acc += v; return `${COLORS[i % 8]} ${s}% ${(acc / total) * 100}%`; }).join(",");
  return (
    <div className="donutwrap">
      <div className="donut" style={{ background: `conic-gradient(${stops || "#eee 0 100%"})` }}><div>{total}</div></div>
      <div>{data.slice(0, 6).map(([k, v], i) => <div key={k} className="leg"><i style={{ background: COLORS[i % 8] }} />{k} <b>{v}</b></div>)}</div>
    </div>
  );
}

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [rows, setRows] = useState<C[]>([]);
  const [view, setView] = useState<"dash" | "contacts" | "import">("dash");
  const [form, setForm] = useState<C | null>(null);
  const [q, setQ] = useState(""); const [fCity, setFCity] = useState(""); const [fComm, setFComm] = useState(""); const [fTag, setFTag] = useState("");
  const [page, setPage] = useState(1); const [msg, setMsg] = useState(""); const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = async () => {
    setLoading(true);
    let all: C[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("contacts").select("*").order("created_at", { ascending: false }).range(from, from + 999);
      if (error) { setMsg(error.message); break; }
      all = all.concat(data as C[]); if (!data || data.length < 1000) break;
    }
    setRows(all); setLoading(false);
  };
  useEffect(() => { if (session) load(); }, [session]);

  const login = async () => { const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) setMsg(error.message); };

  const save = async () => {
    if (!form || !form.name.trim()) return setMsg("Name venum");
    const { id, created_at, ...rest } = form;
    const { error } = id ? await supabase.from("contacts").update(rest).eq("id", id) : await supabase.from("contacts").insert(rest);
    if (error) return setMsg(error.message);
    setForm(null); setMsg(""); load();
  };
  const remove = async (id?: string) => { if (id && confirm("Delete pannanuma?")) { await supabase.from("contacts").delete().eq("id", id); load(); } };

  const importCsv = async (file: File) => {
    const t = parseCsv(await file.text()); const head = t[0].map((h) => h.trim().toLowerCase());
    const data = t.slice(1).map((c) => {
      const o: any = {}; head.forEach((h, i) => (o[h] = c[i]?.trim() || null));
      return { name: o.name, phone: o.phone, email: o.email, city: o.city, community: o.community, tags: o.tags, notes: o.notes, consent: ["yes", "true", "1"].includes((o.consent || "").toLowerCase()) };
    }).filter((o) => o.name);
    for (let i = 0; i < data.length; i += 500) {
      const { error } = await supabase.from("contacts").insert(data.slice(i, i + 500));
      if (error) return setMsg("Error: " + error.message);
    }
    setMsg(`✅ ${data.length} contacts import aachu`); load();
  };
  const template = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["name,phone,email,city,community,tags,notes,consent\nRamesh Iyer,9876543210,ramesh@mail.com,Chennai,Iyer,\"customer,purohit\",Sample,yes\n"], { type: "text/csv" }));
    a.download = "contacts-template.csv"; a.click();
  };
  const exportCsv = () => {
    const h = ["name", "phone", "email", "city", "community", "tags", "notes", "consent"];
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([[h.join(","), ...filtered.map((r: any) => h.map((k) => esc(r[k])).join(","))].join("\n")], { type: "text/csv" }));
    a.download = "contacts.csv"; a.click();
  };

  const s = useMemo(() => {
    const cities = count(rows.map(cityOf)), comms = count(rows.map((r) => (r.community || "").trim())), tags = count(rows.flatMap(tagsOf));
    const consent = rows.filter((r) => r.consent).length;
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString("en", { month: "short" }), n: 0 }; });
    rows.forEach((r) => { const d = new Date(r.created_at || ""); const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`); if (m) m.n++; });
    return { cities, comms, tags, consent, months, thisMonth: months[5].n, withPhone: rows.filter((r) => r.phone).length };
  }, [rows]);

  const filtered = rows.filter((r) => {
    const txt = [r.name, r.phone, r.email, r.city, r.community, r.tags, r.notes].join(" ").toLowerCase();
    return txt.includes(q.toLowerCase()) && (!fCity || cityOf(r) === fCity) && (!fComm || r.community === fComm) && (!fTag || tagsOf(r).includes(fTag));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const shown = filtered.slice((page - 1) * PER, page * PER);
  const mx = Math.max(1, ...s.months.map((m) => m.n));

  if (!session) return (<><style>{css}</style>
    <div className="login"><div className="card" style={{ width: 320, display: "grid", gap: 10 }}>
      <h2 style={{ margin: 0 }}>🪔 Agrahara</h2><p className="muted" style={{ margin: 0 }}>Admin Login</p>
      <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()} />
      <button className="btn" onClick={login}>Login</button><small style={{ color: "crimson" }}>{msg}</small>
    </div></div></>);

  const nav = [["dash", "📊", "Dashboard"], ["contacts", "👥", "Contacts"], ["import", "⬆️", "Import / Export"]] as const;
  return (<><style>{css}</style>
    <div className="app">
      <aside>
        <h3>🪔 Agrahara</h3>
        {nav.map(([k, i, l]) => <button key={k} className={view === k ? "nav on" : "nav"} onClick={() => { setView(k); setMsg(""); }}>{i} <span>{l}</span></button>)}
        <button className="nav out" onClick={() => supabase.auth.signOut()}>🚪 <span>Logout</span></button>
      </aside>
      <main>
        <div className="top"><h2>{nav.find((n) => n[0] === view)![2]}</h2>
          <button className="btn" onClick={() => setForm({ ...empty })}>+ Add Contact</button></div>
        {msg && <p style={{ color: msg.startsWith("✅") ? "green" : "crimson" }}>{msg}</p>}
        {loading && <p className="muted">Loading...</p>}

        {view === "dash" && <>
          <div className="kpis">
            {[["Total Contacts", rows.length, "👥"], ["Cities", s.cities.length, "🏙️"], ["Communities", s.comms.length, "🤝"], ["Consent Given", rows.length ? Math.round((s.consent / rows.length) * 100) + "%" : "0%", "✅"], ["Added This Month", s.thisMonth, "🆕"], ["With Phone", s.withPhone, "📞"]].map(([l, v, i]) => (
              <div className="card kpi" key={l as string}><span>{i}</span><div><small>{l}</small><h2>{v}</h2></div></div>))}
          </div>
          <div className="grid">
            <div className="card wide"><h4>Contacts Growth (last 6 months)</h4>
              <div className="cols">{s.months.map((m) => <div key={m.key}><b>{m.n}</b><div className="col" style={{ height: `${(m.n / mx) * 120 + 4}px` }} /><small>{m.label}</small></div>)}</div></div>
            <div className="card"><h4>Community Split</h4><Donut data={s.comms} /></div>
            <div className="card"><h4>Top Cities</h4><Bars data={s.cities} color="#8a4b0f" /></div>
            <div className="card"><h4>Categories (Tags)</h4><Bars data={s.tags} color="#2d6a4f" /></div>
            <div className="card"><h4>Consent Status</h4><Donut data={[["Consent", s.consent], ["No consent", rows.length - s.consent]].filter((d) => (d[1] as number) > 0) as [string, number][]} /></div>
            <div className="card wide"><h4>Recently Added</h4>
              {rows.slice(0, 6).map((r) => <div key={r.id} className="recent"><b>{r.name}</b><span>{r.city || "-"} · {r.community || "-"}</span><small>{r.created_at ? new Date(r.created_at).toLocaleDateString() : ""}</small></div>)}
              {!rows.length && <p className="muted">Contacts import pannu bro</p>}</div>
          </div></>}

        {view === "contacts" && <div className="card">
          <div className="filters">
            <input placeholder="🔍 Search..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            <select value={fCity} onChange={(e) => { setFCity(e.target.value); setPage(1); }}><option value="">All cities</option>{s.cities.map(([k]) => <option key={k}>{k}</option>)}</select>
            <select value={fComm} onChange={(e) => { setFComm(e.target.value); setPage(1); }}><option value="">All communities</option>{s.comms.map(([k]) => <option key={k}>{k}</option>)}</select>
            <select value={fTag} onChange={(e) => { setFTag(e.target.value); setPage(1); }}><option value="">All tags</option>{s.tags.map(([k]) => <option key={k}>{k}</option>)}</select>
          </div>
          <div style={{ overflowX: "auto" }}><table><thead><tr>{["Name", "Phone", "City", "Community", "Tags", "Consent", "Actions"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{shown.map((r) => <tr key={r.id}><td><b>{r.name}</b><br /><small className="muted">{r.email}</small></td><td>{r.phone}</td><td>{r.city}</td><td>{r.community}</td>
              <td>{tagsOf(r).map((t) => <span key={t} className="chip">{t}</span>)}</td><td>{r.consent ? "✅" : "—"}</td>
              <td className="acts">{r.phone && <a href={`https://wa.me/${r.phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank">💬</a>}
                <button onClick={() => setForm(r)}>✏️</button><button onClick={() => remove(r.id)}>🗑️</button></td></tr>)}</tbody></table></div>
          <div className="pager"><small>{filtered.length} contacts</small><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button> {page}/{pages} <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next ›</button></div></div>
        </div>}

        {view === "import" && <div className="grid">
          <div className="card"><h4>⬆️ Import CSV</h4><p className="muted">Columns: name, phone, email, city, community, tags, notes, consent (yes/no). Ellam dashboard la auto update aagum.</p>
            <label className="btn">Choose CSV file<input type="file" accept=".csv" hidden onChange={(e) => e.target.files && importCsv(e.target.files[0])} /></label>{" "}
            <button className="btn alt" onClick={template}>Download template</button></div>
          <div className="card"><h4>⬇️ Export</h4><p className="muted">Ippo filter pannirukkura contacts ah CSV ah download pannu ({filtered.length}).</p><button className="btn alt" onClick={exportCsv}>Export CSV</button></div>
        </div>}
      </main>
    </div>

    {form && <div className="modal" onClick={() => setForm(null)}><div className="card form" onClick={(e) => e.stopPropagation()}>
      <h3>{form.id ? "Edit Contact" : "Add Contact"}</h3>
      {(["name", "phone", "email", "city", "community", "tags", "notes"] as const).map((k) => (
        <input key={k} placeholder={k === "tags" ? "tags (comma: customer,purohit)" : k} value={(form[k] as string) || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />))}
      <label><input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} /> Message ku consent kuduthaanga</label>
      <div><button className="btn" onClick={save}>Save</button> <button className="btn alt" onClick={() => setForm(null)}>Cancel</button></div>
    </div></div>}
  </>);
}

const css = `
*{box-sizing:border-box}body{margin:0}
.app{display:flex;min-height:100vh;background:#f6f1ea;color:#2b2118}
aside{width:210px;background:#2b1a0b;color:#fff;padding:18px 12px;display:flex;flex-direction:column;gap:6px;position:sticky;top:0;height:100vh}
aside h3{margin:0 0 14px 8px}.nav{background:none;border:0;color:#e8d9c4;text-align:left;padding:10px 12px;border-radius:8px;cursor:pointer;font-size:14px}
.nav.on,.nav:hover{background:#8a4b0f;color:#fff}.out{margin-top:auto}
main{flex:1;padding:22px;min-width:0}.top{display:flex;justify-content:space-between;align-items:center}.top h2{margin:0}
.card{background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 4px #0001}.card h4{margin:0 0 12px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:16px 0}
.kpi{display:flex;gap:12px;align-items:center}.kpi span{font-size:26px}.kpi small{color:#777}.kpi h2{margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:12px}.wide{grid-column:span 2}
.brow{display:grid;grid-template-columns:90px 1fr 30px;gap:8px;align-items:center;margin:8px 0;font-size:13px}
.track{background:#eee;border-radius:6px;height:10px}.track div{height:10px;border-radius:6px}
.cols{display:flex;gap:14px;align-items:flex-end;height:170px;justify-content:space-around;text-align:center}.col{background:#8a4b0f;border-radius:6px 6px 0 0;width:36px;margin:4px auto}
.donutwrap{display:flex;gap:18px;align-items:center}.donut{width:120px;height:120px;border-radius:50%;display:grid;place-items:center;flex:none}
.donut div{width:70px;height:70px;background:#fff;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:18px}
.leg{font-size:13px;margin:4px 0}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
.recent{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #eee;font-size:14px}
.muted{color:#888;font-size:13px}input,select{padding:9px;border:1px solid #ddd;border-radius:8px;font-size:14px;width:100%}
.filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:8px;margin-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;background:#f3eadc;padding:10px}td{padding:10px;border-top:1px solid #eee;vertical-align:top}
.chip{background:#f3eadc;border-radius:10px;padding:2px 8px;margin-right:4px;font-size:12px;display:inline-block}
.acts button,.acts a{background:none;border:0;cursor:pointer;text-decoration:none;font-size:16px}
.pager{display:flex;justify-content:space-between;align-items:center;margin-top:12px}.pager button{padding:6px 10px}
.btn{background:#8a4b0f;color:#fff;border:0;padding:10px 16px;border-radius:8px;cursor:pointer;font-size:14px;display:inline-block}.btn.alt{background:#1d3557}
.login{min-height:100vh;display:grid;place-items:center;background:#f6f1ea}
.modal{position:fixed;inset:0;background:#0006;display:grid;place-items:center;padding:12px;z-index:9}.form{width:380px;max-height:90vh;overflow:auto;display:grid;gap:8px}
@media(max-width:800px){aside{width:56px}aside span,aside h3{display:none}.wide{grid-column:auto}.filters{grid-template-columns:1fr 1fr}}
`;
