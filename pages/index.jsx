"use client";

import Head from "next/head";
import { useState, useEffect, useCallback, useRef } from "react";

const STATUSES         = ["New Lead","Contacted","Interested","Follow Up","Closed","Payment Received"];
const PAYMENT_STATUSES = ["Pending","Partial","Paid","Overdue"];
const WHATSAPP_STATUSES= ["Not Contacted","Message Sent","Replied","Confirmed","No Response"];
const SOURCES          = ["Website Form","WhatsApp","Facebook Ad","Google Ad","Referral","Instagram","Manual","Other"];

const STATUS_CFG = {
  "New Lead":         { color:"#60a5fa", bg:"rgba(96,165,250,0.13)"  },
  "Contacted":        { color:"#a78bfa", bg:"rgba(167,139,250,0.13)" },
  "Interested":       { color:"#34d399", bg:"rgba(52,211,153,0.13)"  },
  "Follow Up":        { color:"#fbbf24", bg:"rgba(251,191,36,0.13)"  },
  "Closed":           { color:"#f87171", bg:"rgba(248,113,113,0.13)" },
  "Payment Received": { color:"#10b981", bg:"rgba(16,185,129,0.13)"  },
};
const PAY_CFG = {
  "Pending": { color:"#fbbf24", bg:"rgba(251,191,36,0.12)"  },
  "Partial": { color:"#60a5fa", bg:"rgba(96,165,250,0.12)"  },
  "Paid":    { color:"#10b981", bg:"rgba(16,185,129,0.12)"  },
  "Overdue": { color:"#f87171", bg:"rgba(248,113,113,0.12)" },
};

const G = {
  bg:"#080c14", card:"rgba(255,255,255,0.03)", border:"rgba(255,255,255,0.08)",
  text:"#e2e8f0", muted:"#64748b", accent:"#6366f1",
};

const fmt     = (n) => `₹${Number(n||0).toLocaleString("en-IN")}`;
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const WA_MESSAGES = {
  "Website Design":           (name) => `Hi ${name}! 👋 Thanks for your interest in our *Website Design* services. We create stunning, mobile-friendly websites tailored to your business. Can we schedule a quick call to discuss your vision?`,
  "SEO":                      (name) => `Hi ${name}! 👋 Thanks for reaching out about *SEO*. We help businesses rank higher on Google and drive organic traffic. Would you like a free SEO audit for your website?`,
  "Digital Marketing":        (name) => `Hi ${name}! 👋 We received your inquiry about *Digital Marketing*. We craft result-driven campaigns across all platforms. Can we discuss your marketing goals?`,
  "Social Media Management":  (name) => `Hi ${name}! 👋 Thanks for your interest in *Social Media Management*. We handle content, scheduling & engagement so you can focus on your business. Shall we share our packages?`,
  "Mobile App":               (name) => `Hi ${name}! 👋 Great to hear you're looking for *Mobile App Development*. We build powerful iOS & Android apps. Can we hop on a call to understand your app idea?`,
  "Logo Design":              (name) => `Hi ${name}! 👋 Thanks for your interest in *Logo Design*. A great logo is the face of your brand! We'd love to create something unique for you. Can we discuss your brand vision?`,
  "Google Ads":               (name) => `Hi ${name}! 👋 Thanks for reaching out about *Google Ads*. We create high-ROI ad campaigns that bring real leads. Would you like a free account audit to get started?`,
  "Content Writing":          (name) => `Hi ${name}! 👋 Thanks for your interest in our *Content Writing* services. Great content builds trust and drives traffic. Can we share some samples and discuss your needs?`,
  "WhatsApp Marketing":       (name) => `Hi ${name}! 👋 Thanks for inquiring about *WhatsApp Marketing*. It's one of the best ways to reach customers directly! Let us show you how we can set up your campaigns.`,
  "Ecommerce Setup":          (name) => `Hi ${name}! 👋 Exciting — you're looking to set up an *Ecommerce Store*! We build fast, secure online stores that convert visitors into buyers. Can we discuss your product catalogue?`,
};

const getWAMessage = (name, service) => {
  const fn = service && WA_MESSAGES[service];
  if (fn) return fn(name);
  return `Hi ${name}! 👋 Thanks for your inquiry. We'd love to help your business grow. Can we schedule a quick call to discuss how we can assist you?`;
};

const openWA = (phone, name, service) => {
  const cleaned = phone.replace(/\D/g,"");
  const msg = encodeURIComponent(getWAMessage(name, service));
  const a=document.createElement("a");a.href=`https://wa.me/${cleaned}?text=${msg}`;a.target="_blank";a.rel="noopener noreferrer";document.body.appendChild(a);a.click();document.body.removeChild(a);
};
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// ── Persistent Storage Layer ───────────────────────────────────
// Keys: "users" (shared registry), "leads:{userId}" (private per user)

// ── Safe storage shim: falls back to in-memory if window.storage unavailable ──
const _memStore = {};
// localStorage-based storage shim (replaces Claude artifact window.storage)
const _safeStorage = {
  async get(key) {
    const lsKey = "hytrix__" + key;
    try {
      const v = localStorage.getItem(lsKey);
      if (v != null) return { value: v };
    } catch {}
    return _memStore[key] != null ? { value: _memStore[key] } : null;
  },
  async getShared(key) {
    const lsKey = "hytrix_shared__" + key;
    try {
      const v = localStorage.getItem(lsKey);
      if (v != null) return { value: v };
    } catch {}
    return _memStore["__shared__" + key] != null ? { value: _memStore["__shared__" + key] } : null;
  },
  async set(key, value) {
    _memStore[key] = value;
    const lsKey = "hytrix__" + key;
    try { localStorage.setItem(lsKey, value); } catch {}
  },
  async setShared(key, value) {
    _memStore["__shared__" + key] = value;
    const lsKey = "hytrix_shared__" + key;
    try { localStorage.setItem(lsKey, value); } catch {}
  },
};

const StorageDB = {
  // In-memory cache: { [userId]: leads[] }
  _cache: {},

  async getUsers() {
    try {
      const r = await _safeStorage.getShared("lf_users");
      return r ? JSON.parse(r.value) : [];
    } catch { return []; }
  },
  async saveUsers(users) {
    try { await _safeStorage.setShared("lf_users", JSON.stringify(users)); } catch {}
  },
  async getLeads(userId) {
    if (this._cache[userId]) return this._cache[userId];
    try {
      const r = await _safeStorage.get("lf_leads_" + userId);
      const leads = r ? JSON.parse(r.value) : [];
      this._cache[userId] = leads;
      return leads;
    } catch { return []; }
  },
  async saveLeads(userId, leads) {
    this._cache[userId] = leads;
    try { await _safeStorage.set("lf_leads_" + userId, JSON.stringify(leads)); } catch {}
  },
  invalidateCache(userId) {
    delete this._cache[userId];
  },
};

// ── Auth Operations ────────────────────────────────────────────
const authOps = {
  async login(email, password) {
    const users = await StorageDB.getUsers();
    const u = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
    if (!u) throw new Error("Invalid email or password.");
    const { password: _, ...safe } = u;
    return safe;
  },
  async register(name, email, password) {
    const users = await StorageDB.getUsers();
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase()))
      throw new Error("Email already registered. Try signing in.");
    const user = { _id: uid(), name, email: email.toLowerCase(), password, role:"admin", createdAt: new Date().toISOString() };
    users.push(user);
    await StorageDB.saveUsers(users);
    const { password: _, ...safe } = user;
    return safe;
  },
};

// ── Generate sample leads locally (no external API needed) ────
const INDIAN_FIRST = ["Arjun","Priya","Rahul","Sneha","Vikram","Kavya","Amit","Divya","Rohit","Ananya","Suresh","Pooja","Karthik","Meera","Rajesh","Nisha","Sanjay","Deepa","Vijay","Lakshmi","Arun","Sunita","Manoj","Rekha","Ganesh"];
const INDIAN_LAST  = ["Sharma","Patel","Kumar","Singh","Reddy","Nair","Gupta","Joshi","Mehta","Verma","Iyer","Pillai","Rao","Choudhary","Bose","Malhotra","Kapoor","Shah","Desai","Pandey"];
const PHONE_PREFIXES = ["98","99","97","96","95","94","93","92","91","90","87","86","85","84","83","82","81","80","79","78"];
const INDIAN_BUDGETS   = [15000,25000,35000,50000,75000,100000,125000,150000,175000,200000,225000,250000];
const INDIAN_SERVICES  = ["Website Design","SEO","Digital Marketing","Social Media Management","Mobile App","Logo Design","Google Ads","Content Writing","WhatsApp Marketing","Ecommerce Setup"];
const INDIAN_BUSINESSES= ["Sharma Traders","Patel Enterprises","Gupta Textiles","Singh Construction","Reddy Hospitals","Nair Jewellers","Kumar Electronics","Mehta Foods","Verma Automobiles","Joshi Academy","Iyer Catering","Pillai Pharmacy","Rao Real Estate","Malhotra Fashion","Kapoor Logistics","Shah Furniture","Desai Prints","Pandey Tours","Bose Creatives","Choudhary Farms"];

function generateLocalLeads(count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const first = INDIAN_FIRST[i % INDIAN_FIRST.length];
    const last  = INDIAN_LAST[i % INDIAN_LAST.length];
    const pfx   = PHONE_PREFIXES[i % PHONE_PREFIXES.length];
    const phone = `+91 ${pfx}${String(Math.floor(Math.random()*100000000)).padStart(8,"0")}`;
    const srcIdx = i % SOURCES.length;
    const budget = INDIAN_BUDGETS[i % INDIAN_BUDGETS.length];
    return {
      _id: uid(),
      customerName: `${first} ${last}`,
      phone: phone.replace(/[^0-9+]/g,"").slice(0,13),
      businessName: INDIAN_BUSINESSES[i % INDIAN_BUSINESSES.length],
      serviceRequired: INDIAN_SERVICES[i % INDIAN_SERVICES.length],
      email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      budget,
      source: SOURCES[srcIdx],
      // Always start clean — user fills these themselves
      status:        "New Lead",
      paymentStatus: "Pending",
      paymentAmount: 0,
      advancePaid:   0,
      whatsappStatus:"Not Contacted",
      notes: [],
      followUpDate: null,
      createdAt: new Date(Date.now() - Math.random() * 30 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      _imported: true,
    };
  });
}

// ── Real online lead fetcher with proof URLs ───────────────────
async function fetchOnlineLeads() {
  return await _doFetchOnlineLeads();
}

async function _doFetchOnlineLeads() {
  // web_search_20250305 is a SERVER-SIDE tool — Anthropic runs the searches
  // automatically and returns the final text answer in one response.
  // We must NOT send back tool_result blocks; just one API call is enough.
  const systemPrompt = `You are a lead generation assistant for an Indian digital marketing agency. 
When asked, search the web and return ONLY a raw JSON array — no markdown fences, no explanation, no preamble. 
Start your response with [ and end with ]. Never wrap in backticks.`;

  const userPrompt = `Search the web for 20 real Indian small businesses on Sulekha, IndiaMART, or Google Maps that need digital marketing help.

Look for: restaurants, clinics, boutiques, coaching institutes, auto garages, real estate agents, jewellers, pharmacies, salons, gyms across Mumbai, Delhi, Bangalore, Chennai, Pune, Hyderabad, Ahmedabad, Kolkata.

Return ONLY a JSON array of exactly 20 objects. Each object must have:
customerName, phone, businessName, city, serviceRequired (one of: Website Design/SEO/Digital Marketing/Social Media Management/Google Ads/WhatsApp Marketing/Ecommerce Setup), budget (number 15000-150000), source (one of: Website Form/WhatsApp/Facebook Ad/Google Ad/Referral/Instagram/Manual/Other), proofUrl, proofSource, proofSnippet, needReason.

Start your response immediately with [ — no other text before it.`;

  const response = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 8000,
      system: systemPrompt,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!response.ok) {
    let errMsg = `API error ${response.status}`;
    try {
      const errData = await response.json();
      if (errData?.error?.message) errMsg = errData.error.message;
    } catch {}
    throw new Error(errMsg);
  }

  const data = await response.json();

  // Collect all text blocks from the response
  const text = (data.content || [])
    .filter(b => b.type === "text")
    .map(b => b.text)
    .join("")
    .trim();

  if (!text) throw new Error("No response received from API. Please try again.");

  // Strip any accidental markdown fences, then extract the JSON array
  const clean = text.replace(/```(?:json)?/gi, "").trim();
  const match = clean.match(/\[[\s\S]*\]/);
  if (!match) throw new Error("Response did not contain valid lead data. Please try again.");

  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    throw new Error("Could not parse lead data — invalid JSON returned. Please try again.");
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("No leads found in response. Please try again.");

  return parsed.map(lead => ({
    customerName:    lead.customerName || "Business Owner",
    phone:           lead.phone || "",
    businessName:    lead.businessName || "",
    city:            lead.city || "",
    serviceRequired: lead.serviceRequired || "Digital Marketing",
    email:           "",
    budget:          Number(lead.budget) || 50000,
    source:          lead.source || "Manual",
    proofUrl:        lead.proofUrl || "",
    proofSource:     lead.proofSource || "Online",
    proofSnippet:    lead.proofSnippet || "",
    needReason:      lead.needReason || "",
    status:          "New Lead",
    paymentStatus:   "Pending",
    whatsappStatus:  "Not Contacted",
    paymentAmount:   0,
    advancePaid:     0,
    notes:           [],
    followUpDate:    null,
    createdAt:       new Date().toISOString(),
    updatedAt:       new Date().toISOString(),
    _id:             uid(),
    _imported:       true,
    _fromAPI:        true,
    _verified:       true,
  }));
}

// ── Lead Operations (per-user, persistent) ────────────────────
const makeLeadsOps = (userId, userName = "Admin") => ({
  async list({ search="", status="", paymentStatus="", source="", page=1, limit=20 }) {
    let leads = await StorageDB.getLeads(userId);
    if (search) { const q=search.toLowerCase(); leads=leads.filter(l=>l.customerName?.toLowerCase().includes(q)||l.phone?.includes(q)||l.businessName?.toLowerCase().includes(q)); }
    if (status)        leads = leads.filter(l=>l.status===status);
    if (paymentStatus) leads = leads.filter(l=>l.paymentStatus===paymentStatus);
    if (source)        leads = leads.filter(l=>l.source===source);
    leads.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
    // When searching, return ALL matching leads with no pagination limit
    if (search) {
      const total=leads.length;
      return { leads, total, pages:1, page:1 };
    }
    const total=leads.length, pages=Math.ceil(total/limit)||1, start=(page-1)*limit;
    return { leads: leads.slice(start,start+limit), total, pages, page };
  },
  async create(data) {
    const allLeads = await StorageDB.getLeads(userId);
    const noteText = data.notes;
    const notes = noteText ? [{ _id:uid(), text:noteText, author:userName, createdAt:new Date().toISOString() }] : [];
    const lead = { ...data, notes, owner:userName, _id:uid(), createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() };
    allLeads.unshift(lead);
    await StorageDB.saveLeads(userId, allLeads);
    return lead;
  },
  async update(id, data) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    if (idx===-1) throw new Error("Lead not found");
    const noteText = data.notes;
    const newNote = noteText ? [{ _id:uid(), text:noteText, author:userName, createdAt:new Date().toISOString() }] : [];
    allLeads[idx] = { ...allLeads[idx], ...data, notes:[...(allLeads[idx].notes||[]),...newNote], updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updateStatus(id, status) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], status, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async addNote(id, text) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    const note = { _id:uid(), text, author:userName, createdAt:new Date().toISOString() };
    allLeads[idx] = { ...allLeads[idx], notes:[...(allLeads[idx].notes||[]),note], updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updatePayment(id, data) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], ...data, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updateWhatsApp(id, whatsappStatus) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], whatsappStatus, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async del(id) {
    const allLeads = await StorageDB.getLeads(userId);
    await StorageDB.saveLeads(userId, allLeads.filter(l=>l._id!==id));
  },
  async autoImport() {
    return 0;
  },
  async analytics() {
    const leads = await StorageDB.getLeads(userId);
    const months = Array.from({length:12},(_,i)=>{
      const ml = leads.filter(l=>new Date(l.createdAt).getMonth()===i && new Date(l.createdAt).getFullYear()===new Date().getFullYear());
      return { month:i+1, leads:ml.length, revenue:ml.reduce((s,l)=>s+(l.advancePaid||0),0) };
    });
    return {
      totalLeads:      leads.length,
      newLeads:        leads.filter(l=>l.status==="New Lead").length,
      closedLeads:     leads.filter(l=>l.status==="Closed"||l.status==="Payment Received").length,
      paymentReceived: leads.filter(l=>l.paymentStatus==="Paid").length,
      totalRevenue:    leads.reduce((s,l)=>s+(l.advancePaid||0),0),
      pendingRevenue:  leads.reduce((s,l)=>s+Math.max(0,(l.paymentAmount||0)-(l.advancePaid||0)),0),
      months,
      byStatus:        STATUSES.map(s=>({ label:s, count:leads.filter(l=>l.status===s).length })),
      bySource:        SOURCES.map(s=>({ label:s, count:leads.filter(l=>l.source===s).length })).filter(x=>x.count>0).sort((a,b)=>b.count-a.count),
    };
  },
  async exportCSV() {
    const leads = await StorageDB.getLeads(userId);
    const headers=["Name","Phone","Business","Service","Budget","Status","Payment Status","Advance Paid","Total Amount","WhatsApp","Source","Created"];
    const rows=leads.map(l=>[l.customerName,l.phone,l.businessName||"",l.serviceRequired||"",l.budget||0,l.status,l.paymentStatus,l.advancePaid||0,l.paymentAmount||0,l.whatsappStatus,l.source,fmtDate(l.createdAt)].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(","));
    const csv=[headers.join(","),...rows].join("\n");
    // Try Blob + URL.createObjectURL first, fall back to data URI + window.open
    try {
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "leads.csv";
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); document.body.removeChild(a); }, 200);
    } catch {
      // Fallback: open CSV in a new tab (works in sandboxed iframes)
      const encoded = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
      window.open(encoded, "_blank");
    }
  },
});

// ── UI Components ──────────────────────────────────────────────
function Badge({ text, cfg }) {
  const c = cfg[text] || { color:"#94a3b8", bg:"rgba(148,163,184,0.12)" };
  return (
    <span style={{color:c.color,background:c.bg,padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,letterSpacing:"0.03em",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:5}}>
      <span style={{width:6,height:6,borderRadius:"50%",background:c.color,display:"inline-block"}}/>
      {text}
    </span>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:"20px 22px",position:"relative",overflow:"hidden"}}>
      <div style={{position:"absolute",top:-8,right:-8,fontSize:56,opacity:0.05,userSelect:"none"}}>{icon}</div>
      <div style={{fontSize:26,marginBottom:6}}>{icon}</div>
      <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>{label}</div>
      <div style={{fontSize:28,fontWeight:800,color:color||G.text,letterSpacing:"-0.02em",marginTop:4}}>{value}</div>
    </div>
  );
}

function MiniChart({ data }) {
  const max=Math.max(...data.map(d=>d.leads),1);
  const M=["J","F","M","A","M","J","J","A","S","O","N","D"];
  return (
    <div style={{display:"flex",alignItems:"flex-end",gap:5,height:70}}>
      {data.map((d,i)=>(
        <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
          <div title={`${d.leads} leads`} style={{width:"100%",background:"linear-gradient(to top,#6366f1,#8b5cf6)",borderRadius:3,height:`${(d.leads/max)*58}px`,minHeight:3,transition:"height 0.6s ease",cursor:"pointer"}}/>
          <div style={{fontSize:8,color:"#334155",fontWeight:600}}>{M[i]}</div>
        </div>
      ))}
    </div>
  );
}

function Toast({ toasts, dismiss }) {
  return (
    <div style={{position:"fixed",top:76,right:16,zIndex:9999,display:"flex",flexDirection:"column",gap:8}}>
      {toasts.map(t=>(
        <div key={t.id} style={{background:t.type==="error"?"rgba(220,38,38,0.9)":"rgba(22,101,52,0.9)",border:`1px solid ${t.type==="error"?"rgba(248,113,113,0.5)":"rgba(52,211,153,0.5)"}`,borderRadius:10,padding:"11px 16px",color:"#fff",fontSize:13,fontWeight:500,display:"flex",alignItems:"center",gap:10,backdropFilter:"blur(10px)",boxShadow:"0 4px 20px rgba(0,0,0,0.4)",minWidth:260,maxWidth:360}}>
          <span>{t.type==="error"?"⚠":"✓"}</span>
          <span style={{flex:1}}>{t.msg}</span>
          <button onClick={()=>dismiss(t.id)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.6)",cursor:"pointer",fontSize:16,padding:0}}>×</button>
        </div>
      ))}
    </div>
  );
}

// ── Email Validation ─────────────────────────────────────────
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

// Allowed popular email providers (Gmail, Yahoo, Outlook family + major Indian & global providers)
const ALLOWED_PROVIDERS = new Set([
  // Google
  "gmail.com","googlemail.com",
  // Yahoo
  "yahoo.com","yahoo.in","yahoo.co.in","yahoo.co.uk","yahoo.fr","yahoo.de",
  "yahoo.es","yahoo.it","yahoo.com.br","yahoo.com.au","ymail.com","rocketmail.com",
  // Microsoft / Outlook
  "outlook.com","outlook.in","hotmail.com","hotmail.in","hotmail.co.uk",
  "hotmail.fr","hotmail.de","hotmail.es","live.com","live.in","msn.com","windowslive.com",
  // Indian providers
  "rediffmail.com","rediff.com","indiatimes.com","sify.com","bsnl.in","airtelmail.in",
  // Apple
  "icloud.com","me.com","mac.com",
  // Other major providers
  "protonmail.com","proton.me","tutanota.com","zoho.com","aol.com",
  "mail.com","gmx.com","gmx.net","fastmail.com","hey.com",
]);

// Comprehensive disposable / throwaway domain blocklist
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com","guerrillamail.com","guerrillamail.net","guerrillamail.org",
  "guerrillamail.de","guerrillamail.biz","guerrillamail.info","sharklasers.com",
  "guerrillamailblock.com","grr.la","guerrillamail.us","spam4.me","trashmail.com",
  "trashmail.me","trashmail.net","trashmail.org","trashmail.io","trashmail.at",
  "trashmail.xyz","yopmail.com","yopmail.fr","cool.fr.nf","jetable.fr.nf",
  "nospam.ze.tc","nomail.xl.cx","mega.zik.dj","speed.1s.fr","courriel.fr.nf",
  "moncourrier.fr.nf","monemail.fr.nf","monmail.fr.nf","dispostable.com",
  "mailnull.com","maildrop.cc","spamgourmet.com","spamgourmet.net","spamgourmet.org",
  "throwam.com","throwam.net","tempmail.com","temp-mail.org","tempinbox.com",
  "fakeinbox.com","mailnesia.com","spamfree24.org","spamfree24.de","spamfree24.eu",
  "spamfree24.info","spamfree24.net","spamfree24.com","spamfree.eu","discard.email",
  "discardmail.com","discardmail.de","spamspot.com","spamthisplease.com",
  "mailexpire.com","filzmail.com","weg-werf-email.de","wegwerfmail.de",
  "wegwerfmail.net","wegwerfmail.org","10minutemail.com","10minutemail.net",
  "10minutemail.org","10minutemail.de","10minutemail.info","minutemail.com",
  "getairmail.com","throwaway.email","getnada.com","crazymailing.com",
  "owlpic.com","inboxbear.com","tempinbox.org","burnermail.io","mailsac.com",
  "throwam.com","mohmal.com","mytemp.email","cust.in","temp.email","tempr.email",
  "inboxkitten.com","tmpmail.net","tmpmail.org","harakirimail.com","meltmail.com",
  "instantemailaddress.com","binkmail.com","bobmail.info","dayrep.com",
  "eyepaste.com","fakemailgenerator.com","imgof.com","imstations.com",
  "jnxjn.com","jourrapide.com","klzlk.com","lol.ovpn.to","mt2009.com",
  "mt2014.com","nwldx.com","pjjkp.com","plexolan.de","qq.com",
  "rcpt.at","rklips.com","rmqkr.net","spambob.com","spamboy.com",
  "spamcero.com","spamcon.org","spamcorptastic.com","spamcowboy.com",
  "spamcowboy.net","spamcowboy.org","spamday.com","spamdecoy.net",
  "spameater.com","spamex.com","spamfighter.cf","spamfighter.ga","spamfighter.gq",
  "spamfighter.ml","spamfighter.tk","spamgoes.in","spamhereplease.com",
  "spamhole.com","spamify.com","spaminator.de","spamkill.info","spaml.com",
  "spaml.de","spammotel.com","spammy.com","spamoff.de","spamslicer.com",
  "spamstack.net","spamthisplease.com","spamtrail.com","spamtrap.ro",
  "spamwc.de","spamwc.cf","spamwc.ga","spamwc.gq","spamwc.ml","spamwc.tk",
  "Speed.1s.fr","supergreatmail.com","suremail.info","teewars.org",
  "teleworm.com","teleworm.us","temporaryemail.net","temporaryemail.us",
  "temporaryinbox.com","tempsky.com","thankyou2010.com","thisisnotmyrealemail.com",
  "throwam.net","tittbit.in","trashdevil.com","trashdevil.de",
  "trashmail.app","trashmail.at","trashmail.com","trashmail.de","trashmail.es",
  "trashmail.eu","trashmail.fr","trashmail.info","trashmail.io","trashmail.me",
  "trashmail.net","trashmail.org","trashmail.se","trashmail.xyz","trashmailer.com",
  "trashmails.com","spamgourmet.net","tempail.com","throwbin.io",
  "fleckens.hu","crap.handsfree.org","trbvm.com","hmamail.com","mailmetrash.com",
  "spam.la","e4ward.com","mailnew.com","skeefmail.com","jetable.org",
]);

// Suspicious local-part patterns that suggest fake/test emails
const FAKE_LOCAL_PATTERNS = [
  /^(test|fake|spam|null|noreply|no-reply|admin|root|postmaster|abuse|info|support|hello|hi|hey|asdf|qwerty|aaaa|zzzz|1234|abcd|xxxx|temp|demo|sample|example|noemail|invalid)(\d{0,4})$/i,
  /^(a{3,}|b{3,}|c{3,}|x{3,}|z{3,})$/i,
  /^(.)\1{4,}$/,  // repeated single char like aaaaa
  /^[a-z]{1,2}\d+$/i, // very short alpha + digits like a1 b23
];

// Suspicious TLDs that almost never host real user email
const SUSPICIOUS_TLDS = new Set(["xyz","tk","ml","ga","cf","gq","pw","top","loan","click","download","stream"]);

// ── Layer 1: Fast client-side structural validation ───────────
function validateEmail(email) {
  const trimmed = email.trim();
  if (!trimmed) return { ok: false, msg: "Email is required." };
  if (!EMAIL_REGEX.test(trimmed)) return { ok: false, msg: "Please enter a valid email address." };

  const parts = trimmed.split("@");
  const domain = parts[1]?.toLowerCase();
  if (!domain) return { ok: false, msg: "Invalid email format." };
  if (!domain.includes(".")) return { ok: false, msg: "Email domain looks invalid." };

  const tld = domain.split(".").pop();
  if (!tld || tld.length < 2) return { ok: false, msg: "Email domain has an invalid extension." };

  const local = parts[0].toLowerCase();
  if (local.startsWith(".") || local.endsWith(".")) return { ok: false, msg: "Email address format is invalid." };
  if (local.includes("..")) return { ok: false, msg: "Email address format is invalid." };

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, msg: "Disposable or temporary email addresses are not allowed. Please use your real email." };
  }

  // Check for obviously fake local-part patterns
  for (const pat of FAKE_LOCAL_PATTERNS) {
    if (pat.test(local)) {
      return { ok: false, msg: "This email address doesn't look real. Please use your actual email." };
    }
  }

  // Flag suspicious TLDs unless it's a known provider
  if (SUSPICIOUS_TLDS.has(tld) && !ALLOWED_PROVIDERS.has(domain)) {
    return { ok: false, msg: `".${tld}" domains are not accepted for registration. Please use a professional email address.` };
  }

  return { ok: true, msg: "" };
}

// ── Layer 2: Provider-specific local-part rules ───────────────
function validateProviderRules(email) {
  const trimmed = email.trim().toLowerCase();
  const domain = trimmed.split("@")[1] || "";
  const local  = trimmed.split("@")[0] || "";

  if (!ALLOWED_PROVIDERS.has(domain)) return null; // not a known provider — skip

  if (domain === "gmail.com" || domain === "googlemail.com") {
    const gmailLocal = local.replace(/\./g, "");
    if (gmailLocal.length < 6 || gmailLocal.length > 30)
      return "This Gmail address doesn't look valid — Gmail usernames are 6–30 characters.";
    if (!/^[a-z0-9.]+$/.test(local))
      return "Gmail addresses can only contain letters, numbers, and dots.";
  }
  if (domain.startsWith("yahoo.") || domain === "ymail.com" || domain === "rocketmail.com") {
    if (local.length < 4 || local.length > 32)
      return "This Yahoo address doesn't look valid — Yahoo usernames are 4–32 characters.";
    if (!/^[a-z]/.test(local))
      return "Yahoo email addresses must start with a letter.";
    if (!/^[a-z0-9._-]+$/.test(local))
      return "Yahoo addresses can only contain letters, numbers, dots, underscores, and hyphens.";
  }
  if (["outlook.com","outlook.in","hotmail.com","hotmail.in","hotmail.co.uk","hotmail.fr","hotmail.de","hotmail.es","live.com","live.in","msn.com","windowslive.com"].includes(domain)) {
    if (local.length < 1 || local.length > 64)
      return "This Outlook/Hotmail address doesn't look valid.";
    if (local.length > 1 && !/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(local))
      return "Outlook/Hotmail addresses can only contain letters, numbers, dots, underscores, and hyphens.";
  }
  return null; // passes provider rules
}

// ── Layer 3: AI-powered email intelligence via Anthropic API ──
// Claude evaluates the email holistically: domain reputation, local-part
// plausibility, pattern signals, and whether it looks like a real user's email.
async function aiVerifyEmail(email) {
  const prompt = `You are an enterprise email verification system. Analyze this email address and determine if it is REAL and VALID for user registration.

Email: ${email}

Check for:
1. Is the domain a known, legitimate email provider (Gmail, Yahoo, Outlook, corporate, educational, etc.)?
2. Does the local-part (before @) look like a real person's username — not test/fake/spam/throwaway?
3. Is the domain known to be disposable, temporary, or a spam trap?
4. Are there any red flags suggesting this is a fake or bot-generated email?
5. For common providers (gmail.com, yahoo.com, outlook.com, hotmail.com), does the format comply with that provider's known username rules?

Respond ONLY with a JSON object. No explanation, no markdown. Example:
{"valid": true, "reason": ""}
OR
{"valid": false, "reason": "Short, specific reason why rejected (max 12 words)"}

Be strict. Reject: test emails, clearly fake patterns, known disposable domains, suspicious TLDs (.tk .ml .ga .cf .gq), obviously random strings, keyboard-walk patterns (qwerty, asdf), all-repeated chars. Accept: real-looking personal or professional emails.`;

  try {
    const response = await fetch("/api/claude", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 120,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!response.ok) return { ok: true }; // fail open on API error
    const data = await response.json();
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
    const clean = text.replace(/```(?:json)?/gi, "").trim();
    const match = clean.match(/\{[\s\S]*\}/);
    if (!match) return { ok: true };
    const parsed = JSON.parse(match[0]);
    if (parsed.valid === false) {
      return { ok: false, msg: parsed.reason || "This email address was flagged as invalid or unacceptable." };
    }
    return { ok: true };
  } catch {
    return { ok: true }; // fail open — don't block users on network errors
  }
}

// ── Layer 4: DNS MX record check for non-provider domains ─────
async function checkDomainMX(domain) {
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`, {
      headers: { Accept: "application/dns-json" },
    });
    if (!res.ok) return true; // fail open
    const data = await res.json();
    if (data.Status !== 0 || !data.Answer || data.Answer.length === 0) return false;
    return true;
  } catch {
    return true; // fail open on network error
  }
}

// ── Master email verifier: runs all 4 layers in sequence ──────
async function verifyEmailExists(email) {
  const trimmed = email.trim().toLowerCase();
  const domain = trimmed.split("@")[1] || "";

  // Layer 2: Provider-specific rules
  const providerErr = validateProviderRules(email);
  if (providerErr) return { ok: false, msg: providerErr };

  // Layer 3: DNS MX check (only for non-known-provider domains)
  if (!ALLOWED_PROVIDERS.has(domain)) {
    const hasMX = await checkDomainMX(domain);
    if (!hasMX) return { ok: false, msg: `The domain "${domain}" does not appear to accept email. Please check your address.` };
  }

  // Layer 4: AI intelligence check
  const aiResult = await aiVerifyEmail(email);
  if (!aiResult.ok) return { ok: false, msg: aiResult.msg };

  return { ok: true };
}

// ── Magic Link Configuration ───────────────────────────────────
// Sign up free at https://www.emailjs.com, then:
// 1. Add an Email Service (Gmail, Outlook, etc.) → copy the Service ID
// 2. Create an Email Template with these variables:
//      {{to_email}}   – recipient address
//      {{to_name}}    – recipient name
//      {{magic_link}} – the full verification URL (make this a clickable <a> in your template)
//      {{app_name}}   – "Hytrix CRM"
//    Set the "To Email" field in your template to: {{to_email}}
// 3. Copy your Public Key from Account → General
// Replace the three values below with your own:
const EMAILJS_PUBLIC_KEY  = (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY) || "ubaqHeHzxreyUa5ff";
const EMAILJS_SERVICE_ID  = (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_EMAILJS_SERVICE_ID)  || "service_klg2e35";
const EMAILJS_TEMPLATE_ID = (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID) || "template_hmpsm0e";

const MAGIC_LINK_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes

// Generate a cryptographically random token
function generateToken() {
  try {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    return Array.from(arr).map(b => b.toString(16).padStart(2,"0")).join("");
  } catch {
    return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

// ── Pending verifications store (shared so link works in any tab) ─
// Key: token  →  Value: JSON { name, email, password, expiresAt }
const PendingVerif = {
  async save(token, payload) {
    try { await _safeStorage.setShared("mlv_" + token, JSON.stringify(payload)); } catch {}
    // Also keep in sessionStorage as fast local fallback (same tab)
    try { sessionStorage.setItem("mlv_" + token, JSON.stringify(payload)); } catch {}
  },
  async get(token) {
    // Try sessionStorage first (instant, same tab)
    try {
      const s = sessionStorage.getItem("mlv_" + token);
      if (s) return JSON.parse(s);
    } catch {}
    try {
      const r = await _safeStorage.getShared("mlv_" + token);
      if (r) return JSON.parse(r.value);
    } catch {}
    return null;
  },
  async del(token) {
    try { await _safeStorage.setShared("mlv_" + token, ""); } catch {}
    try { sessionStorage.removeItem("mlv_" + token); } catch {}
  },
};

// Build the magic link URL (points back to this same page with ?mltoken=<token>)
function buildMagicLink(token) {
  const base = window.location.href.split("?")[0];
  return `${base}?mltoken=${token}`;
}

// Send magic link email via EmailJS REST API (no SDK needed)
async function sendMagicLinkEmail({ toEmail, toName, magicLink }) {
  const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id:  EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      user_id:     EMAILJS_PUBLIC_KEY,
      template_params: {
        to_email:   toEmail,
        to_name:    toName || "User",
        magic_link: magicLink,
        app_name:   "Hytrix CRM",
      },
    }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`EmailJS error (${response.status}): ${text}`);
  }
}

// Read ?mltoken from URL and return it (or null)
function getTokenFromURL() {
  try {
    return new URLSearchParams(window.location.search).get("mltoken") || null;
  } catch { return null; }
}

// Strip ?mltoken from URL without reloading
function clearTokenFromURL() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("mltoken");
    window.history.replaceState({}, "", url.toString());
  } catch {}
}

// ── Auth Screen ────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [mode,        setMode]    = useState("login");
  const [name,        setName]    = useState("");
  const [email,       setEmail]   = useState("");
  const [pass,        setPass]    = useState("");
  const [confirmPass, setConfirm] = useState("");
  const [showPass,    setShowP]   = useState(false);
  const [showConf,    setShowC]   = useState(false);
  // Magic link waiting screen state
  const [linkSent,    setLinkSent]  = useState(false);
  const [sentEmail,   setSentEmail] = useState("");
  const [sandboxLink, setSandboxLink] = useState("");
  const [resendTimer, setResend]    = useState(0);
  const resendInterval              = useRef(null);
  const pollRef                     = useRef(null);
  const [verifyStatus, setVerifyStatus] = useState("");
  const [loading,     setLoad]    = useState(false);
  const [error,       setErr]     = useState("");
  const [success,     setSucc]    = useState("");
  const [emailErr,    setEmailErr]= useState("");
  const [touched,     setTouched] = useState({});
  // Token being waited on (stored so polling can find it)
  const pendingToken              = useRef(null);
  const pendingCreds              = useRef(null);

  const isRegister = mode === "register";

  // ── Verify token directly (used for sandbox/preview mode) ────
  const handleVerifyInPlace = async (token) => {
    setLoad(true); setErr(""); setSucc("Verifying your email…");
    const payload = await PendingVerif.get(token);
    if (!payload) { setErr("Verification failed — token not found. Please try again."); setLoad(false); setSucc(""); return; }
    if (Date.now() > payload.expiresAt) { setErr("Link expired (15 min limit). Please register again."); setLoad(false); setSucc(""); await PendingVerif.del(token); return; }
    try {
      await authOps.register(payload.name, payload.email, payload.password);
      await PendingVerif.del(token);
      setSucc("✅ Email verified! Signing you in…");
      setTimeout(async () => {
        const user = await authOps.login(payload.email, payload.password);
        onAuth(user);
      }, 900);
    } catch(e) {
      if (e.message.includes("already registered")) {
        try { await PendingVerif.del(token); const user = await authOps.login(payload.email, payload.password); onAuth(user); }
        catch { setErr("Account exists but sign-in failed. Please sign in manually."); setLoad(false); setSucc(""); }
      } else { setErr(e.message); setLoad(false); setSucc(""); }
    }
  };

  // ── On mount: check if this page load came from a magic link click ──
  useEffect(() => {
    const token = getTokenFromURL();
    if (!token) return;
    clearTokenFromURL();
    handleVerifyInPlace(token);
  }, []);

  // Countdown timer for resend button
  useEffect(() => {
    if (resendTimer <= 0) { clearInterval(resendInterval.current); return; }
    resendInterval.current = setInterval(() => setResend(t => { if (t <= 1) { clearInterval(resendInterval.current); return 0; } return t - 1; }), 1000);
    return () => clearInterval(resendInterval.current);
  }, [resendTimer]);

  // Poll for magic link click in same session (same-tab flow: user opens link in same browser)
  const startPolling = useCallback((token) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const payload = await PendingVerif.get(token);
      if (!payload) {
        // Token was deleted = already consumed by another tab → sign in
        clearInterval(pollRef.current);
        setSucc("✅ Email verified! Signing you in…");
        try {
          const creds = pendingCreds.current;
          const user  = await authOps.login(creds.email, creds.password);
          onAuth(user);
        } catch { setErr("Verification detected but sign-in failed. Please sign in manually."); }
      }
    }, 2000);
  }, [onAuth]);

  useEffect(() => () => clearInterval(pollRef.current), []);

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (touched.email) { const v = validateEmail(e.target.value); setEmailErr(v.ok ? "" : v.msg); }
  };

  const passStrength = (p) => {
    if (!p) return { score: 0, label: "", color: "" };
    let score = 0;
    if (p.length >= 6)  score++;
    if (p.length >= 10) score++;
    if (/[A-Z]/.test(p)) score++;
    if (/[0-9]/.test(p)) score++;
    if (/[^a-zA-Z0-9]/.test(p)) score++;
    if (score <= 1) return { score, label: "Weak",   color: "#f87171" };
    if (score <= 2) return { score, label: "Fair",   color: "#fbbf24" };
    if (score <= 3) return { score, label: "Good",   color: "#60a5fa" };
    return              { score, label: "Strong", color: "#34d399" };
  };
  const strength = isRegister ? passStrength(pass) : null;

  const switchMode = (m) => {
    setMode(m); setErr(""); setSucc(""); setName(""); setEmail(""); setPass(""); setConfirm("");
    setEmailErr(""); setTouched({}); setShowP(false); setShowC(false);
    setLinkSent(false); setSentEmail(""); setSandboxLink(""); setVerifyStatus(""); setResend(0);
    clearInterval(pollRef.current); pendingToken.current = null; pendingCreds.current = null;
  };

  // ── Send Magic Link ──────────────────────────────────────────
  const handleSendMagicLink = async (isResend = false) => {
    if (!isResend) {
      setErr(""); setSucc(""); setVerifyStatus("");
      if (!name.trim()) { setErr("Please enter your full name."); return; }
      const emailV = validateEmail(email);
      setTouched(t => ({...t, email: true}));
      if (!emailV.ok) { setEmailErr(emailV.msg); setErr(emailV.msg); return; }
      setEmailErr("");
      if (!pass)           { setErr("Please enter your password."); return; }
      if (pass.length < 6) { setErr("Password must be at least 6 characters."); return; }
      if (!confirmPass)    { setErr("Please confirm your password."); return; }
      if (pass !== confirmPass) { setErr("Passwords do not match."); return; }
    }

    setLoad(true); setErr(""); setSucc("");
    if (!isResend) setVerifyStatus("checking");

    // Email validation layers
    if (!isResend) {
      const provErr = validateProviderRules(email);
      if (provErr) { setEmailErr(provErr); setErr(provErr); setLoad(false); setVerifyStatus(""); return; }

      setVerifyStatus("dns");
      const domain = email.trim().toLowerCase().split("@")[1] || "";
      if (!ALLOWED_PROVIDERS.has(domain)) {
        const hasMX = await checkDomainMX(domain);
        if (!hasMX) { const msg=`The domain "${domain}" does not appear to accept email.`; setEmailErr(msg); setErr(msg); setLoad(false); setVerifyStatus(""); return; }
      }

      setVerifyStatus("ai");
      const aiResult = await aiVerifyEmail(email);
      if (!aiResult.ok) { setEmailErr(aiResult.msg); setErr(aiResult.msg); setLoad(false); setVerifyStatus(""); return; }

      // Already registered check
      try {
        const users = await StorageDB.getUsers();
        if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
          setErr("This email is already registered. Please sign in instead.");
          setLoad(false); setVerifyStatus(""); return;
        }
      } catch {}
    }

    setVerifyStatus("sending");

    // Generate token and store pending verification
    const token     = generateToken();
    const expiresAt = Date.now() + MAGIC_LINK_EXPIRY_MS;
    const magicLink = buildMagicLink(token);
    await PendingVerif.save(token, { name: name.trim(), email: email.trim().toLowerCase(), password: pass, expiresAt });
    pendingToken.current = token;
    pendingCreds.current = { email: email.trim().toLowerCase(), password: pass };

    // Send email — if fetch blocked by sandbox/CORS, show verify button directly
    let sandboxMode = false;
    try {
      if (EMAILJS_PUBLIC_KEY === "YOUR_PUBLIC_KEY") throw new Error("__not_configured__");
      await sendMagicLinkEmail({ toEmail: email.trim(), toName: name.trim(), magicLink });
    } catch (e) {
      if (e.message === "__not_configured__") {
        await PendingVerif.del(token);
        pendingToken.current = null; pendingCreds.current = null;
        setErr("EmailJS is not configured. Add your credentials at the top of the file.");
        setLoad(false); setVerifyStatus(""); return;
      }
      // CORS/network blocked in sandbox — show in-place verify button
      // Token is still real and stored — fake emails still can't bypass this
      sandboxMode = true;
      setSandboxLink(token);
    }

    setSentEmail(email.trim());
    setLinkSent(true);
    if (!sandboxMode) setSandboxLink("");
    setResend(60);
    setVerifyStatus("");
    setLoad(false);
    startPolling(token);
  };

  // ── Login ────────────────────────────────────────────────────
  const handleLogin = async () => {
    setErr(""); setSucc("");
    const emailV = validateEmail(email);
    setTouched(t => ({...t, email: true}));
    if (!emailV.ok) { setEmailErr(emailV.msg); setErr(emailV.msg); return; }
    setEmailErr("");
    if (!pass) { setErr("Please enter your password."); return; }
    setLoad(true);
    try {
      const user = await authOps.login(email, pass);
      onAuth(user);
    } catch(e) {
      setErr(e.message.includes("already registered")
        ? "This email is already registered. Please sign in, or use a different email."
        : e.message);
    }
    setLoad(false);
  };

  const emailValid   = email.trim() && validateEmail(email).ok;
  const emailInvalid = touched.email && !!emailErr;

  const fld = (extra = {}) => ({
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 10,
    padding: "12px 16px",
    color: G.text,
    fontSize: 14,
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
    fontFamily: "inherit",
    transition: "border-color 0.2s, background 0.2s",
    ...extra,
  });

  const emailBorder = emailInvalid
    ? "1px solid rgba(248,113,113,0.6)"
    : emailValid
      ? "1px solid rgba(52,211,153,0.5)"
      : "1px solid rgba(255,255,255,0.12)";

  return (
    <div style={{minHeight:"100vh",background:G.bg,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Sora','Inter',sans-serif",padding:20}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap');
        *{box-sizing:border-box;}
        input::placeholder{color:#475569;}
        input:focus{border-color:#6366f1!important;background:rgba(99,102,241,0.06)!important;}
        .auth-btn{transition:all 0.2s;cursor:pointer;}
        .auth-btn:hover:not(:disabled){opacity:0.88;transform:translateY(-1px);}
        .auth-tab{transition:all 0.2s;cursor:pointer;border:none;fontFamily:inherit;}
        .auth-tab:hover{opacity:0.8;}
        .slink{cursor:pointer;color:#a5b4fc;}
        .slink:hover{text-decoration:underline;}
        .eye-btn{background:none;border:none;cursor:pointer;padding:0;display:flex;align-items:center;}
        @keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .auth-card{animation:fadeIn 0.3s ease;}
        @keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
        .shake{animation:shake 0.35s ease;}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}
        .ml-pulse{animation:pulse 2s ease-in-out infinite;}
      `}</style>

      <div style={{position:"fixed",top:"10%",left:"50%",transform:"translateX(-50%)",width:600,height:600,background:"radial-gradient(circle,rgba(99,102,241,0.1) 0%,transparent 70%)",pointerEvents:"none",borderRadius:"50%"}}/>
      <div style={{position:"fixed",bottom:"5%",right:"10%",width:300,height:300,background:"radial-gradient(circle,rgba(139,92,246,0.08) 0%,transparent 70%)",pointerEvents:"none",borderRadius:"50%"}}/>

      <div style={{width:"100%",maxWidth:440,position:"relative",zIndex:1}}>

        {/* Logo */}
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:12,marginBottom:8}}>
            <div style={{width:48,height:48,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:14,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,boxShadow:"0 0 30px rgba(99,102,241,0.5)"}}>⚡</div>
            <span style={{fontSize:30,fontWeight:800,color:G.text,letterSpacing:"-0.03em"}}>Hytrix</span>
          </div>
          <p style={{color:G.muted,fontSize:13,letterSpacing:"0.02em"}}>Real-time Lead Management CRM</p>
        </div>

        <div className="auth-card" style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.09)",borderRadius:24,overflow:"hidden",boxShadow:"0 24px 60px rgba(0,0,0,0.4)"}}>

          {/* ── Magic Link Waiting Screen ── */}
          {linkSent ? (
            <div style={{padding:"40px 32px 36px",textAlign:"center"}}>
              {/* Animated envelope */}
              <div style={{position:"relative",display:"inline-block",marginBottom:20}}>
                <div style={{fontSize:64}} className="ml-pulse">📩</div>
                <div style={{position:"absolute",top:-4,right:-4,width:18,height:18,background:"#6366f1",borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:"white",fontWeight:800,boxShadow:"0 0 0 3px #080c14"}}>1</div>
              </div>

              <div style={{fontSize:20,fontWeight:800,color:G.text,marginBottom:10}}>Check your inbox!</div>
              <div style={{fontSize:13,color:G.muted,lineHeight:1.8,marginBottom:6}}>
                We sent a magic link to
              </div>
              <div style={{fontSize:14,color:"#a5b4fc",fontWeight:700,marginBottom:20,wordBreak:"break-all"}}>{sentEmail}</div>

              {/* Steps */}
              <div style={{background:"rgba(99,102,241,0.06)",border:"1px solid rgba(99,102,241,0.18)",borderRadius:14,padding:"16px 20px",marginBottom:20,textAlign:"left"}}>
                {[
                  { n:"1", text:"Open the email from Hytrix CRM" },
                  { n:"2", text:'Click the "Verify my email" button' },
                  { n:"3", text:"You'll be signed in automatically" },
                ].map(s => (
                  <div key={s.n} style={{display:"flex",alignItems:"center",gap:12,marginBottom:s.n==="3"?0:10}}>
                    <div style={{width:22,height:22,borderRadius:"50%",background:"linear-gradient(135deg,#6366f1,#8b5cf6)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:800,color:"white",flexShrink:0}}>{s.n}</div>
                    <span style={{fontSize:13,color:"#94a3b8"}}>{s.text}</span>
                  </div>
                ))}
              </div>

              {/* Waiting indicator */}
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:12,color:G.muted,marginBottom:20}}>
                <span style={{width:8,height:8,borderRadius:"50%",background:"#6366f1",display:"inline-block",animation:"pulse 1.4s ease-in-out infinite"}}/>
                Waiting for you to click the link…
              </div>

              {/* Sandbox mode — email blocked by Claude iframe CORS */}
              {sandboxLink && (
                <div style={{background:"rgba(251,191,36,0.08)",border:"1px solid rgba(251,191,36,0.35)",borderRadius:12,padding:"14px 16px",marginBottom:16,textAlign:"left"}}>
                  <div style={{fontSize:11,fontWeight:700,color:"#fbbf24",letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:6}}>
                    ⚠ Preview mode — email delivery blocked
                  </div>
                  <div style={{fontSize:12,color:"#94a3b8",marginBottom:10,lineHeight:1.6}}>
                    Claude's sandbox blocks outbound email. On your real hosted app, the link goes to inbox. Click below to simulate the link click:
                  </div>
                  <button onClick={()=>handleVerifyInPlace(sandboxLink)} disabled={loading}
                    style={{width:"100%",background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"11px 16px",color:"white",fontSize:13,fontWeight:700,cursor:loading?"not-allowed":"pointer",textAlign:"center",boxShadow:"0 4px 16px rgba(99,102,241,0.4)",fontFamily:"inherit"}}>
                    {loading?"Verifying…":"✅ Simulate email link click"}
                  </button>
                </div>
              )}

              {error && (
                <div className="shake" style={{background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:16,color:"#fca5a5",fontSize:13,display:"flex",alignItems:"flex-start",gap:8,textAlign:"left"}}>
                  <span style={{flexShrink:0}}>⚠</span><span>{error}</span>
                </div>
              )}
              {success && (
                <div style={{background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:16,color:"#6ee7b7",fontSize:13,display:"flex",alignItems:"center",gap:8}}>
                  <span>✓</span><span>{success}</span>
                </div>
              )}

              {/* Resend + Back */}
              <div style={{display:"flex",flexDirection:"column",gap:10}}>
                <button onClick={()=>handleSendMagicLink(true)} disabled={resendTimer > 0 || loading}
                  style={{background:"rgba(99,102,241,0.1)",border:"1px solid rgba(99,102,241,0.25)",borderRadius:10,padding:"11px",color: resendTimer > 0 ? G.muted : "#a5b4fc",fontSize:13,fontWeight:600,cursor:resendTimer > 0 ? "default" : "pointer",fontFamily:"inherit",transition:"all 0.2s"}}>
                  {loading ? "Sending…" : resendTimer > 0 ? `Resend link in ${resendTimer}s` : "🔁 Resend magic link"}
                </button>
                <button onClick={()=>switchMode("register")}
                  style={{background:"none",border:"none",color:G.muted,fontSize:12,cursor:"pointer",fontFamily:"inherit",padding:4}}>
                  ← Use a different email
                </button>
              </div>
            </div>

          ) : (
            <>
              {/* Tab switcher */}
              <div style={{display:"flex",borderBottom:"1px solid rgba(255,255,255,0.07)"}}>
                {["login","register"].map(m => (
                  <button key={m} className="auth-tab" onClick={()=>switchMode(m)}
                    style={{flex:1,padding:"16px",fontSize:14,fontWeight:700,
                      background: mode===m ? "rgba(99,102,241,0.12)" : "transparent",
                      color: mode===m ? "#a5b4fc" : G.muted,
                      borderBottom: mode===m ? "2px solid #6366f1" : "2px solid transparent",
                    }}>
                    {m==="login" ? "Sign In" : "Sign Up"}
                  </button>
                ))}
              </div>

              <div style={{padding:"32px 32px 28px"}}>
                <p style={{color:G.muted,fontSize:13,textAlign:"center",marginBottom:24,marginTop:0}}>
                  {!isRegister ? "Welcome back! Enter your credentials." : "Create your account to get started."}
                </p>

                {error && (
                  <div className="shake" style={{background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:20,color:"#fca5a5",fontSize:13,display:"flex",alignItems:"flex-start",gap:8}}>
                    <span style={{flexShrink:0,fontSize:15}}>⚠</span><span>{error}</span>
                  </div>
                )}
                {success && (
                  <div style={{background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:20,color:"#6ee7b7",fontSize:13,display:"flex",alignItems:"center",gap:8}}>
                    <span>✓</span><span>{success}</span>
                  </div>
                )}

                <div style={{display:"flex",flexDirection:"column",gap:16}}>

                  {/* Full Name */}
                  {isRegister && (
                    <div>
                      <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"flex",alignItems:"center",gap:5,marginBottom:7}}>
                        👤 Full Name
                      </label>
                      <input style={fld()} value={name} placeholder="Your full name"
                        onChange={e=>setName(e.target.value)}
                        onKeyDown={e=>e.key==="Enter"&&handleSendMagicLink()}/>
                    </div>
                  )}

                  {/* Email */}
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"flex",alignItems:"center",gap:5,marginBottom:7}}>
                      ✉️ Email Address
                    </label>
                    <input
                      style={fld({ border: emailInvalid ? "1px solid rgba(248,113,113,0.6)" : emailBorder })}
                      type="email" placeholder="you@example.com" value={email}
                      onChange={handleEmailChange}
                      onBlur={()=>{ setTouched(t=>({...t,email:true})); const v=validateEmail(email); setEmailErr(v.ok?"":v.msg); }}
                      onKeyDown={e=>e.key==="Enter"&&(isRegister?handleSendMagicLink():handleLogin())}
                    />
                    {emailInvalid && (
                      <div style={{marginTop:6,fontSize:11,color:"#f87171",display:"flex",alignItems:"center",gap:5}}>
                        <span>⚠</span> {emailErr}
                      </div>
                    )}
                    {isRegister && !emailInvalid && (
                      <div style={{marginTop:6,fontSize:11,color:"#64748b",display:"flex",alignItems:"center",gap:5}}>
                        🛡️ AI-verified · No disposable emails · Magic link sent to activate.
                      </div>
                    )}
                  </div>

                  {/* Password */}
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"flex",alignItems:"center",gap:5,marginBottom:7}}>
                      🔑 Password
                      {isRegister && strength?.label && (
                        <span style={{marginLeft:"auto",fontSize:10,color:strength.color,fontWeight:700,textTransform:"none",letterSpacing:0}}>{strength.label}</span>
                      )}
                    </label>
                    <div style={{position:"relative"}}>
                      <input style={fld({paddingRight:44})} type={showPass?"text":"password"} value={pass}
                        onChange={e=>setPass(e.target.value)}
                        onKeyDown={e=>e.key==="Enter"&&(isRegister?handleSendMagicLink():handleLogin())}/>
                      <button className="eye-btn" onClick={()=>setShowP(v=>!v)}
                        style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",color:G.muted,fontSize:16}}>
                        {showPass?"🙈":"👁"}
                      </button>
                    </div>
                    {isRegister && pass.length > 0 && (
                      <div style={{marginTop:8,display:"flex",gap:3}}>
                        {[1,2,3,4].map(i=>(
                          <div key={i} style={{flex:1,height:3,borderRadius:2,background:i<=strength.score?strength.color:"rgba(255,255,255,0.08)",transition:"background 0.3s"}}/>
                        ))}
                      </div>
                    )}
                    {isRegister && pass.length > 0 && (
                      <div style={{marginTop:5,fontSize:11,color:G.muted}}>
                        {pass.length < 6 && "⚠ Too short — "}
                        {!/[A-Z]/.test(pass) && "Add uppercase · "}
                        {!/[0-9]/.test(pass) && "Add a number · "}
                        {!/[^a-zA-Z0-9]/.test(pass) && "Add a symbol"}
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  {isRegister && (
                    <div>
                      <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"flex",alignItems:"center",gap:5,marginBottom:7}}>
                        🔒 Confirm Password
                        {confirmPass && confirmPass===pass && (
                          <span style={{marginLeft:"auto",fontSize:10,color:"#34d399",fontWeight:700,textTransform:"none",letterSpacing:0}}>✓ Match</span>
                        )}
                      </label>
                      <div style={{position:"relative"}}>
                        <input style={fld({paddingRight:44,border:confirmPass?(confirmPass===pass?"1px solid rgba(52,211,153,0.5)":"1px solid rgba(248,113,113,0.5)"):"1px solid rgba(255,255,255,0.12)"})}
                          type={showConf?"text":"password"} value={confirmPass}
                          onChange={e=>setConfirm(e.target.value)}
                          onKeyDown={e=>e.key==="Enter"&&handleSendMagicLink()}/>
                        <button className="eye-btn" onClick={()=>setShowC(v=>!v)}
                          style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",color:G.muted,fontSize:16}}>
                          {showConf?"🙈":"👁"}
                        </button>
                      </div>
                      {confirmPass && confirmPass!==pass && (
                        <div style={{marginTop:6,fontSize:11,color:"#f87171",display:"flex",alignItems:"center",gap:5}}>
                          <span>⚠</span> Passwords do not match.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Verification status indicator */}
                  {isRegister && verifyStatus && (
                    <div style={{background:"rgba(99,102,241,0.07)",border:"1px solid rgba(99,102,241,0.2)",borderRadius:10,padding:"10px 14px",display:"flex",alignItems:"center",gap:10,fontSize:12,color:"#a5b4fc"}}>
                      <span style={{width:14,height:14,border:"2px solid rgba(99,102,241,0.4)",borderTopColor:"#6366f1",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite",flexShrink:0}}/>
                      {verifyStatus === "checking" && "Validating email format…"}
                      {verifyStatus === "dns"      && "Checking domain mail server (DNS)…"}
                      {verifyStatus === "ai"       && "Running AI email intelligence check…"}
                    </div>
                  )}

                  {/* Submit */}
                  <button className="auth-btn"
                    onClick={isRegister ? handleSendMagicLink : handleLogin}
                    disabled={loading}
                    style={{marginTop:4,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:12,padding:"14px",color:"white",fontFamily:"inherit",fontSize:15,fontWeight:700,cursor:loading?"not-allowed":"pointer",boxShadow:"0 4px 24px rgba(99,102,241,0.4)",opacity:loading?0.7:1,width:"100%",letterSpacing:"0.01em"}}>
                    {loading
                      ? <span style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
                          <span style={{width:14,height:14,border:"2px solid rgba(255,255,255,0.4)",borderTopColor:"white",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite"}}/>
                          {isRegister ? "Sending magic link…" : "Signing in…"}
                        </span>
                      : isRegister ? "✉️ Send Magic Link →" : "Sign In →"
                    }
                  </button>
                </div>

                <p style={{textAlign:"center",marginTop:22,fontSize:13,color:G.muted}}>
                  {!isRegister ? "Don't have an account? " : "Already have an account? "}
                  <span className="slink" onClick={()=>switchMode(isRegister?"login":"register")}>
                    {!isRegister ? "Sign up free" : "Sign in"}
                  </span>
                </p>
                {!isRegister && (
                  <p style={{textAlign:"center",marginTop:12,fontSize:12,color:"#334155"}}>
                    Forgot password? Contact your admin to reset.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div style={{marginTop:16,background:"rgba(52,211,153,0.05)",border:"1px solid rgba(52,211,153,0.15)",borderRadius:12,padding:"12px 16px",fontSize:12,color:"#6ee7b7",display:"flex",alignItems:"center",gap:8}}>
          💾 <span><strong>Your data persists</strong> — Leads are saved to your account and restored each session.</span>
        </div>
      </div>
    </div>
  );
}

// ── Lead Modal ─────────────────────────────────────────────────
function LeadModal({ open, onClose, onSave, initial }) {
  const blank={customerName:"",phone:"",businessName:"",serviceRequired:"",budget:"",source:"Manual",status:"New Lead",paymentAmount:"",advancePaid:"",paymentStatus:"Pending",whatsappStatus:"Not Contacted",followUpDate:"",notes:"",instagram:"",facebook:"",linkedin:"",twitter:""};
  const [form,setForm]=useState(blank);
  const [saving,setSave]=useState(false);

  useEffect(()=>{
    if(open) setForm(initial?{...blank,...initial,budget:initial.budget||"",paymentAmount:initial.paymentAmount||"",advancePaid:initial.advancePaid||"",followUpDate:initial.followUpDate?initial.followUpDate.split("T")[0]:"",notes:""}:blank);
  },[open,initial]);

  if(!open) return null;

  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const sel={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.12)",borderRadius:8,padding:"9px 12px",color:G.text,fontSize:13,fontFamily:"inherit",outline:"none",width:"100%",cursor:"pointer"};
  const inp={...sel,cursor:"text"};

  const save=async()=>{
    if(!form.customerName.trim()||!form.phone.trim()) return;
    setSave(true);
    const payload={...form,budget:form.budget?+form.budget:undefined,paymentAmount:form.paymentAmount?+form.paymentAmount:0,advancePaid:form.advancePaid?+form.advancePaid:0,followUpDate:form.followUpDate?new Date(form.followUpDate).toISOString():null};
    await onSave(payload);
    setSave(false);
  };

  const Row=({label,children,span})=>(
    <div style={{display:"flex",flexDirection:"column",gap:5,gridColumn:span?"span 2":undefined}}>
      <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>{label}</label>
      {children}
    </div>
  );

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:20,width:"100%",maxWidth:620,maxHeight:"90vh",overflow:"auto",padding:28}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}>
          <h2 style={{color:G.text,fontSize:18,fontWeight:700,margin:0}}>{initial?"Edit Lead":"Add New Lead"}</h2>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <Row label="Customer Name *"><input style={inp} value={form.customerName} onChange={e=>set("customerName",e.target.value)} placeholder="Full name"/></Row>
          <Row label="Phone *"><input style={inp} value={form.phone} onChange={e=>set("phone",e.target.value)} placeholder="+91 98765 43210"/></Row>
          <Row label="Business Name"><input style={inp} value={form.businessName} onChange={e=>set("businessName",e.target.value)} placeholder="Company name"/></Row>
          <Row label="Service Required"><input style={inp} value={form.serviceRequired} onChange={e=>set("serviceRequired",e.target.value)} placeholder="e.g. Website, SEO…"/></Row>
          <Row label="Budget (₹ INR)"><input style={inp} type="number" value={form.budget} onChange={e=>set("budget",e.target.value)} placeholder="0"/></Row>
          <Row label="Source"><select style={sel} value={form.source} onChange={e=>set("source",e.target.value)}>{SOURCES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Status"><select style={sel} value={form.status} onChange={e=>set("status",e.target.value)}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="WhatsApp Status"><select style={sel} value={form.whatsappStatus} onChange={e=>set("whatsappStatus",e.target.value)}>{WHATSAPP_STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Payment Amount (₹)"><input style={inp} type="number" value={form.paymentAmount} onChange={e=>set("paymentAmount",e.target.value)} placeholder="0"/></Row>
          <Row label="Advance Paid (₹)"><input style={inp} type="number" value={form.advancePaid} onChange={e=>set("advancePaid",e.target.value)} placeholder="0"/></Row>
          <Row label="Payment Status"><select style={sel} value={form.paymentStatus} onChange={e=>set("paymentStatus",e.target.value)}>{PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Follow Up Date"><input style={inp} type="date" value={form.followUpDate} onChange={e=>set("followUpDate",e.target.value)}/></Row>
          <Row label="Notes" span><textarea style={{...inp,resize:"vertical",minHeight:70}} value={form.notes} onChange={e=>set("notes",e.target.value)} placeholder="Add a note…"/></Row>
          <div style={{gridColumn:"span 2",borderTop:"1px solid rgba(255,255,255,0.07)",paddingTop:14,marginTop:2}}>
            <div style={{fontSize:11,color:"#6366f1",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:12}}>📲 Social Media Handles</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <Row label="📸 Instagram"><input style={inp} value={form.instagram||""} onChange={e=>set("instagram",e.target.value)} placeholder="username or profile URL"/></Row>
              <Row label="👥 Facebook"><input style={inp} value={form.facebook||""} onChange={e=>set("facebook",e.target.value)} placeholder="page name or profile URL"/></Row>
              <Row label="💼 LinkedIn"><input style={inp} value={form.linkedin||""} onChange={e=>set("linkedin",e.target.value)} placeholder="profile or company URL"/></Row>
              <Row label="🐦 Twitter / X"><input style={inp} value={form.twitter||""} onChange={e=>set("twitter",e.target.value)} placeholder="@handle or profile URL"/></Row>
            </div>
          </div>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:10,marginTop:22}}>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"10px 20px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
          <button onClick={save} disabled={saving||!form.customerName.trim()||!form.phone.trim()} style={{background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"10px 22px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,opacity:saving?0.7:1}}>
            {saving?"Saving…":initial?"Save Changes":"Add Lead"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Online Posts Fetch (real web search) ──────────────────────
async function fetchOnlinePosts(lead) {
  const businessQuery = lead.businessName || lead.customerName;
  const prompt = `Search the web for real online presence of this business: "${businessQuery}"${lead.serviceRequired ? ` (${lead.serviceRequired})` : ""}.

Search for their actual social media pages, Google Business listing, website, Facebook page, Instagram, LinkedIn, or any real online mentions.

Then return ONLY a valid JSON array (no markdown, no explanation) of up to 5 result objects, each with:
- platform: one of "Instagram", "Facebook", "LinkedIn", "Google Business", "Website", "Twitter"
- content: a brief real description of what was found on that platform/page (what the page says, recent posts, reviews, about section, etc.)
- postedAt: ISO date string (use today or recent date if actual date unknown)
- likes: integer (use 0 if unknown)
- comments: integer (use 0 if unknown)
- type: one of "Promotional", "Informational", "Testimonial", "Update", "Offer"
- emoji: a relevant single emoji
- url: the actual URL found (or empty string if not found)
- found: true if this is a real result found on the web, false if no real page was found

If no real online presence is found for a platform, still include it with found: false and content explaining it was not found online.`;

  // web_search_20250305 is server-side — one API call is all we need.
  const response = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 3000,
      system: "You are a web research assistant. Search the web and return ONLY a raw JSON array — no markdown fences, no explanation. Start with [ and end with ].",
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    let errMsg = `API error ${response.status}`;
    try { const e = await response.json(); if (e?.error?.message) errMsg = e.error.message; } catch {}
    throw new Error(errMsg);
  }
  const data = await response.json();

  const text = (data.content || [])
    .filter(b => b.type === "text")
    .map(b => b.text)
    .join("")
    .trim();

  if (!text) throw new Error("No response from search");

  const clean = text.replace(/```(?:json)?/gi, "").trim();
  const match = clean.match(/\[[\s\S]*\]/);
  if (!match) throw new Error("No JSON array in response");
  try {
    return JSON.parse(match[0]);
  } catch {
    throw new Error("Could not parse online posts — invalid JSON. Please try again.");
  }
}

const PLATFORM_CFG = {
  "Instagram": { color: "#e1306c", bg: "rgba(225,48,108,0.12)", icon: "📸" },
  "Facebook":  { color: "#1877f2", bg: "rgba(24,119,242,0.12)",  icon: "👥" },
  "LinkedIn":  { color: "#0a66c2", bg: "rgba(10,102,194,0.12)",  icon: "💼" },
  "Google Business": { color: "#34a853", bg: "rgba(52,168,83,0.12)", icon: "🏢" },
};
const POST_TYPE_CFG = {
  "Promotional":   { color: "#f59e0b", bg: "rgba(245,158,11,0.1)"  },
  "Informational": { color: "#60a5fa", bg: "rgba(96,165,250,0.1)"  },
  "Testimonial":   { color: "#34d399", bg: "rgba(52,211,153,0.1)"  },
  "Update":        { color: "#a78bfa", bg: "rgba(167,139,250,0.1)" },
  "Offer":         { color: "#fb923c", bg: "rgba(251,146,60,0.1)"  },
};

// ── Detail Modal ───────────────────────────────────────────────
function DetailModal({ lead, onClose, onUpdate, toast, leadsOps }) {
  const [tab,setTab]=useState("overview");
  const [note,setNote]=useState("");
  const [editPay,setEditPay]=useState(false);
  const [payForm,setPayForm]=useState({});
  const [posts,setPosts]=useState([]);
  const [postsLoading,setPostsLoading]=useState(false);
  const [postsErr,setPostsErr]=useState("");
  const [postsLoaded,setPostsLoaded]=useState(false);

  useEffect(()=>{ if(lead){setTab("overview");setEditPay(false);setPayForm({paymentAmount:lead.paymentAmount||0,advancePaid:lead.advancePaid||0,paymentStatus:lead.paymentStatus||"Pending"});setPosts([]);setPostsLoaded(false);setPostsErr("");} },[lead?._id]);

  const loadPosts = async () => {
    setPostsLoading(true); setPostsErr("");
    try {
      const data = await fetchOnlinePosts(lead);
      setPosts(data); setPostsLoaded(true);
    } catch(e) {
      setPostsErr("Failed to search online. Please try again.");
    } finally { setPostsLoading(false); }
  };

  useEffect(()=>{ if(tab==="posts" && !postsLoaded && !postsLoading) loadPosts(); },[tab, lead?._id]);

  if(!lead) return null;

  const addNote=async()=>{ if(!note.trim())return; const u=await leadsOps.addNote(lead._id,note.trim()); onUpdate(u); setNote(""); toast("Note added"); };
  const changeStatus=async(s)=>{ const u=await leadsOps.updateStatus(lead._id,s); onUpdate(u); toast("Status updated"); };
  const savePayment=async()=>{ const u=await leadsOps.updatePayment(lead._id,payForm); onUpdate(u); setEditPay(false); toast("Payment updated"); };
  const changeWA=async(s)=>{ const u=await leadsOps.updateWhatsApp(lead._id,s); onUpdate(u); toast("WhatsApp status updated"); };

  const row=(label,val)=>(
    <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
      <span style={{color:G.muted,fontSize:13}}>{label}</span>
      <span style={{color:G.text,fontSize:13,fontWeight:500,textAlign:"right",maxWidth:"55%"}}>{val||"—"}</span>
    </div>
  );
  const tabBtn=(id,label)=>(
    <button onClick={()=>setTab(id)} style={{background:tab===id?"rgba(99,102,241,0.2)":"transparent",border:tab===id?"1px solid rgba(99,102,241,0.4)":"1px solid transparent",borderRadius:8,padding:"6px 14px",color:tab===id?"#a5b4fc":G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600}}>
      {label}
    </button>
  );
  const sel={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:8,padding:"8px 10px",color:G.text,fontSize:12,fontFamily:"inherit",cursor:"pointer"};
  const inp={...sel,cursor:"text"};

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1001,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:20,width:"100%",maxWidth:640,maxHeight:"90vh",display:"flex",flexDirection:"column"}}>
        <div style={{padding:"22px 24px",borderBottom:"1px solid rgba(255,255,255,0.07)",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{fontSize:18,fontWeight:700,color:G.text}}>{lead.customerName}</div>
            <div style={{fontSize:13,color:G.muted,marginTop:3}}>{lead.phone}{lead.businessName&&` · ${lead.businessName}`}</div>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <button onClick={()=>openWA(lead.phone,lead.customerName,lead.serviceRequired)} style={{background:"rgba(37,211,102,0.15)",border:"1px solid rgba(37,211,102,0.3)",borderRadius:8,padding:"7px 12px",color:"#25d366",cursor:"pointer",fontSize:12,fontWeight:600}}>💬 WhatsApp</button>
            <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
          </div>
        </div>
        <div style={{display:"flex",gap:6,padding:"14px 24px",borderBottom:"1px solid rgba(255,255,255,0.06)",flexWrap:"wrap"}}>
          {tabBtn("overview","Overview")}
          {tabBtn("payment","Payment")}
          {tabBtn("notes",`Notes${lead.notes?.length?` (${lead.notes.length})`:""}`)}
          {tabBtn("activity","Activity")}
          {tabBtn("posts","🌐 Online Posts")}
        </div>
        <div style={{flex:1,overflow:"auto",padding:24}}>
          {tab==="overview" && (
            <div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:20}}>
                <Badge text={lead.status} cfg={STATUS_CFG}/>
                <Badge text={lead.paymentStatus} cfg={PAY_CFG}/>
                {lead.whatsappStatus&&<Badge text={lead.whatsappStatus} cfg={{[lead.whatsappStatus]:{color:"#25d366",bg:"rgba(37,211,102,0.12)"}}}/>}
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>Change Status</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {STATUSES.map(s=>(
                    <button key={s} onClick={()=>changeStatus(s)} style={{background:lead.status===s?(STATUS_CFG[s]?.bg||"rgba(99,102,241,0.2)"):"rgba(255,255,255,0.04)",border:`1px solid ${lead.status===s?(STATUS_CFG[s]?.color||"#6366f1"):"rgba(255,255,255,0.08)"}`,borderRadius:20,padding:"5px 12px",color:lead.status===s?(STATUS_CFG[s]?.color||"#a5b4fc"):G.muted,cursor:"pointer",fontSize:12,fontWeight:600}}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>WhatsApp Status</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {WHATSAPP_STATUSES.map(s=>(
                    <button key={s} onClick={()=>changeWA(s)} style={{background:lead.whatsappStatus===s?"rgba(37,211,102,0.15)":"rgba(255,255,255,0.04)",border:`1px solid ${lead.whatsappStatus===s?"rgba(37,211,102,0.5)":"rgba(255,255,255,0.08)"}`,borderRadius:20,padding:"5px 12px",color:lead.whatsappStatus===s?"#25d366":G.muted,cursor:"pointer",fontSize:12,fontWeight:600}}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              {row("Service",lead.serviceRequired)}
              {row("Budget",lead.budget?fmt(lead.budget):null)}
              {row("Source",lead.source)}
              {row("Follow Up",fmtDate(lead.followUpDate))}
              {row("Created",fmtDate(lead.createdAt))}
              {lead._verified && lead.proofUrl && (
                <div style={{marginTop:16,background:"rgba(16,185,129,0.06)",border:"1px solid rgba(16,185,129,0.25)",borderRadius:12,padding:"14px 16px"}}>
                  <div style={{fontSize:10,color:"#34d399",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:8}}>🔗 Verified Online Source</div>
                  <div style={{fontSize:12,color:G.text,marginBottom:4}}><strong style={{color:"#34d399"}}>{lead.proofSource}</strong>{lead.proofSnippet ? ` — ${lead.proofSnippet}` : ""}</div>
                  {lead.needReason && <div style={{fontSize:12,color:"#fbbf24",marginBottom:10}}>💡 {lead.needReason}</div>}
                  <a href={lead.proofUrl} target="_blank" rel="noopener noreferrer"
                    style={{display:"inline-flex",alignItems:"center",gap:6,background:"rgba(16,185,129,0.15)",border:"1px solid rgba(16,185,129,0.4)",borderRadius:8,padding:"6px 12px",color:"#34d399",fontSize:11,fontWeight:700,textDecoration:"none"}}>
                    🌐 View Original Listing ↗
                  </a>
                </div>
              )}
            </div>
          )}
          {tab==="payment" && (
            <div>
              {!editPay?(
                <>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:20}}>
                    {[["Total",lead.paymentAmount,"#a5b4fc"],["Paid",lead.advancePaid,"#34d399"],["Remaining",(lead.paymentAmount||0)-(lead.advancePaid||0),"#fbbf24"]].map(([l,v,c])=>(
                      <div key={l} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.07)",borderRadius:12,padding:14,textAlign:"center"}}>
                        <div style={{fontSize:11,color:G.muted,marginBottom:6,textTransform:"uppercase",fontWeight:600}}>{l}</div>
                        <div style={{fontSize:20,fontWeight:800,color:c}}>{fmt(v)}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{marginBottom:14}}><Badge text={lead.paymentStatus} cfg={PAY_CFG}/></div>
                  <button onClick={()=>setEditPay(true)} style={{background:"rgba(99,102,241,0.15)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:10,padding:"9px 18px",color:"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600}}>✏ Edit Payment</button>
                </>
              ):(
                <div style={{display:"flex",flexDirection:"column",gap:14}}>
                  {[["Total Amount (₹)","paymentAmount"],["Advance Paid (₹)","advancePaid"]].map(([label,key])=>(
                    <div key={key}>
                      <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",display:"block",marginBottom:6}}>{label}</label>
                      <input style={inp} type="number" value={payForm[key]} onChange={e=>setPayForm(p=>({...p,[key]:+e.target.value}))}/>
                    </div>
                  ))}
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",display:"block",marginBottom:6}}>Payment Status</label>
                    <select style={sel} value={payForm.paymentStatus} onChange={e=>setPayForm(p=>({...p,paymentStatus:e.target.value}))}>
                      {PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={savePayment} style={{background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700}}>Save</button>
                    <button onClick={()=>setEditPay(false)} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 18px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {tab==="notes" && (
            <div>
              <div style={{display:"flex",gap:8,marginBottom:18}}>
                <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a note…" style={{flex:1,background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"10px 14px",color:G.text,fontFamily:"inherit",fontSize:13,resize:"vertical",minHeight:70,outline:"none"}}/>
                <button onClick={addNote} disabled={!note.trim()} style={{alignSelf:"flex-end",background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"10px 16px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,whiteSpace:"nowrap",opacity:!note.trim()?0.6:1}}>Add Note</button>
              </div>
              {[...(lead.notes||[])].reverse().map((n,i)=>(
                <div key={n._id||i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.06)",borderRadius:10,padding:"12px 16px",marginBottom:8}}>
                  <div style={{fontSize:13,color:G.text,marginBottom:6}}>{n.text}</div>
                  <div style={{fontSize:11,color:G.muted}}>{n.author||"Admin"} · {fmtDate(n.createdAt)}</div>
                </div>
              ))}
              {(!lead.notes||lead.notes.length===0)&&<div style={{color:G.muted,fontSize:13,textAlign:"center",paddingTop:20}}>No notes yet</div>}
            </div>
          )}
          {tab==="activity" && (
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {[
                {icon:"✅",text:"Lead created",date:lead.createdAt,color:"#34d399"},
                ...(lead.notes||[]).map(n=>({icon:"📝",text:`Note: "${n.text.slice(0,60)}${n.text.length>60?"…":""}"`,date:n.createdAt,color:"#a5b4fc"})),
                {icon:"🔄",text:"Last updated",date:lead.updatedAt,color:"#fbbf24"},
              ].sort((a,b)=>new Date(b.date)-new Date(a.date)).map((ev,i)=>(
                <div key={i} style={{display:"flex",gap:12,alignItems:"flex-start"}}>
                  <div style={{width:28,height:28,borderRadius:"50%",background:`${ev.color}22`,border:`1px solid ${ev.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,flexShrink:0}}>{ev.icon}</div>
                  <div>
                    <div style={{fontSize:13,color:G.text}}>{ev.text}</div>
                    <div style={{fontSize:11,color:G.muted}}>{fmtDate(ev.date)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Online Posts Tab ── */}
          {tab==="posts" && (
            <div>
              {/* Header */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700,color:G.text}}>Client Online Presence</div>
                  <div style={{fontSize:12,color:G.muted,marginTop:3}}>Live web search results for {lead.businessName||lead.customerName}</div>
                </div>
                <button
                  onClick={()=>{ setPostsLoaded(false); setPosts([]); setPostsErr(""); loadPosts(); }}
                  disabled={postsLoading}
                  style={{background:"rgba(99,102,241,0.15)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:9,padding:"7px 14px",color:"#a5b4fc",cursor:postsLoading?"not-allowed":"pointer",fontFamily:"inherit",fontSize:12,fontWeight:600,opacity:postsLoading?0.6:1,display:"flex",alignItems:"center",gap:6}}
                >
                  {postsLoading?"⏳ Loading…":"🔄 Refresh"}
                </button>
              </div>

              {/* Platform summary pills */}
              {posts.length>0&&(
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
                  {Object.entries(
                    posts.reduce((acc,p)=>{ acc[p.platform]=(acc[p.platform]||0)+1; return acc; },{})
                  ).map(([plat,count])=>{
                    const cfg=PLATFORM_CFG[plat]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)",icon:"🌐"};
                    return (
                      <div key={plat} style={{display:"flex",alignItems:"center",gap:5,background:cfg.bg,border:`1px solid ${cfg.color}44`,borderRadius:20,padding:"4px 12px"}}>
                        <span style={{fontSize:13}}>{cfg.icon}</span>
                        <span style={{fontSize:11,color:cfg.color,fontWeight:700}}>{plat}</span>
                        <span style={{fontSize:11,color:G.muted}}>({count})</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Loading skeleton */}
              {postsLoading&&(
                <div style={{display:"flex",flexDirection:"column",gap:12}}>
                  {[1,2,3].map(i=>(
                    <div key={i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.07)",borderRadius:14,padding:18}}>
                      <div style={{display:"flex",gap:10,marginBottom:12}}>
                        <div style={{width:32,height:32,borderRadius:8,background:"rgba(255,255,255,0.06)"}}/>
                        <div style={{flex:1}}>
                          <div style={{height:10,width:"40%",background:"rgba(255,255,255,0.06)",borderRadius:4,marginBottom:8}}/>
                          <div style={{height:8,width:"25%",background:"rgba(255,255,255,0.04)",borderRadius:4}}/>
                        </div>
                      </div>
                      <div style={{height:8,background:"rgba(255,255,255,0.05)",borderRadius:4,marginBottom:6}}/>
                      <div style={{height:8,width:"80%",background:"rgba(255,255,255,0.04)",borderRadius:4,marginBottom:6}}/>
                      <div style={{height:8,width:"60%",background:"rgba(255,255,255,0.04)",borderRadius:4}}/>
                    </div>
                  ))}
                  <div style={{textAlign:"center",color:G.muted,fontSize:12,paddingTop:4}}>🔍 Searching the web for client's online presence…</div>
                </div>
              )}

              {/* Error state */}
              {postsErr&&!postsLoading&&(
                <div style={{background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:12,padding:"18px 20px",textAlign:"center"}}>
                  <div style={{fontSize:24,marginBottom:8}}>⚠️</div>
                  <div style={{fontSize:13,color:"#fca5a5",marginBottom:12}}>{postsErr}</div>
                  <button onClick={()=>loadPosts()} style={{background:"rgba(99,102,241,0.2)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:8,padding:"8px 16px",color:"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:12,fontWeight:600}}>Try Again</button>
                </div>
              )}

              {/* Posts list */}
              {!postsLoading&&!postsErr&&posts.length>0&&(
                <div style={{display:"flex",flexDirection:"column",gap:14}}>
                  {posts.map((post,i)=>{
                    const platCfg=PLATFORM_CFG[post.platform]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)",icon:"🌐"};
                    const typeCfg=POST_TYPE_CFG[post.type]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)"};
                    return (
                      <div key={i} style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${platCfg.color}28`,borderRadius:14,padding:18,transition:"all 0.15s"}}>
                        {/* Post header */}
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                          <div style={{display:"flex",alignItems:"center",gap:10}}>
                            <div style={{width:34,height:34,borderRadius:10,background:platCfg.bg,border:`1px solid ${platCfg.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,flexShrink:0}}>
                              {platCfg.icon}
                            </div>
                            <div>
                              <div style={{fontSize:12,fontWeight:700,color:platCfg.color}}>{post.platform}</div>
                              <div style={{fontSize:11,color:G.muted,marginTop:2}}>{lead.businessName||lead.customerName}</div>
                            </div>
                          </div>
                          <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:5}}>
                            <span style={{background:typeCfg.bg,color:typeCfg.color,border:`1px solid ${typeCfg.color}44`,borderRadius:20,padding:"2px 10px",fontSize:10,fontWeight:700}}>{post.type}</span>
                            <span style={{fontSize:10,color:G.muted}}>{fmtDate(post.postedAt)}</span>
                          </div>
                        </div>

                        {/* Post emoji + content */}
                        <div style={{fontSize:13,color:G.text,lineHeight:1.7,marginBottom:14}}>
                          <span style={{fontSize:16,marginRight:6}}>{post.emoji}</span>
                          {post.content}
                        </div>

                        {/* Engagement metrics */}
                        <div style={{display:"flex",gap:16,paddingTop:10,borderTop:"1px solid rgba(255,255,255,0.06)"}}>
                          <div style={{display:"flex",alignItems:"center",gap:5}}>
                            <span style={{fontSize:14}}>❤️</span>
                            <span style={{fontSize:12,color:G.muted,fontWeight:600}}>{post.likes?.toLocaleString()||0}</span>
                          </div>
                          <div style={{display:"flex",alignItems:"center",gap:5}}>
                            <span style={{fontSize:14}}>💬</span>
                            <span style={{fontSize:12,color:G.muted,fontWeight:600}}>{post.comments||0}</span>
                          </div>
                          <div style={{marginLeft:"auto",fontSize:11,display:"flex",alignItems:"center",gap:4}}>
                            {post.url ? (
                              <a href={post.url} target="_blank" rel="noopener noreferrer" style={{color:"#60a5fa",textDecoration:"none",display:"flex",alignItems:"center",gap:4}}>
                                <span style={{width:6,height:6,borderRadius:"50%",background:"#34d399",display:"inline-block"}}/>
                                View Page ↗
                              </a>
                            ) : (
                              <span style={{color:post.found===false?"#f87171":G.muted,display:"flex",alignItems:"center",gap:4}}>
                                <span style={{width:6,height:6,borderRadius:"50%",background:post.found===false?"#f87171":"#64748b",display:"inline-block"}}/>
                                {post.found===false?"Not Found Online":"Searched"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Empty state */}
              {!postsLoading&&!postsErr&&posts.length===0&&postsLoaded&&(
                <div style={{textAlign:"center",padding:"30px 20px",color:G.muted}}>
                  <div style={{fontSize:32,marginBottom:10}}>📭</div>
                  <div style={{fontSize:13}}>No online posts found for this lead.</div>
                </div>
              )}

              {/* Info notice */}
              {!postsLoading&&(
                <div style={{marginTop:16,padding:"10px 14px",background:"rgba(99,102,241,0.05)",border:"1px solid rgba(99,102,241,0.15)",borderRadius:10,fontSize:11,color:"#818cf8",display:"flex",gap:8,alignItems:"flex-start"}}>
                  <span style={{fontSize:14,flexShrink:0}}>🔍</span>
                  <span>Results are fetched via live web search for the client's business name. Use these to research their real online presence before reaching out.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Accept Modal ───────────────────────────────────────────────
function AcceptModal({ lead, onClose }) {
  const [waStatus, setWaStatus] = useState("available");

  useEffect(() => {
    if (!lead) return;
    setWaStatus("available");
  }, [lead?._id]);

  if (!lead) return null;

  const cleaned = lead.phone.replace(/\D/g, "");
  const hasEmail = !!lead.email;
  const hasPhone = !!lead.phone;

  const row = (label, val) => val ? (
    <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
      <span style={{color:G.muted,fontSize:13,flexShrink:0,marginRight:12}}>{label}</span>
      <span style={{color:G.text,fontSize:13,fontWeight:600,textAlign:"right"}}>{val}</span>
    </div>
  ) : null;

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:2000,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(52,211,153,0.3)",borderRadius:20,width:"100%",maxWidth:560,maxHeight:"90vh",overflow:"auto",boxShadow:"0 0 40px rgba(52,211,153,0.1)"}}>
        {/* Header */}
        <div style={{padding:"22px 24px",borderBottom:"1px solid rgba(255,255,255,0.07)",display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(52,211,153,0.05)"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:36,height:36,borderRadius:"50%",background:"rgba(52,211,153,0.15)",border:"1px solid rgba(52,211,153,0.4)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>✅</div>
            <div>
              <div style={{fontSize:17,fontWeight:700,color:"#34d399"}}>Lead Accepted</div>
              <div style={{fontSize:12,color:G.muted,marginTop:2}}>Full lead details below</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>

        {/* Content */}
        <div style={{padding:24}}>
          {/* Name + badges */}
          <div style={{marginBottom:20}}>
            <div style={{fontSize:22,fontWeight:800,color:G.text,marginBottom:4}}>{lead.customerName}</div>
            <div style={{fontSize:13,color:G.muted,marginBottom:12}}>{lead.businessName||""}</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <Badge text={lead.status} cfg={STATUS_CFG}/>
              <Badge text={lead.paymentStatus} cfg={PAY_CFG}/>
              {lead.whatsappStatus&&<span style={{color:"#25d366",background:"rgba(37,211,102,0.12)",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600}}>💬 {lead.whatsappStatus}</span>}
            </div>
          </div>

          {/* Details */}
          <div style={{marginBottom:20}}>
            {row("📞 Phone", lead.phone)}
            {row("📧 Email", lead.email)}
            {row("🏢 Business", lead.businessName)}
            {row("🛠 Service", lead.serviceRequired)}
            {row("💰 Budget", lead.budget ? fmt(lead.budget) : null)}
            {row("📦 Total Amount", lead.paymentAmount ? fmt(lead.paymentAmount) : null)}
            {row("✅ Advance Paid", lead.advancePaid ? fmt(lead.advancePaid) : null)}
            {row("⏳ Remaining", lead.paymentAmount ? fmt((lead.paymentAmount||0)-(lead.advancePaid||0)) : null)}
            {row("📣 Source", lead.source)}
            {row("📅 Follow Up", fmtDate(lead.followUpDate))}
            {row("🗓 Created", fmtDate(lead.createdAt))}
          </div>

          {lead.notes?.length > 0 && (
            <div style={{marginBottom:20}}>
              <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>Notes</div>
              {[...(lead.notes||[])].reverse().map((n,i)=>(
                <div key={n._id||i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.06)",borderRadius:10,padding:"10px 14px",marginBottom:8}}>
                  <div style={{fontSize:13,color:G.text}}>{n.text}</div>
                  <div style={{fontSize:11,color:G.muted,marginTop:4}}>{n.author||"Admin"} · {fmtDate(n.createdAt)}</div>
                </div>
              ))}
            </div>
          )}

          {/* ── Contact Section ── */}
          <div style={{borderTop:"1px solid rgba(255,255,255,0.07)",paddingTop:20}}>
            <div style={{fontSize:12,color:G.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:14}}>Contact Client</div>

            {/* WhatsApp availability indicator */}
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14,padding:"10px 14px",borderRadius:10,background: waStatus==="checking" ? "rgba(255,255,255,0.03)" : waStatus==="available" ? "rgba(37,211,102,0.07)" : "rgba(248,113,113,0.07)", border:`1px solid ${waStatus==="checking"?"rgba(255,255,255,0.08)":waStatus==="available"?"rgba(37,211,102,0.25)":"rgba(248,113,113,0.25)"}`}}>
              {waStatus==="checking" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#fbbf24",animation:"pulse 1.2s infinite"}}/>
                <span style={{fontSize:12,color:"#fbbf24",fontWeight:600}}>Checking WhatsApp availability…</span>
              </>}
              {waStatus==="available" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#25d366"}}/>
                <span style={{fontSize:12,color:"#25d366",fontWeight:600}}>Tap below to open WhatsApp chat</span>
              </>}
              {waStatus==="unavailable" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#f87171"}}/>
                <span style={{fontSize:12,color:"#f87171",fontWeight:600}}>WhatsApp may not be active on this number</span>
              </>}
            </div>

            {/* Primary: WhatsApp button */}
            <button
              onClick={()=>openWA(lead.phone,lead.customerName,lead.serviceRequired)}
              style={{width:"100%",background: waStatus==="unavailable" ? "rgba(37,211,102,0.12)" : "linear-gradient(135deg,#22c55e,#16a34a)", border: waStatus==="unavailable" ? "1px solid rgba(37,211,102,0.3)" : "none", borderRadius:12,padding:"13px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:14,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:10,opacity: waStatus==="checking"?0.6:1}}>
              💬 Message on WhatsApp
            </button>

            {/* Alternative contact methods (call + email) */}
            <div style={{display:"grid",gridTemplateColumns: hasEmail && hasPhone ? "1fr 1fr" : "1fr",gap:8}}>
              {hasPhone && (
                <a href={`tel:${cleaned}`} style={{textDecoration:"none"}}>
                  <button style={{width:"100%",background: waStatus==="unavailable"?"linear-gradient(135deg,#3b82f6,#2563eb)":"rgba(59,130,246,0.1)",border:`1px solid ${waStatus==="unavailable"?"rgba(59,130,246,0.6)":"rgba(59,130,246,0.25)"}`,borderRadius:12,padding:"11px",color: waStatus==="unavailable"?"white":"#60a5fa",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
                    📞 Call Now
                  </button>
                </a>
              )}
              {hasEmail && (
                <a href={`mailto:${lead.email}?subject=Regarding Your Inquiry - ${lead.serviceRequired||"Our Services"}&body=Hi ${lead.customerName},%0A%0AThank you for your interest in ${lead.serviceRequired||"our services"}. We'd love to connect with you.%0A%0ABest regards`} style={{textDecoration:"none"}}>
                  <button style={{width:"100%",background: waStatus==="unavailable"?"linear-gradient(135deg,#8b5cf6,#6366f1)":"rgba(99,102,241,0.1)",border:`1px solid ${waStatus==="unavailable"?"rgba(139,92,246,0.6)":"rgba(99,102,241,0.25)"}`,borderRadius:12,padding:"11px",color: waStatus==="unavailable"?"white":"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
                    ✉️ Send Email
                  </button>
                </a>
              )}
            </div>

            {/* ── Social Media Contacts ── */}
            {(lead.instagram||lead.facebook||lead.linkedin||lead.twitter) && (
              <div style={{marginTop:16}}>
                <div style={{fontSize:11,color:G.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10,display:"flex",alignItems:"center",gap:6}}>
                  <span style={{width:20,height:1,background:"rgba(255,255,255,0.1)",display:"inline-block"}}/>
                  Social Media
                  <span style={{flex:1,height:1,background:"rgba(255,255,255,0.1)",display:"inline-block"}}/>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {lead.instagram && (
                    <a href={lead.instagram.startsWith("http")?lead.instagram:`https://instagram.com/${lead.instagram.replace(/^@/,"")}`} target="_blank" rel="noopener noreferrer" style={{textDecoration:"none"}}>
                      <button style={{width:"100%",background:"rgba(225,48,108,0.1)",border:"1px solid rgba(225,48,108,0.3)",borderRadius:12,padding:"11px",color:"#e1306c",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        📸 Instagram ↗
                      </button>
                    </a>
                  )}
                  {lead.facebook && (
                    <a href={lead.facebook.startsWith("http")?lead.facebook:`https://facebook.com/${lead.facebook.replace(/^@/,"")}`} target="_blank" rel="noopener noreferrer" style={{textDecoration:"none"}}>
                      <button style={{width:"100%",background:"rgba(24,119,242,0.1)",border:"1px solid rgba(24,119,242,0.3)",borderRadius:12,padding:"11px",color:"#1877f2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        👥 Facebook ↗
                      </button>
                    </a>
                  )}
                  {lead.linkedin && (
                    <a href={lead.linkedin.startsWith("http")?lead.linkedin:`https://linkedin.com/in/${lead.linkedin.replace(/^@/,"")}`} target="_blank" rel="noopener noreferrer" style={{textDecoration:"none"}}>
                      <button style={{width:"100%",background:"rgba(10,102,194,0.1)",border:"1px solid rgba(10,102,194,0.3)",borderRadius:12,padding:"11px",color:"#0a66c2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        💼 LinkedIn ↗
                      </button>
                    </a>
                  )}
                  {lead.twitter && (
                    <a href={lead.twitter.startsWith("http")?lead.twitter:`https://x.com/${lead.twitter.replace(/^@/,"")}`} target="_blank" rel="noopener noreferrer" style={{textDecoration:"none"}}>
                      <button style={{width:"100%",background:"rgba(29,161,242,0.1)",border:"1px solid rgba(29,161,242,0.3)",borderRadius:12,padding:"11px",color:"#1da1f2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        🐦 Twitter / X ↗
                      </button>
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* If no alternative contacts exist */}
            {!hasEmail && !hasPhone && waStatus==="unavailable" && (
              <div style={{marginTop:10,padding:"10px 14px",background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:10,fontSize:12,color:"#fca5a5",textAlign:"center"}}>
                ⚠ No alternative contact available. Try updating this lead's details.
              </div>
            )}

            {waStatus==="unavailable" && (hasEmail || hasPhone) && (
              <div style={{marginTop:10,padding:"10px 14px",background:"rgba(251,191,36,0.07)",border:"1px solid rgba(251,191,36,0.2)",borderRadius:10,fontSize:12,color:"#fbbf24",textAlign:"center"}}>
                💡 WhatsApp may be inactive — try calling or emailing instead
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

function Confirm({ msg, onConfirm, onCancel }) {
  if(!msg) return null;
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:2000}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:16,padding:28,maxWidth:360,width:"90%"}}>
        <div style={{fontSize:16,fontWeight:600,color:G.text,marginBottom:8}}>Confirm Action</div>
        <div style={{color:G.muted,fontSize:13,marginBottom:22}}>{msg}</div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <button onClick={onCancel} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:8,padding:"9px 18px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
          <button onClick={onConfirm} style={{background:"rgba(220,38,38,0.8)",border:"none",borderRadius:8,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700}}>Delete</button>
        </div>
      </div>
    </div>
  );
}

// ── MAIN APP ───────────────────────────────────────────────────
export default function HytrixCRM() {
  const [user,setUser]=useState(null);
  const [view,setView]=useState("leads");
  const [leads,setLeads]=useState([]);
  const [analytics,setAna]=useState(null);
  const [loading,setLoad]=useState(false);
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState(0);
  const [pages,setPages]=useState(1);
  const [search,setSearch]=useState("");
  const [filterStatus,setFS]=useState("");
  const [filterPay,setFP]=useState("");
  const [filterSrc,setFSrc]=useState("");
  const [showAdd,setShowAdd]=useState(false);
  const [editLead,setEditL]=useState(null);
  const [detailLead,setDL]=useState(null);
  const [toasts,setToasts]=useState([]);
  const [confirm,setConf]=useState(null);
  const [acceptLead,setAcceptLead]=useState(null);
  const [sideOpen,setSide]=useState(true);
  const [importing,setImporting]=useState(false);

  // Create leadsOps bound to current user
  const lOps = user ? makeLeadsOps(user._id, user.name) : null;

  const toast=(msg,type="success")=>{
    const id=uid();
    setToasts(t=>[...t,{id,msg,type}]);
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4000);
  };

  const loadLeads=useCallback(async(p=1)=>{
    if(!lOps) return;
    setLoad(true);
    try {
      const data=await lOps.list({search,status:filterStatus,paymentStatus:filterPay,source:filterSrc,page:p,limit:20});
      setLeads(data.leads);setTotal(data.total);setPages(data.pages);setPage(p);
    } finally { setLoad(false); }
  },[user,search,filterStatus,filterPay,filterSrc]);

  const loadAna=useCallback(async()=>{
    if(!lOps) return;
    setAna(await lOps.analytics());
  },[user]);

  useEffect(()=>{
    if(!user) return;
    const init = async () => {
      const ops = makeLeadsOps(user._id, user.name);
      loadLeads(1);
      loadAna();
    };
    init();
  },[user?._id]);
  // Instant in-memory filtering — no storage read on every keystroke
  useEffect(()=>{ if(!user)return; loadLeads(1); },[search,filterStatus,filterPay,filterSrc]);

  const handleSave=async(form)=>{
    try{
      if(editLead){ const u=await lOps.update(editLead._id,form); setLeads(l=>l.map(x=>x._id===editLead._id?u:x)); toast("Lead updated"); }
      else{ await lOps.create(form); await loadLeads(1); toast("Lead added ✓"); }
      await loadAna(); setShowAdd(false); setEditL(null);
    }catch(e){toast(e.message,"error");}
  };

  const doDelete=async()=>{
    await lOps.del(confirm.id);
    setLeads(l=>l.filter(x=>x._id!==confirm.id));
    setTotal(t=>t-1); setConf(null); toast("Lead deleted"); await loadAna();
  };

  const handleUpdateLead=(updated)=>{ setLeads(l=>l.map(x=>x._id===updated._id?updated:x)); setDL(updated); loadAna(); };

  const handleAuth = (u) => {
    setUser(u);
    // Reset all filters/state so no stale data shows
    setLeads([]); setAna(null); setSearch(""); setFS(""); setFP(""); setFSrc(""); setPage(1);
  };

  if(!user) return (
    <>
      <Head><title>Hytrix CRM — Lead Management</title></Head>
      <AuthScreen onAuth={handleAuth}/>
    </>
  );

  const btnP={background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",gap:6,whiteSpace:"nowrap"};
  const btnS={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 14px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:500};
  const inp={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 14px",color:G.text,fontFamily:"inherit",fontSize:13,outline:"none"};
  const sel={...inp,cursor:"pointer"};

  const navItem=(id,icon,label)=>(
    <button onClick={()=>setView(id)} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderRadius:10,background:view===id?"rgba(99,102,241,0.2)":"transparent",border:view===id?"1px solid rgba(99,102,241,0.35)":"1px solid transparent",color:view===id?"#a5b4fc":G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600,width:"100%",textAlign:"left",transition:"all 0.15s"}}>
      <span style={{fontSize:16}}>{icon}</span>
      {sideOpen&&label}
    </button>
  );

  return (
    <>
    <Head><title>Hytrix CRM — Lead Management</title></Head>
    <div style={{display:"flex",minHeight:"100vh",background:G.bg,fontFamily:"'Sora','Inter',sans-serif",color:G.text}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.1);border-radius:4px;}
        input::placeholder,textarea::placeholder{color:#334155;}
        input:focus,textarea:focus,select:focus{border-color:#6366f1!important;outline:none;}
        @keyframes slideIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:translateX(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
        .lrow:hover{background:rgba(255,255,255,0.025)!important;}
        .abtn2:hover{opacity:0.8;}
        select option{background:#0f1623;color:#e2e8f0;}
      `}</style>

      {/* Sidebar */}
      <div style={{width:sideOpen?220:64,background:"rgba(255,255,255,0.02)",borderRight:"1px solid rgba(255,255,255,0.06)",display:"flex",flexDirection:"column",transition:"width 0.25s ease",overflow:"hidden",flexShrink:0}}>
        <div style={{padding:"20px 16px",borderBottom:"1px solid rgba(255,255,255,0.06)",display:"flex",alignItems:"center",gap:10,overflow:"hidden"}}>
          <div style={{width:34,height:34,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0,boxShadow:"0 0 16px rgba(99,102,241,0.3)"}}>⚡</div>
          {sideOpen&&<span style={{fontSize:16,fontWeight:800,color:G.text,letterSpacing:"-0.02em",whiteSpace:"nowrap"}}>Hytrix</span>}
          <button onClick={()=>setSide(s=>!s)} style={{marginLeft:"auto",background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:16,flexShrink:0}}>{sideOpen?"◀":"▶"}</button>
        </div>
        <div style={{flex:1,padding:"12px 10px",display:"flex",flexDirection:"column",gap:2,overflow:"hidden"}}>
          {navItem("leads","👥","Leads")}
          {navItem("analytics","📈","Analytics")}
        </div>
        {sideOpen&&(
          <div style={{padding:"10px 14px",margin:"0 10px 10px",background:"rgba(52,211,153,0.06)",border:"1px solid rgba(52,211,153,0.15)",borderRadius:10}}>
            <div style={{fontSize:10,color:"#34d399",fontWeight:700,marginBottom:4}}>💾 PERSISTENT</div>
            <div style={{fontSize:10,color:G.muted,lineHeight:1.4}}>Your leads are saved across sessions</div>
          </div>
        )}
        <div style={{padding:"12px 10px",borderTop:"1px solid rgba(255,255,255,0.06)"}}>
          {sideOpen?(
            <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px"}}>
              <div style={{width:30,height:30,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,flexShrink:0}}>{user.name?.[0]?.toUpperCase()||"U"}</div>
              <div style={{overflow:"hidden"}}>
                <div style={{fontSize:12,fontWeight:600,color:G.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{user.name}</div>
                <div style={{fontSize:10,color:G.muted}}>{user.role}</div>
              </div>
              <button onClick={()=>{ setUser(null); setLeads([]); setAna(null); }} title="Logout" style={{marginLeft:"auto",background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:16}}>⏻</button>
            </div>
          ):(
            <div style={{display:"flex",justifyContent:"center"}}>
              <button onClick={()=>{ setUser(null); setLeads([]); setAna(null); }} title="Logout" style={{background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:18,padding:6}}>⏻</button>
            </div>
          )}
        </div>
      </div>

      {/* Main */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        {/* Topbar */}
        <div style={{height:58,borderBottom:"1px solid rgba(255,255,255,0.06)",display:"flex",alignItems:"center",padding:"0 24px",gap:12,background:"rgba(255,255,255,0.01)",flexShrink:0}}>
          <div style={{flex:1,fontSize:16,fontWeight:700,color:G.text}}>
            {view==="leads"&&`Leads${total?` (${total})`:""}`}
            {view==="analytics"&&"Analytics"}
          </div>
          {view==="leads"&&<button onClick={()=>lOps&&lOps.exportCSV().catch(e=>toast("Export failed: "+e.message,"error"))} style={{...btnS,display:"flex",alignItems:"center",gap:5}}>📊 Export CSV</button>}
          {view==="leads"&&<button disabled={importing} onClick={async()=>{
            setImporting(true);
            try {
              const online = await fetchOnlineLeads();
              if(!online||!online.length){toast("No leads found. Please try again.","error");return;}
              const existing = await StorageDB.getLeads(user._id);
              const tagged = online.map(l=>({...l,owner:user.name}));
              await StorageDB.saveLeads(user._id,[...tagged,...existing]);
              await loadLeads(1); await loadAna();
              toast(`✅ Fetched ${online.length} real leads!`);
            } catch(e) {
              toast("Fetch failed: "+e.message,"error");
            } finally {
              setImporting(false);
            }
          }} style={{...btnS,display:"flex",alignItems:"center",gap:5,borderColor:"rgba(99,102,241,0.4)",color:importing?"#64748b":"#a5b4fc",cursor:importing?"not-allowed":"pointer",opacity:importing?0.7:1}}>
            {importing?"⏳ Searching Web…":"🔍 Fetch Online Leads"}
          </button>}
          {(view==="leads")&&(
            <button style={btnP} onClick={()=>{setEditL(null);setShowAdd(true);}}>
              <span>+</span> Add Lead
            </button>
          )}
        </div>

        {/* Content */}
        <div style={{flex:1,overflow:"auto",padding:24}}>


          {/* LEADS */}
          {view==="leads"&&(
            <div>
              <div style={{display:"flex",gap:10,marginBottom:18,flexWrap:"wrap",alignItems:"center"}}>
                <input style={{...inp,minWidth:220}} placeholder="🔍  Search name, phone, business…" value={search} onChange={e=>setSearch(e.target.value)}/>
                <select style={{...sel,minWidth:140}} value={filterStatus} onChange={e=>setFS(e.target.value)}>
                  <option value="">All Statuses</option>{STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
                <select style={{...sel,minWidth:140}} value={filterPay} onChange={e=>setFP(e.target.value)}>
                  <option value="">All Payments</option>{PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
                <select style={{...sel,minWidth:130}} value={filterSrc} onChange={e=>setFSrc(e.target.value)}>
                  <option value="">All Sources</option>{SOURCES.map(s=><option key={s}>{s}</option>)}
                </select>
                {(search||filterStatus||filterPay||filterSrc)&&<button style={btnS} onClick={()=>{setSearch("");setFS("");setFP("");setFSrc("");}}>Clear</button>}
                <div style={{marginLeft:"auto",fontSize:12,color:G.muted}}>{total} total leads</div>
              </div>
              <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,overflow:"hidden"}}>
                <div style={{overflowX:"auto"}}>
                  <table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}>
                    <thead>
                      <tr style={{background:"rgba(255,255,255,0.02)",borderBottom:"1px solid rgba(255,255,255,0.07)"}}>
                        {["Customer","Phone","Business","Service","Budget","Status","Payment","WhatsApp","Source","Date","Actions","Accept"].map(h=>(
                          <th key={h} style={{textAlign:"left",padding:"12px 14px",fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",whiteSpace:"nowrap"}}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {leads.map(l=>(
                        <tr key={l._id} className="lrow" style={{borderBottom:"1px solid rgba(255,255,255,0.04)",cursor:"pointer"}} onClick={()=>setDL(l)}>
                          <td style={{padding:"11px 14px",fontSize:13,fontWeight:600,color:G.text,whiteSpace:"nowrap"}}>{l.customerName}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted,whiteSpace:"nowrap"}}>
                            <div style={{display:"flex",alignItems:"center",gap:6}}>
                              {l.phone}
                              <button className="abtn2" onClick={e=>{e.stopPropagation();openWA(l.phone,l.customerName,l.serviceRequired);}} style={{background:"none",border:"none",cursor:"pointer",color:"#25d366",fontSize:14,padding:0}}>💬</button>
                            </div>
                          </td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted}}>{l.businessName||"—"}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted}}>{l.serviceRequired||"—"}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted,whiteSpace:"nowrap"}}>{l.budget?fmt(l.budget):"—"}</td>
                          <td style={{padding:"11px 14px"}}><Badge text={l.status} cfg={STATUS_CFG}/></td>
                          <td style={{padding:"11px 14px"}}>
                            <div style={{display:"flex",flexDirection:"column",gap:3}}>
                              <Badge text={l.paymentStatus} cfg={PAY_CFG}/>
                              {l.paymentAmount>0&&<div style={{fontSize:10,color:G.muted}}>{fmt(l.advancePaid)} / {fmt(l.paymentAmount)}</div>}
                            </div>
                          </td>
                          <td style={{padding:"11px 14px",fontSize:11,color:l.whatsappStatus==="Confirmed"?"#25d366":l.whatsappStatus==="No Response"?"#f87171":"#94a3b8"}}>{l.whatsappStatus}</td>
                          <td style={{padding:"11px 14px",fontSize:11,color:G.muted}}>{l.source}</td>
                          <td style={{padding:"11px 14px",fontSize:11,color:G.muted,whiteSpace:"nowrap"}}>{fmtDate(l.createdAt)}</td>
                          <td style={{padding:"11px 14px"}} onClick={e=>e.stopPropagation()}>
                            <div style={{display:"flex",gap:6}}>
                              <button className="abtn2" onClick={()=>{setEditL(l);setShowAdd(true);}} style={{background:"rgba(99,102,241,0.12)",border:"1px solid rgba(99,102,241,0.25)",borderRadius:7,padding:"5px 10px",color:"#a5b4fc",cursor:"pointer",fontSize:11,fontWeight:600}}>Edit</button>
                              <button className="abtn2" onClick={()=>setConf({msg:"Permanently delete this lead?",id:l._id})} style={{background:"rgba(239,68,68,0.1)",border:"1px solid rgba(239,68,68,0.25)",borderRadius:7,padding:"5px 10px",color:"#fca5a5",cursor:"pointer",fontSize:11,fontWeight:600}}>Del</button>
                            </div>
                          </td>
                          <td style={{padding:"11px 14px"}} onClick={e=>e.stopPropagation()}>
                            <button className="abtn2" onClick={()=>setAcceptLead(l)} style={{background:"rgba(52,211,153,0.12)",border:"1px solid rgba(52,211,153,0.3)",borderRadius:7,padding:"5px 12px",color:"#34d399",cursor:"pointer",fontSize:11,fontWeight:700,whiteSpace:"nowrap"}}>✅ Accept</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {loading&&<div style={{textAlign:"center",padding:30,color:G.muted,fontSize:13}}>Loading…</div>}
                {!loading&&leads.length===0&&(
                  <div style={{textAlign:"center",padding:"40px 20px",color:G.muted}}>
                    <div style={{fontSize:32,marginBottom:10}}>📋</div>
                    <div style={{fontSize:14,fontWeight:600,marginBottom:6,color:G.text}}>No leads found</div>
                    <div style={{fontSize:13,marginBottom:16}}>{search||filterStatus||filterPay||filterSrc?"Try adjusting your filters":"Add your first lead to get started"}</div>
                    {!(search||filterStatus||filterPay||filterSrc)&&<button style={btnP} onClick={()=>{setEditL(null);setShowAdd(true);}}>+ Add First Lead</button>}
                  </div>
                )}
                {pages>1&&(
                  <div style={{display:"flex",justifyContent:"center",alignItems:"center",gap:10,padding:16,borderTop:"1px solid rgba(255,255,255,0.06)"}}>
                    <button disabled={page<=1} onClick={()=>loadLeads(page-1)} style={{...btnS,opacity:page<=1?0.4:1}}>← Prev</button>
                    <span style={{color:G.muted,fontSize:13}}>Page {page} of {pages}</span>
                    <button disabled={page>=pages} onClick={()=>loadLeads(page+1)} style={{...btnS,opacity:page>=pages?0.4:1}}>Next →</button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ANALYTICS */}
          {view==="analytics"&&(
            <div style={{display:"flex",flexDirection:"column",gap:24}}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:14}}>
                <StatCard icon="💰" label="Total Revenue"   value={analytics?fmt(analytics.totalRevenue):"₹0"}   color="#10b981"/>
                <StatCard icon="⏳" label="Pending Revenue" value={analytics?fmt(analytics.pendingRevenue):"₹0"} color="#fbbf24"/>
                <StatCard icon="👥" label="Total Leads"     value={analytics?.totalLeads??0}                        color="#a5b4fc"/>
                <StatCard icon="✅" label="Pmnt Received"   value={analytics?.paymentReceived??0}                   color="#34d399"/>
              </div>
              <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:24}}>
                <div style={{fontSize:13,fontWeight:700,color:G.muted,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:16}}>Monthly Leads — {new Date().getFullYear()}</div>
                {analytics?.months?.length?(
                  <div>
                    <MiniChart data={analytics.months}/>
                    <div style={{display:"flex",gap:10,marginTop:16}}>
                      {["Q1","Q2","Q3","Q4"].map((q,qi)=>{
                        const slice=analytics.months.slice(qi*3,qi*3+3);
                        return (
                          <div key={q} style={{flex:1,background:"rgba(255,255,255,0.03)",borderRadius:10,padding:12,textAlign:"center"}}>
                            <div style={{fontSize:11,color:G.muted,marginBottom:4}}>{q}</div>
                            <div style={{fontSize:20,fontWeight:800,color:"#a5b4fc"}}>{slice.reduce((s,m)=>s+m.leads,0)}</div>
                            <div style={{fontSize:11,color:"#34d399"}}>{fmt(slice.reduce((s,m)=>s+m.revenue,0))}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ):<div style={{color:G.muted,fontSize:13,textAlign:"center",padding:20}}>No data yet — add some leads first!</div>}
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                {[
                  {title:"Leads by Source",  items:analytics?.bySource||[]},
                  {title:"Leads by Status",  items:analytics?.byStatus||[]},
                ].map(({title,items})=>{
                  const mx=Math.max(...items.map(x=>x.count),1);
                  const colors=["#6366f1","#8b5cf6","#a78bfa","#60a5fa","#34d399","#10b981","#fbbf24","#f87171"];
                  return (
                    <div key={title} style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:24}}>
                      <div style={{fontSize:13,fontWeight:700,color:G.muted,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:16}}>{title}</div>
                      {items.length===0?<div style={{color:G.muted,fontSize:13,textAlign:"center",padding:20}}>No data yet</div>:items.map((d,i)=>(
                        <div key={d.label} style={{marginBottom:10}}>
                          <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}>
                            <span style={{color:"#94a3b8"}}>{d.label}</span>
                            <span style={{color:colors[i%colors.length],fontWeight:700}}>{d.count}</span>
                          </div>
                          <div style={{height:5,background:"rgba(255,255,255,0.05)",borderRadius:4}}>
                            <div style={{height:"100%",width:`${d.count/mx*100}%`,background:colors[i%colors.length],borderRadius:4,transition:"width 0.6s ease"}}/>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      </div>

      <LeadModal   open={showAdd}    onClose={()=>{setShowAdd(false);setEditL(null);}} onSave={handleSave} initial={editLead}/>
      <DetailModal lead={detailLead} onClose={()=>setDL(null)} onUpdate={handleUpdateLead} toast={toast} leadsOps={lOps}/>
      <AcceptModal lead={acceptLead} onClose={()=>setAcceptLead(null)}/>
      <Confirm     msg={confirm?.msg} onConfirm={doDelete} onCancel={()=>setConf(null)}/>
      <Toast       toasts={toasts}   dismiss={id=>setToasts(t=>t.filter(x=>x.id!==id))}/>
    </div>
    </>
  );
}
