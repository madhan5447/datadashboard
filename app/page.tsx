"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase, Contact } from "@/lib/supabase";

const empty: Contact = { name: "", phone: "", email: "", city: "", community: "", tags: "", notes: "", consent: false };
const box = { padding: 8, border: "1px solid #ccc", borderRadius: 6, fontSize: 14 } as const;
const btn = { padding: "8px 14px", border: 0, borderRadius: 6, background: "#8a4b0f", color: "#fff", cursor: "pointer" } as const;

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rows, setRows] = useState<Contact[]>([]);
  const [form, setForm] = useState<Contact>(empty);
  const [q, setQ] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = async () => {
    const { data, error } = await supabase.from("contacts").select("*").order("created_at", { ascending: false });
    if (error) setMsg(error.message); else setRows(data as Contact[]);
  };
  useEffect(() => { if (session) load(); }, [session]);

  const login = async () => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setMsg(error.message);
  };

  const save = async () => {
    if (!form.name.trim()) return setMsg("Name venum");
    const { id, ...rest } = form;
    const { error } = id
      ? await supabase.from("contacts").update(rest).eq("id", id)
      : await supabase.from("contacts").insert(rest);
    if (error) return setMsg(error.message);
    setForm(empty); setMsg(""); load();
  };

  const remove = async (id?: string) => {
    if (!id || !confirm("Delete pannanuma?")) return;
    await supabase.from("contacts").delete().eq("id", id);
    load();
  };

  // CSV columns: name,phone,email,city,community,tags,notes (header row irukkanum, commas illama)
  const importCsv = async (file: File) => {
    const lines = (await file.text()).split(/\r?\n/).filter(Boolean);
    const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const data = lines.slice(1).map((l) => {
      const c = l.split(",");
      const o: any = { consent: false };
      head.forEach((h, i) => (o[h] = c[i]?.trim() || null));
      return o;
    }).filter((o) => o.name);
    const { error } = await supabase.from("contacts").insert(data);
    setMsg(error ? error.message : `${data.length} contacts import aachu`);
    load();
  };

  const exportCsv = () => {
    const head = ["name", "phone", "email", "city", "community", "tags", "notes", "consent"];
    const csv = [head.join(","), ...filtered.map((r: any) => head.map((h) => String(r[h] ?? "").replace(/,/g, " ")).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "contacts.csv"; a.click();
  };

  const allTags = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => (r.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))),
    [rows]
  );
  const filtered = rows.filter((r) => {
    const text = [r.name, r.phone, r.email, r.city, r.community, r.tags, r.notes].join(" ").toLowerCase();
    return text.includes(q.toLowerCase()) && (!tagFilter || (r.tags || "").includes(tagFilter));
  });

  if (!session)
    return (
      <div style={{ maxWidth: 320, margin: "100px auto", display: "grid", gap: 10 }}>
        <h2>Agrahara Dashboard</h2>
        <input style={box} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input style={box} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button style={btn} onClick={login}>Login</button>
        <small style={{ color: "crimson" }}>{msg}</small>
      </div>
    );

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Agrahara Contacts ({filtered.length}/{rows.length})</h2>
        <button style={{ ...btn, background: "#555" }} onClick={() => supabase.auth.signOut()}>Logout</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 8, background: "#fff", padding: 14, borderRadius: 8 }}>
        {(["name", "phone", "email", "city", "community", "tags", "notes"] as const).map((k) => (
          <input key={k} style={box} placeholder={k === "tags" ? "tags (comma: customer,purohit)" : k}
            value={(form[k] as string) || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
        ))}
        <label style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
          Message ku consent kuduthaanga
        </label>
        <button style={btn} onClick={save}>{form.id ? "Update" : "Add Contact"}</button>
      </div>
      <p style={{ color: "crimson", fontSize: 13 }}>{msg}</p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
        <input style={{ ...box, flex: 1, minWidth: 200 }} placeholder="Search name / phone / city..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={box} value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
          <option value="">All tags</option>
          {allTags.map((t) => <option key={t}>{t}</option>)}
        </select>
        <label style={{ ...btn, background: "#2d6a4f" }}>
          Import CSV
          <input type="file" accept=".csv" hidden onChange={(e) => e.target.files && importCsv(e.target.files[0])} />
        </label>
        <button style={{ ...btn, background: "#1d3557" }} onClick={exportCsv}>Export CSV</button>
      </div>

      <div style={{ overflowX: "auto", background: "#fff", borderRadius: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", background: "#f0e6d6" }}>
              {["Name", "Phone", "City", "Community", "Tags", "Consent", ""].map((h) => <th key={h} style={{ padding: 10 }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid #eee" }}>
                <td style={{ padding: 10 }}>{r.name}</td>
                <td>{r.phone}</td><td>{r.city}</td><td>{r.community}</td><td>{r.tags}</td>
                <td>{r.consent ? "✅" : "—"}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button onClick={() => { setForm(r); window.scrollTo(0, 0); }}>Edit</button>{" "}
                  <button onClick={() => remove(r.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
