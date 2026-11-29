"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase, Contact } from "@/lib/supabase";

type C = Contact & { created_at?: string };
const empty: C = { name: "", phone: "", email: "", city: "", community: "", tags: "", notes: "", consent: false };
const COLORS = ["#7a1f2b", "#d9a441", "#2d6a4f", "#1d6fa5", "#b5452f", "#6a4c93", "#3a9d8f", "#8a7a6b"];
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
    <div key={k} className="brow"><span>{k}</span><div className="track"><div style={{ width: `${(v / max) * 100}%`, background: `linear-gradient(90deg,${color},${color}aa)` }} /></div><b>{v}</b></div>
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
  const pts = s.months.map((m, i) => [20 + i * 52, 110 - (m.n / mx) * 85] as const);
  const line = pts.map((p) => p.join(",")).join(" ");

  if (!session) return (<><style>{css}</style>
    <div className="login"><div className="card lcard">
      <h2 style={{ margin: 0 }}>🪔 Agrahara</h2><p className="muted" style={{ margin: 0 }}>Admin Login</p>
      <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()} />
      <button className="btn" onClick={login}>Login</button><small style={{ color: "crimson" }}>{msg}</small>
    </div></div></>);

  const nav = [["dash", "📊", "Dashboard"], ["contacts", "👥", "Contacts"], ["import", "⬆️", "Import / Export"]] as const;
  return (<><style>{css}</style>
    <div className="app">
      <aside>
        <div className="brand"><span>🪔</span><div><h3>Agrahara</h3><small>Community CRM</small></div></div>
        {nav.map(([k, i, l]) => <button key={k} className={view === k ? "nav on" : "nav"} onClick={() => { setView(k); setMsg(""); }}>{i} <span>{l}</span></button>)}
        <div className="me">{session.user?.email}</div><button className="nav" onClick={() => supabase.auth.signOut()}>🚪 <span>Logout</span></button>
      </aside>
      <main>
        <div className="top"><div><h2>{nav.find((n) => n[0] === view)![2]}</h2><p className="muted" style={{ margin: 0 }}>{view === "dash" ? "Un community oru paarvai la" : view === "contacts" ? `${filtered.length} contacts` : "Data upload & download"}</p></div>
          <button className="btn" onClick={() => setForm({ ...empty })}>+ Add Contact</button></div>
        {msg && <p style={{ color: msg.startsWith("✅") ? "green" : "crimson" }}>{msg}</p>}
        {loading && <p className="muted">Loading...</p>}

        {view === "dash" && <>
          <div className="kpis">
            {[["Total Contacts", rows.length, "👥"], ["Cities", s.cities.length, "🏙️"], ["Communities", s.comms.length, "🤝"], ["Consent Given", rows.length ? Math.round((s.consent / rows.length) * 100) + "%" : "0%", "✅"], ["Added This Month", s.thisMonth, "🆕"], ["With Phone", s.withPhone, "📞"]].map(([l, v, i], n) => (
              <div className="card kpi" key={l as string}><span className={"ico c" + (n % 6)}>{i}</span><div><small>{l}</small><h2>{v}</h2></div></div>))}
          </div>
          <div className="grid">
            <div className="card wide"><h4>Contacts Growth (last 6 months)</h4>
              <svg viewBox="0 0 300 140" className="svg"><defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7a1f2b" stopOpacity=".35" /><stop offset="1" stopColor="#7a1f2b" stopOpacity="0" /></linearGradient></defs>
                <polygon points={`20,120 ${line} 280,120`} fill="url(#g)" /><polyline points={line} fill="none" stroke="#7a1f2b" strokeWidth="2.5" />
                {pts.map((p, i) => <g key={i}><circle cx={p[0]} cy={p[1]} r="4.5" fill="#d9a441" stroke="#7a1f2b" strokeWidth="2" /><text x={p[0]} y={p[1] - 10} textAnchor="middle" fontSize="10" fill="currentColor">{s.months[i].n}</text><text x={p[0]} y="136" textAnchor="middle" fontSize="10" fill="#8a7a6b">{s.months[i].label}</text></g>)}</svg></div>
            <div className="card"><h4>Community Split</h4><Donut data={s.comms} /></div>
            <div className="card"><h4>Top Cities</h4><Bars data={s.cities} color="#7a1f2b" /></div>
            <div className="card"><h4>Categories (Tags)</h4><Bars data={s.tags} color="#d9a441" /></div>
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
            <tbody>{shown.map((r) => <tr key={r.id}><td><div className="who"><i className="av">{r.name.trim().charAt(0).toUpperCase()}</i><div><b>{r.name}</b><br /><small className="muted">{r.email}</small></div></div></td><td>{r.phone}</td><td>{r.city}</td><td>{r.community}</td>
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
:root{--bg:#faf5ec;--card:#fff;--ink:#2a1a12;--mut:#8a7a6b;--line:#eee3d3;--pri:#7a1f2b;--gold:#d9a441;--soft:#f6ecdc;--side:#2a0f14}
@media(prefers-color-scheme:dark){:root{--bg:#140c0a;--card:#211512;--ink:#f3e8da;--mut:#a89888;--line:#3a2a24;--soft:#2e1f1a;--pri:#c0475a}}
*{box-sizing:border-box}body{margin:0;font-family:var(--f-body),system-ui,sans-serif;background:var(--bg);color:var(--ink)}
h2,h3{font-family:var(--f-head),Georgia,serif}
.app{display:flex;min-height:100vh}
aside{width:232px;background:linear-gradient(180deg,#3b141b,var(--side));color:#fff;padding:20px 14px;display:flex;flex-direction:column;gap:6px;position:sticky;top:0;height:100vh}
.brand{display:flex;gap:10px;align-items:center;padding:4px 8px 20px;border-bottom:1px solid #ffffff1f;margin-bottom:12px}
.brand span{font-size:28px}.brand h3{margin:0;font-size:20px;color:var(--gold)}.brand small{color:#e8d9c4aa;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.nav{background:none;border:0;color:#e8d9c4;text-align:left;padding:11px 14px;border-radius:10px;cursor:pointer;font-size:14px;font-family:inherit;transition:.15s}
.nav:hover{background:#ffffff14}.nav.on{background:linear-gradient(90deg,var(--gold),#e8b957);color:#2a0f14;font-weight:600}
.me{margin-top:auto;font-size:11px;color:#e8d9c4aa;padding:10px 8px;border-top:1px solid #ffffff1f;overflow:hidden;text-overflow:ellipsis}
main{flex:1;padding:28px 30px;min-width:0;max-width:1300px}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;gap:10px}.top h2{margin:0;font-size:28px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:0 2px 12px #5a2a1010}
.card h4{margin:0 0 14px;font-size:15px;font-weight:600}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-bottom:14px}
.kpi{display:flex;gap:14px;align-items:center;transition:.2s}.kpi:hover{transform:translateY(-3px);box-shadow:0 8px 20px #5a2a1020}
.ico{width:46px;height:46px;border-radius:13px;display:grid;place-items:center;font-size:21px;flex:none}
.c0{background:#7a1f2b22}.c1{background:#d9a44133}.c2{background:#2d6a4f26}.c3{background:#1d6fa526}.c4{background:#6a4c9326}.c5{background:#b5452f26}
.kpi small{color:var(--mut);font-size:12px}.kpi h2{margin:2px 0 0;font-size:26px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.wide{grid-column:span 2}
.brow{display:grid;grid-template-columns:90px 1fr 30px;gap:10px;align-items:center;margin:10px 0;font-size:13px}.brow b{text-align:right}
.track{background:var(--soft);border-radius:8px;height:10px}.track div{height:10px;border-radius:8px}
.svg{width:100%;height:auto;color:var(--ink)}
.donutwrap{display:flex;gap:20px;align-items:center}.donut{width:124px;height:124px;border-radius:50%;display:grid;place-items:center;flex:none}
.donut div{width:78px;height:78px;background:var(--card);border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:20px;font-family:var(--f-head),serif}
.leg{font-size:13px;margin:6px 0}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
.recent{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-top:1px solid var(--line);font-size:14px}
.muted{color:var(--mut);font-size:13px}
input,select{padding:11px 12px;border:1px solid var(--line);border-radius:10px;font-size:14px;width:100%;background:var(--card);color:var(--ink);font-family:inherit}
input:focus,select:focus{outline:2px solid var(--gold);border-color:transparent}
.filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:10px;margin-bottom:14px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.07em;padding:10px;background:var(--soft)}
th:first-child{border-radius:10px 0 0 10px}th:last-child{border-radius:0 10px 10px 0}
td{padding:12px 10px;border-bottom:1px solid var(--line);vertical-align:middle}tr:hover td{background:var(--soft)}
.who{display:flex;gap:10px;align-items:center}.av{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--pri),#b5452f);color:#fff;display:grid;place-items:center;font-style:normal;font-weight:600;flex:none}
.chip{background:var(--soft);color:var(--pri);border-radius:20px;padding:3px 10px;margin:0 4px 4px 0;font-size:12px;display:inline-block;font-weight:500}
.acts{white-space:nowrap}.acts button,.acts a{background:var(--soft);border:0;cursor:pointer;text-decoration:none;font-size:14px;border-radius:8px;padding:6px 8px;margin-right:4px}
.pager{display:flex;justify-content:space-between;align-items:center;margin-top:14px}.pager button{padding:7px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.btn{background:linear-gradient(135deg,var(--pri),#a02f3d);color:#fff;border:0;padding:11px 18px;border-radius:10px;cursor:pointer;font-size:14px;font-weight:500;font-family:inherit;display:inline-block;box-shadow:0 3px 10px #7a1f2b40}
.btn:hover{filter:brightness(1.1)}.btn.alt{background:linear-gradient(135deg,#1d3557,#2a4a7a);box-shadow:0 3px 10px #1d355740}
.login{min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at top,#5a1c26,#2a0f14)}
.lcard{width:340px;display:grid;gap:12px;padding:28px}.lcard h2{margin:0;text-align:center;color:var(--pri);font-size:30px}.lcard p{text-align:center;margin:0}
.modal{position:fixed;inset:0;background:#0008;backdrop-filter:blur(4px);display:grid;place-items:center;padding:12px;z-index:9}
.form{width:400px;max-height:92vh;overflow:auto;display:grid;gap:10px}.form h3{margin:0 0 4px}
@media(max-width:800px){
 .app{flex-direction:column-reverse}
 aside{width:100%;height:auto;position:fixed;bottom:0;left:0;flex-direction:row;justify-content:space-around;padding:6px;z-index:5;border-top:1px solid #ffffff22}
 .brand,.me{display:none}.nav{padding:8px 10px;font-size:20px}.nav span{display:none}
 main{padding:18px 14px 90px}.wide{grid-column:auto}.filters{grid-template-columns:1fr 1fr}.top h2{font-size:22px}
}
`;
