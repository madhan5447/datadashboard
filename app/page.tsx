"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase, Contact } from "@/lib/supabase";
import Invoices from "@/components/Invoices";

type C = Contact & { created_at?: string };
const empty: C = { name: "", address: "", gender: "", state: "", city: "", pincode: "", phone: "", source: "", email: "" };
const FIELDS = ["name", "address", "gender", "state", "city", "pincode", "phone", "source", "email"] as const;
const COLORS = ["#9a2a38", "#d9a441", "#2d6a4f", "#1d6fa5", "#b5452f", "#6a4c93", "#3a9d8f", "#8a7a6b"];
const STATES = ["Andhra Pradesh", "Karnataka", "Kerala", "Tamil Nadu", "Telangana", "Maharashtra", "Gujarat", "Delhi", "Uttar Pradesh", "West Bengal", "Rajasthan", "Madhya Pradesh", "Odisha", "Punjab", "Haryana", "Bihar", "Goa", "Puducherry", "Other"];
const SOURCES = ["Instagram", "Facebook", "WhatsApp", "YouTube", "Twitter / X", "LinkedIn", "Referral", "Website", "Walk-in", "Other"];
const PER = 12;
const norm = (s?: string | null) => (s || "").trim().toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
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

function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f8e0a0" /><stop offset="1" stopColor="#c9852a" /></linearGradient>
        <linearGradient id="lb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a02f3d" /><stop offset="1" stopColor="#3f0c15" /></linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#lb)" stroke="url(#lg)" strokeWidth="2.5" />
      <path d="M32 8c3 5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5 5-10z" fill="url(#lg)" />
      <path d="M16 54L32 28l16 26" fill="none" stroke="url(#lg)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 45h16" stroke="url(#lg)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function Mandala({ cls }: { cls: string }) {
  return (
    <svg viewBox="-200 -200 400 400" className={cls}>
      {[0, 1, 2].map((r) => (
        <g key={r} transform={`scale(${1 - r * 0.28}) rotate(${r * 15})`}>
          {Array.from({ length: 12 }).map((_, i) => (
            <ellipse key={i} cx="0" cy="-120" rx="26" ry="70" transform={`rotate(${i * 30})`} fill="#e8b95714" stroke="#e8b957" strokeWidth="1.2" opacity={0.9 - r * 0.2} />
          ))}
        </g>
      ))}
      {[195, 150, 60, 30].map((r) => <circle key={r} r={r} fill="none" stroke="#e8b957" strokeOpacity=".55" strokeDasharray={r % 2 ? "2 6" : undefined} />)}
    </svg>
  );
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
      <div>
        {data.slice(0, 6).map(([k, v], i) => (
          <div key={k} className="leg"><i style={{ background: COLORS[i % 8] }} />{k} <b>{v}</b> <small className="muted">({Math.round((v / total) * 100)}%)</small></div>
        ))}
        {!data.length && <p className="muted">No data available</p>}
      </div>
    </div>
  );
}

function Cols3D({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  if (!data.length) return <p className="muted">No data available</p>;
  return (
    <div className="cols3d">
      {data.slice(0, 6).map(([k, v], i) => (
        <div key={k} className="c3"><b>{v}</b>
          <div className="b3" style={{ height: (v / max) * 140 + 12, background: `linear-gradient(180deg,${COLORS[i % 8]},${COLORS[i % 8]}bb)` }} />
          <small title={k}>{k}</small></div>
      ))}
    </div>
  );
}

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [rows, setRows] = useState<C[]>([]);
  const [view, setView] = useState<"dash" | "contacts" | "invoices" | "import">("dash");
  const [form, setForm] = useState<C | null>(null);
  const [q, setQ] = useState(""); const [fState, setFState] = useState(""); const [fGender, setFGender] = useState(""); const [fSrc, setFSrc] = useState(""); const [range, setRange] = useState("all"); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [theme, setTheme] = useState("light");
  const [fCity, setFCity] = useState(""); const [fPin, setFPin] = useState(""); const [fPhone, setFPhone] = useState(""); const [fMiss, setFMiss] = useState("");
  const [page, setPage] = useState(1); const [msg, setMsg] = useState(""); const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => { try { const t = localStorage.getItem("theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); setTheme(t); } catch {} }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const toggleTheme = () => { const t = theme === "dark" ? "light" : "dark"; setTheme(t); try { localStorage.setItem("theme", t); } catch {} };

  const load = async () => {
    setLoading(true); let all: C[] = [];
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
    if (!form || !form.name.trim()) return setMsg("Name is required");
    if (form.pincode && !/^\d{6}$/.test(form.pincode.trim())) return setMsg("Pincode must be 6 digits");
    const payload: any = Object.fromEntries(FIELDS.map((k) => [k, ((form[k] as string) || "").trim() || null]));
    const { error } = form.id ? await supabase.from("contacts").update(payload).eq("id", form.id) : await supabase.from("contacts").insert(payload);
    if (error) return setMsg(error.message);
    setForm(null); setMsg(""); load();
  };
  const remove = async (id?: string) => { if (id && confirm("Delete this contact?")) { await supabase.from("contacts").delete().eq("id", id); load(); } };

  const importCsv = async (file: File) => {
    const t = parseCsv(await file.text()); const head = t[0].map((h) => h.trim().toLowerCase());
    const data = t.slice(1).map((c) => {
      const o: any = {}; head.forEach((h, i) => (o[h] = c[i]?.trim() || null));
      return { name: o.name, address: o.address, gender: o.gender ? norm(o.gender) : null, state: o.state ? norm(o.state) : null, city: o.city ? norm(o.city) : null, pincode: o.pincode, phone: o.phone, source: o.source ? norm(o.source) : null, email: o.email };
    }).filter((o) => o.name);
    for (let i = 0; i < data.length; i += 500) {
      const { error } = await supabase.from("contacts").insert(data.slice(i, i + 500));
      if (error) return setMsg("Error: " + error.message);
    }
    setMsg(`✅ ${data.length} contacts imported`); load();
  };
  const download = (name: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); };
  const template = () => download("contacts-template.csv", `${FIELDS.join(",")}\nRamesh Iyer,"12 Gandhi St, RS Puram",Male,Tamil Nadu,Coimbatore,641002,9876543210,Instagram,ramesh@mail.com\n`);
  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    download("contacts.csv", [FIELDS.join(","), ...filtered.map((r: any) => FIELDS.map((k) => esc(r[k])).join(","))].join("\n"));
  };

  const [rf, rt] = useMemo<[Date | null, Date | null]>(() => {
    const now = new Date(), day = 86400000, t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === "today") return [t0, null];
    if (range === "7") return [new Date(+t0 - 6 * day), null];
    if (range === "30") return [new Date(+t0 - 29 * day), null];
    if (range === "month") return [new Date(now.getFullYear(), now.getMonth(), 1), null];
    if (range === "last") return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)];
    if (range === "custom") return [from ? new Date(from + "T00:00") : null, to ? new Date(+new Date(to + "T00:00") + day) : null];
    return [null, null];
  }, [range, from, to]);
  const scoped = useMemo(() => rows.filter((r) => { if (!rf && !rt) return true; const d = new Date(r.created_at || 0); return (!rf || d >= rf) && (!rt || d < rt); }), [rows, rf, rt]);
  const rangeLabel = ({ all: "All time", today: "Today", "7": "Last 7 days", "30": "Last 30 days", month: "This month", last: "Last month" } as Record<string, string>)[range] || `${from || "…"} to ${to || "…"}`;

  const s = useMemo(() => ({
    genders: count(scoped.map((r) => norm(r.gender))), states: count(scoped.map((r) => norm(r.state))),
    cities: count(scoped.map((r) => norm(r.city))), pins: count(scoped.map((r) => (r.pincode || "").trim())), sources: count(scoped.map((r) => norm(r.source))),
  }), [scoped]);

  const m = (val: string | null | undefined, f: string) => !f || (f === "__blank" ? !(val || "").trim() : norm(val) === f);
  const bc = (k: string) => scoped.filter((r) => !(((r as any)[k] as string) || "").trim()).length;
  const filtered = scoped.filter((r) => {
    const txt = FIELDS.map((k) => (r as any)[k]).join(" ").toLowerCase();
    return txt.includes(q.toLowerCase()) && m(r.state, fState) && m(r.gender, fGender) && m(r.source, fSrc) && m(r.city, fCity) && (!fMiss || !(((r as any)[fMiss] as string) || "").trim()) && (!fPin || (r.pincode || "").trim().startsWith(fPin.trim())) && (!fPhone || (r.phone || "").replace(/\D/g, "").includes(fPhone));
  });
  const cityOpts = count(rows.filter((r) => m(r.state, fState)).map((r) => norm(r.city))).map((x) => x[0]);
  const clearAll = () => { setQ(""); setFState(""); setFGender(""); setFSrc(""); setFCity(""); setFPin(""); setFPhone(""); setFMiss(""); setPage(1); };
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const shown = filtered.slice((page - 1) * PER, page * PER);
  const pinMax = Math.max(1, ...s.pins.map((p) => p[1]));

  if (!session) return (<><style>{css}</style>
    <div className="login" onMouseMove={(e) => setTilt({ x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 })}>
      <div className="glow" /><Mandala cls="floor" /><Mandala cls="floor2" />
      <div className="om">ॐ</div>
      {Array.from({ length: 26 }).map((_, i) => <i key={i} className="sp" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.9) % 9}s`, animationDuration: `${7 + (i % 5) * 2}s` }} />)}
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className="diya" style={{ left: `${8 + i * 21}%`, animationDelay: `${i * 0.5}s` }}>🪔</div>)}
      <div className="card lcard" style={{ transform: `perspective(900px) rotateY(${tilt.x * 14}deg) rotateX(${-tilt.y * 14}deg)` }}>
        <div style={{ display: "grid", placeItems: "center" }}><Logo size={76} /></div>
        <h2>Agrahara CRM</h2><p>॥ Community • Culture • Connection ॥</p>
        <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()} />
        <button className="btn" onClick={login}>🪔 Login</button><small style={{ color: "#ffb4b4" }}>{msg}</small>
      </div>
    </div></>);

  const nav = [["dash", "📊", "Dashboard"], ["contacts", "👥", "Contacts"], ["invoices", "🧾", "Invoices"], ["import", "⬆️", "Import / Export"]] as const;
  const kpis = [["Total Contacts", scoped.length, "👥"], ["States", s.states.length, "🗺️"], ["Cities", s.cities.length, "🏙️"], ["Pincodes", s.pins.length, "📮"], ["Platforms", s.sources.length, "📱"]];
  const sel = (v: string, set: (x: string) => void, label: string, opts: string[], blank = 0) => (
    <select value={v} onChange={(e) => { set(e.target.value); setPage(1); }}><option value="">{label}</option>{blank > 0 && <option value="__blank">(Blank) · {blank}</option>}{opts.map((o) => <option key={o}>{o}</option>)}</select>);

  return (<><style>{css}</style>
    <div className="app">
      <aside>
        <div className="brand"><Logo size={42} /><div><h3>Agrahara</h3><small>CRM</small></div></div>
        {nav.map(([k, i, l]) => <button key={k} className={view === k ? "nav on" : "nav"} onClick={() => { setView(k); setMsg(""); }}>{i} <span>{l}</span></button>)}
        <div className="me">{session.user?.email}</div>
        <button className="nav" onClick={() => supabase.auth.signOut()}>🚪 <span>Logout</span></button>
      </aside>
      <main>
        <div className="printHead"><Logo size={48} /><div><h2 style={{ margin: 0 }}>Agrahara CRM – Summary Report</h2><p style={{ margin: 0, fontSize: 13 }}>Period: {rangeLabel} · Total: {scoped.length} contacts · Generated: {new Date().toLocaleString()}</p></div></div>
        <div className="top"><div><h2>{nav.find((n) => n[0] === view)![2]}</h2>
          <p className="muted" style={{ margin: 0 }}>{view === "dash" ? "Community overview" : view === "contacts" ? `${filtered.length} contacts` : view === "invoices" ? "Customer purchase history" : "Data upload & download"}</p></div>
          <div className="topbtns noprint">
            <button className="btn ghost" onClick={toggleTheme}>{theme === "dark" ? "☀️ Light" : "🌙 Dark"}</button>
            {view === "dash" && <button className="btn ghost" onClick={() => window.print()}>🖨️ Report (PDF)</button>}
            {view !== "invoices" && <button className="btn" onClick={() => setForm({ ...empty })}>+ Add Contact</button>}</div></div>
        {msg && <p style={{ color: msg.startsWith("✅") ? "green" : "crimson" }}>{msg}</p>}
        {loading && <p className="muted">Loading...</p>}
        {(view === "dash" || view === "contacts") && <div className="rangebar noprint">📅
          {[["all", "All time"], ["today", "Today"], ["7", "7 days"], ["30", "30 days"], ["month", "This month"], ["last", "Last month"], ["custom", "Custom"]].map(([k, l]) => (
            <button key={k} className={range === k ? "pill on" : "pill"} onClick={() => { setRange(k); setPage(1); }}>{l}</button>))}
          {range === "custom" && <><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="muted">to</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></>}
        </div>}

        {view === "dash" && <>
          <div className="kpis">{kpis.map(([l, v, i], n) => (
            <div className={"kpi3d k" + n} key={l as string}><span className="kico">{i}</span><small>{l}</small><h2>{v}</h2></div>))}</div>
          <div className="grid">
            <div className="card"><h4>👤 Gender Split</h4><Pie3D data={s.genders} /></div>
            <div className="card"><h4>📱 Contact Source Platform</h4><Pie3D data={s.sources} /></div>
            <div className="card wide"><h4>🗺️ Contacts by State</h4><Cols3D data={s.states} /></div>
            <div className="card wide"><h4>🏙️ Top Cities</h4><Cols3D data={s.cities} /></div>
            <div className="card"><h4>📮 Top Pincodes</h4>
              {s.pins.slice(0, 7).map(([k, v]) => <div key={k} className="brow"><span>{k}</span><div className="track"><div style={{ width: `${(v / pinMax) * 100}%` }} /></div><b>{v}</b></div>)}
              {!s.pins.length && <p className="muted">No data available</p>}</div>
            <div className="card"><h4>🆕 Recently Added</h4>
              {scoped.slice(0, 6).map((r) => <div key={r.id} className="recent"><b>{r.name}</b><span className="muted">{[r.city, r.state].filter(Boolean).join(", ") || "-"}</span></div>)}
              {!scoped.length && <p className="muted">No contacts in this period</p>}</div>
          </div></>}

        {view === "contacts" && <div className="card">
          <div className="filters">
            <input placeholder="🔍 Search..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            {sel(fState, (v) => { setFState(v); setFCity(""); }, "All states", s.states.map((x) => x[0]), bc("state"))}
            {sel(fGender, setFGender, "All genders", s.genders.map((x) => x[0]), bc("gender"))}
            {sel(fCity, setFCity, "All cities", cityOpts, scoped.filter((r) => m(r.state, fState) && !(r.city || "").trim()).length)}
            <input placeholder="📮 Pincode" maxLength={6} value={fPin} onChange={(e) => { setFPin(e.target.value.replace(/\D/g, "")); setPage(1); }} />
            <input placeholder="📞 Phone number" value={fPhone} onChange={(e) => { setFPhone(e.target.value.replace(/\D/g, "")); setPage(1); }} />
            {sel(fSrc, setFSrc, "All sources", s.sources.map((x) => x[0]), bc("source"))}
            <select value={fMiss} onChange={(e) => { setFMiss(e.target.value); setPage(1); }}><option value="">Missing info: any</option>
              {[["phone", "No phone"], ["email", "No email"], ["pincode", "No pincode"], ["address", "No address"]].map(([k, l]) => <option key={k} value={k}>{l} · {bc(k)}</option>)}</select>
            <button className="btn alt" onClick={clearAll}>✖ Clear</button>
          </div>
          <div style={{ overflowX: "auto" }}><table><thead><tr>{["Name", "Phone", "Email", "Gender", "City", "State", "Pincode", "Source", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{shown.map((r) => <tr key={r.id}>
              <td><div className="who"><i className="av">{r.name.trim().charAt(0).toUpperCase()}</i><div><b>{r.name}</b><br /><small className="muted">{r.address}</small></div></div></td>
              <td>{r.phone}</td><td>{r.email}</td><td>{r.gender}</td><td>{r.city}</td><td>{r.state}</td><td>{r.pincode}</td>
              <td>{r.source && <span className="chip">{r.source}</span>}</td>
              <td className="acts">{r.phone && <a href={`https://wa.me/${r.phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank">💬</a>}
                <button onClick={() => setForm(r)}>✏️</button><button onClick={() => remove(r.id)}>🗑️</button></td></tr>)}</tbody></table></div>
          <div className="pager"><small>{filtered.length} contacts</small><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button> {page}/{pages} <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next ›</button></div></div>
        </div>}

        {view === "import" && <div className="grid">
          <div className="card"><h4>⬆️ Import CSV</h4><p className="muted">Columns: {FIELDS.join(", ")}. The dashboard updates automatically after upload.</p>
            <label className="btn">Choose CSV file<input type="file" accept=".csv" hidden onChange={(e) => e.target.files && importCsv(e.target.files[0])} /></label>{" "}
            <button className="btn alt" onClick={template}>Download template</button></div>
          <div className="card"><h4>⬇️ Export</h4><p className="muted">Download the currently filtered contacts ({filtered.length}).</p><button className="btn alt" onClick={exportCsv}>Export CSV</button></div>
        </div>}
        {view === "invoices" && <Invoices />}
      </main>
    </div>

    {form && <div className="modal" onClick={() => setForm(null)}><div className="card form" onClick={(e) => e.stopPropagation()}>
      <h3>{form.id ? "Edit Contact" : "Add Contact"}</h3>
      <div className="two">
        <input placeholder="Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <select value={form.gender || ""} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option value="">Gender</option><option>Male</option><option>Female</option><option>Other</option></select>
        <input placeholder="Phone" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <input placeholder="Email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input list="states" placeholder="State" value={form.state || ""} onChange={(e) => setForm({ ...form, state: e.target.value })} />
        <input placeholder="City" value={form.city || ""} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        <input placeholder="Pincode" maxLength={6} value={form.pincode || ""} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
        <select value={form.source || ""} onChange={(e) => setForm({ ...form, source: e.target.value })}><option value="">Source platform</option>{SOURCES.map((o) => <option key={o}>{o}</option>)}</select>
      </div>
      <input placeholder="Address" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <datalist id="states">{STATES.map((o) => <option key={o} value={o} />)}</datalist>
      {msg && <small style={{ color: "crimson" }}>{msg}</small>}
      <div><button className="btn" onClick={save}>Save</button> <button className="btn alt" onClick={() => setForm(null)}>Cancel</button></div>
    </div></div>}
  </>);
}

const css = `
:root{--bg:#faf5ec;--card:#fff;--ink:#2a1a12;--mut:#8a7a6b;--line:#eee3d3;--pri:#7a1f2b;--gold:#d9a441;--soft:#f6ecdc;--side:#2a0f14}
:root[data-theme=dark]{--bg:#140c0a;--card:#211512;--ink:#f3e8da;--mut:#a89888;--line:#3a2a24;--soft:#2e1f1a;--pri:#c0475a}
*{box-sizing:border-box}body{margin:0;font-family:var(--f-body),system-ui,sans-serif;background:var(--bg);color:var(--ink)}
h2,h3{font-family:var(--f-head),Georgia,serif}
.app{display:flex;min-height:100vh}
aside{width:232px;background:linear-gradient(180deg,#3b141b,var(--side));color:#fff;padding:20px 14px;display:flex;flex-direction:column;gap:6px;position:sticky;top:0;height:100vh}
.brand{display:flex;gap:10px;align-items:center;padding:4px 8px 20px;border-bottom:1px solid #ffffff1f;margin-bottom:12px}
.brand h3{margin:0;font-size:20px;color:var(--gold);line-height:1}.brand small{color:#e8d9c4aa;font-size:12px;letter-spacing:.3em}
.nav{background:none;border:0;color:#e8d9c4;text-align:left;padding:11px 14px;border-radius:10px;cursor:pointer;font-size:14px;font-family:inherit;transition:.15s}
.nav:hover{background:#ffffff14}.nav.on{background:linear-gradient(90deg,var(--gold),#e8b957);color:#2a0f14;font-weight:600}
.me{margin-top:auto;font-size:11px;color:#e8d9c4aa;padding:10px 8px;border-top:1px solid #ffffff1f;overflow:hidden;text-overflow:ellipsis}
main{flex:1;padding:28px 30px;min-width:0;max-width:1300px}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;gap:10px}.top h2{margin:0;font-size:28px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:0 2px 12px #5a2a1010}
.card h4{margin:0 0 14px;font-size:15px;font-weight:600}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px;margin-bottom:18px;perspective:900px}
.kpi3d{position:relative;border-radius:18px;padding:18px;color:#fff;transition:.3s;box-shadow:0 8px 0 -1px #0003,0 18px 28px #0004;transform-style:preserve-3d}
.kpi3d:hover{transform:rotateX(10deg) rotateY(-10deg) translateY(-6px)}
.kpi3d small{opacity:.85;font-size:12px}.kpi3d h2{margin:4px 0 0;font-size:36px}
.kico{position:absolute;right:14px;top:10px;font-size:36px;transform:translateZ(40px);filter:drop-shadow(0 8px 6px #0006)}
.k0{background:linear-gradient(135deg,#b13446,#4a0f18)}.k1{background:linear-gradient(135deg,#e5b552,#a8731a)}.k2{background:linear-gradient(135deg,#3f8f6b,#1b4332)}.k3{background:linear-gradient(135deg,#3a8fc7,#14476b)}.k4{background:linear-gradient(135deg,#8a67b5,#3d2a63)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}.wide{grid-column:span 2}
.pieRow{display:flex;gap:26px;align-items:center;flex-wrap:wrap}
.pieStage{width:190px;height:190px;perspective:700px;display:grid;place-items:center;flex:none}
.pie3d{position:relative;width:150px;height:150px;transform-style:preserve-3d;transform:rotateX(58deg) rotateZ(-20deg);animation:spinz 22s linear infinite}
.layer{position:absolute;inset:0;border-radius:50%}
@keyframes spinz{to{transform:rotateX(58deg) rotateZ(340deg)}}
.leg{font-size:13px;margin:7px 0}.leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:8px}
.cols3d{display:flex;align-items:flex-end;justify-content:space-around;gap:10px;height:225px;padding:0 10px}
.c3{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;font-size:12px;width:64px}
.c3 small{max-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mut)}
.b3{position:relative;width:34px;margin-right:10px;transform-origin:bottom;animation:grow .9s ease-out;transition:.2s}
.c3:hover .b3{transform:translateY(-5px)}
.b3::before{content:"";position:absolute;bottom:100%;left:0;width:100%;height:10px;background:inherit;filter:brightness(1.35);transform-origin:bottom left;transform:skewX(-45deg)}
.b3::after{content:"";position:absolute;left:100%;top:0;width:10px;height:100%;background:inherit;filter:brightness(.6);transform-origin:top left;transform:skewY(-45deg)}
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.brow{display:grid;grid-template-columns:80px 1fr 30px;gap:10px;align-items:center;margin:10px 0;font-size:13px}.brow b{text-align:right}
.track{background:var(--soft);border-radius:8px;height:10px}.track div{height:10px;border-radius:8px;background:linear-gradient(90deg,#9a2a38,#d9a441);box-shadow:0 3px 0 #0002}
.recent{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-top:1px solid var(--line);font-size:14px}
.muted{color:var(--mut);font-size:13px}
input,select{padding:11px 12px;border:1px solid var(--line);border-radius:10px;font-size:14px;width:100%;background:var(--card);color:var(--ink);font-family:inherit}
input:focus,select:focus{outline:2px solid var(--gold);border-color:transparent}
.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}.filters input:first-child{grid-column:span 2}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.07em;padding:10px;background:var(--soft)}
td{padding:12px 10px;border-bottom:1px solid var(--line);vertical-align:middle}tr:hover td{background:var(--soft)}
.who{display:flex;gap:10px;align-items:center;min-width:200px}.av{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--pri),#b5452f);color:#fff;display:grid;place-items:center;font-style:normal;font-weight:600;flex:none}
.chip{background:var(--soft);color:var(--pri);border-radius:20px;padding:3px 10px;font-size:12px;font-weight:500;white-space:nowrap}
.acts{white-space:nowrap}.acts button,.acts a{background:var(--soft);border:0;cursor:pointer;text-decoration:none;font-size:14px;border-radius:8px;padding:6px 8px;margin-right:4px}
.pager{display:flex;justify-content:space-between;align-items:center;margin-top:14px}.pager button{padding:7px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.btn{background:linear-gradient(135deg,var(--pri),#a02f3d);color:#fff;border:0;padding:11px 18px;border-radius:10px;cursor:pointer;font-size:14px;font-weight:500;font-family:inherit;display:inline-block;box-shadow:0 3px 10px #7a1f2b40}
.btn:hover{filter:brightness(1.1)}.btn.alt{background:linear-gradient(135deg,#1d3557,#2a4a7a)}
.modal{position:fixed;inset:0;background:#0008;backdrop-filter:blur(4px);display:grid;place-items:center;padding:12px;z-index:9}
.form{width:480px;max-height:92vh;overflow:auto;display:grid;gap:10px}.form h3{margin:0 0 4px}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pill{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:6px 13px;border-radius:20px;cursor:pointer;font-size:13px;font-family:inherit}
.pill.on{background:var(--pri);color:#fff;border-color:var(--pri)}
.rangebar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:18px}.rangebar input{width:auto}
.topbtns{display:flex;gap:8px;flex-wrap:wrap}.btn.ghost{background:var(--card);color:var(--ink);border:1px solid var(--line);box-shadow:none}
.printHead{display:none;align-items:center;gap:14px;margin-bottom:16px;border-bottom:2px solid #d9a441;padding-bottom:10px}
@media print{
 *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 aside,.noprint,.modal{display:none!important}.printHead{display:flex}
 .app{display:block}main{padding:0;max-width:none}
 :root,:root[data-theme=dark]{--bg:#fff;--card:#fff;--ink:#222;--mut:#666;--line:#ddd;--soft:#f6ecdc;--pri:#7a1f2b}
 .card,.kpi3d{break-inside:avoid}.grid{grid-template-columns:1fr 1fr}.wide{grid-column:span 2}.kpi3d:hover{transform:none}
 @page{margin:12mm}
}
/* login */
.login{position:relative;overflow:hidden;min-height:100vh;display:grid;place-items:center;perspective:1200px;background:radial-gradient(ellipse at 50% 30%,#6b1a26 0%,#2a0a10 55%,#0f0306 100%)}
.glow{position:absolute;width:700px;height:700px;border-radius:50%;background:radial-gradient(circle,#f6b73c55,transparent 65%);top:50%;left:50%;margin:-350px;animation:pulse 5s ease-in-out infinite}
.floor{position:absolute;left:50%;top:62%;width:1100px;height:1100px;margin:-550px 0 0 -550px;opacity:.6;animation:floor 70s linear infinite}
@keyframes floor{from{transform:rotateX(68deg) rotateZ(0)}to{transform:rotateX(68deg) rotateZ(360deg)}}
.floor2{position:absolute;left:50%;top:44%;width:560px;height:560px;margin:-280px 0 0 -280px;opacity:.22;animation:flat 50s linear infinite reverse}
@keyframes flat{to{transform:rotate(360deg)}}
.om{position:absolute;top:5%;font-size:96px;color:#f8e0a0;text-shadow:0 0 30px #f6b73c,0 0 90px #e8892b;animation:pulse 4s ease-in-out infinite}
@keyframes pulse{50%{opacity:.65;transform:scale(1.06)}}
.sp{position:absolute;bottom:-10px;width:4px;height:4px;border-radius:50%;background:#ffd36b;box-shadow:0 0 8px #ffb52e;animation:rise linear infinite}
@keyframes rise{from{transform:translateY(0);opacity:0}10%{opacity:1}to{transform:translateY(-105vh);opacity:0}}
.diya{position:absolute;bottom:3%;font-size:36px;filter:drop-shadow(0 0 16px #ffa726);animation:flick 2.2s ease-in-out infinite}
@keyframes flick{50%{filter:drop-shadow(0 0 28px #ffcc4d) brightness(1.25);transform:translateY(-6px)}}
.card.lcard{position:relative;z-index:2;width:350px;display:grid;gap:12px;padding:28px;background:#2a0a1066;backdrop-filter:blur(14px);border:1px solid #f6d98a66;color:#fff;box-shadow:0 30px 80px #000a,0 0 70px #e8a43840;transition:transform .1s}
.lcard h2{margin:0;text-align:center;color:#f8e0a0;font-size:32px}.lcard p{text-align:center;margin:0;font-size:12px;color:#f8e0a0cc;letter-spacing:.05em}
.lcard input{background:#ffffff1c;border-color:#f6d98a44;color:#fff}.lcard input::placeholder{color:#ffffff99}
@media(max-width:800px){
 .app{flex-direction:column-reverse}
 aside{width:100%;height:auto;position:fixed;bottom:0;left:0;flex-direction:row;justify-content:space-around;padding:6px;z-index:5}
 .brand,.me{display:none}.nav{padding:8px 10px;font-size:20px}.nav span{display:none}
 main{padding:18px 14px 90px}.wide{grid-column:auto}.filters{grid-template-columns:1fr 1fr}.filters input:first-child{grid-column:span 2}.top h2{font-size:22px}.om{font-size:60px}
}
`;
