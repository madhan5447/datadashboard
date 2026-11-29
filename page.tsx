"use client";

import React, { useState, useEffect } from "react";

interface Contact {
  id: string;
  name: string;
  phone: string;
  city: string;
  profession: string;
  category: "Business Connect" | "Agrahara Foods" | "Matrimony" | "VIP / Other";
  notes: string;
  createdAt: string;
}

export default function AgraharaDashboard() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [showForm, setShowForm] = useState(false);

  // Form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [profession, setProfession] = useState("");
  const [category, setCategory] = useState<Contact["category"]>("Business Connect");
  const [notes, setNotes] = useState("");

  // Load saved contacts from browser storage
  useEffect(() => {
    const saved = localStorage.getItem("agrahara_contacts");
    if (saved) {
      setContacts(JSON.parse(saved));
    }
  }, []);

  // Save contacts whenever list updates
  useEffect(() => {
    localStorage.setItem("agrahara_contacts", JSON.stringify(contacts));
  }, [contacts]);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    const newContact: Contact = {
      id: Date.now().toString(),
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      profession: profession.trim(),
      category,
      notes: notes.trim(),
      createdAt: new Date().toLocaleDateString("en-IN"),
    };

    setContacts([newContact, ...contacts]);
    setName("");
    setPhone("");
    setCity("");
    setProfession("");
    setNotes("");
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    if (confirm("Indha contact-a delete pannalama?")) {
      setContacts(contacts.filter((c) => c.id !== id));
    }
  };

  const exportToCSV = () => {
    const headers = ["Name,Phone,City,Profession,Category,Notes,Added Date"];
    const rows = contacts.map(
      (c) =>
        `"${c.name}","${c.phone}","${c.city}","${c.profession}","${c.category}","${c.notes}","${c.createdAt}"`
    );
    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "agrahara_contacts.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredContacts = contacts.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      c.city.toLowerCase().includes(search.toLowerCase()) ||
      c.profession.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = filterCategory === "All" || c.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-indigo-900">Agrahara Contacts Hub</h1>
            <p className="text-sm text-slate-500">Community & Business Contact Management</p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={exportToCSV}
              className="px-4 py-2 text-sm font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition"
            >
              Export CSV
            </button>
            <button
              onClick={() => setShowForm(!showForm)}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition"
            >
              {showForm ? "Close Form" : "+ Add Contact"}
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase font-semibold">Total Contacts</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{contacts.length}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase font-semibold">Business Connect</p>
            <p className="text-2xl font-bold text-indigo-600 mt-1">
              {contacts.filter((c) => c.category === "Business Connect").length}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase font-semibold">Agrahara Foods</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {contacts.filter((c) => c.category === "Agrahara Foods").length}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase font-semibold">Matrimony</p>
            <p className="text-2xl font-bold text-purple-600 mt-1">
              {contacts.filter((c) => c.category === "Matrimony").length}
            </p>
          </div>
        </div>

        {/* Add Contact Form */}
        {showForm && (
          <form
            onSubmit={handleAddContact}
            className="bg-white p-6 rounded-2xl shadow-sm border border-indigo-200 grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <input
              type="text"
              placeholder="Full Name *"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="tel"
              placeholder="Phone / WhatsApp Number *"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="text"
              placeholder="City / Location"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="text"
              placeholder="Business / Profession"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Contact["category"])}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="Business Connect">Business Connect</option>
              <option value="Agrahara Foods">Agrahara Foods</option>
              <option value="Matrimony">Matrimony</option>
              <option value="VIP / Other">VIP / Other</option>
            </select>
            <input
              type="text"
              placeholder="Notes (e.g., Reference, Interest)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-6 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition"
              >
                Save Contact
              </button>
            </div>
          </form>
        )}

        {/* Search & Filter Bar */}
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            placeholder="Search by name, phone, city, or profession..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-white border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Categories</option>
            <option value="Business Connect">Business Connect</option>
            <option value="Agrahara Foods">Agrahara Foods</option>
            <option value="Matrimony">Matrimony</option>
            <option value="VIP / Other">VIP / Other</option>
          </select>
        </div>

        {/* Contacts Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-xs uppercase">
                <th className="p-4">Name & Profession</th>
                <th className="p-4">Phone</th>
                <th className="p-4">City</th>
                <th className="p-4">Category</th>
                <th className="p-4">Notes</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No contacts found. Click "+ Add Contact" to get started.
                  </td>
                </tr>
              ) : (
                filteredContacts.map((contact) => (
                  <tr key={contact.id} className="hover:bg-slate-50">
                    <td className="p-4">
                      <div className="font-semibold text-slate-800">{contact.name}</div>
                      <div className="text-xs text-slate-500">{contact.profession || "-"}</div>
                    </td>
                    <td className="p-4 font-medium text-indigo-700">
                      <a
                        href={`https://wa.me/91${contact.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        {contact.phone}
                      </a>
                    </td>
                    <td className="p-4 text-slate-600">{contact.city || "-"}</td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-indigo-50 text-indigo-700">
                        {contact.category}
                      </span>
                    </td>
                    <td className="p-4 text-slate-500 max-w-xs truncate">{contact.notes || "-"}</td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleDelete(contact.id)}
                        className="text-xs text-red-600 hover:underline font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
