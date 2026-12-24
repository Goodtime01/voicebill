"use client";
import React, { useState, useRef, useEffect } from "react";
import { Mic, Square, Upload, Download, Share2, Crown, Trash2, Plus, Loader2 } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function VoiceBillApp() {
  const [rec, setRec] = useState(false);
  const [loading, setLoading] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [text, setText] = useState("");
  const [biz, setBiz] = useState("My Business Ltd");
  const [inv, setInv] = useState<any>(null);
  const [isPro, setIsPro] = useState(false);
  const [used, setUsed] = useState(0);
  const [paywall, setPaywall] = useState(false);
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    setUsed(Number(localStorage.getItem("vb_used") || 0));
    setIsPro(localStorage.getItem("vb_pro") === "true");
    if (localStorage.getItem("vb_biz")) setBiz(localStorage.getItem("vb_biz")!);
  }, []);

  const runAI = async (audio: Blob | null, txt: string | null) => {
    setLoading(true);
    try {
      const fd = new FormData();
      if (audio) fd.append("audio", audio, "rec.webm");
      if (txt) fd.append("text", txt);
      const res = await fetch("/api/process-voice", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTranscript(data.transcript);
      setInv({ id: `INV-${Date.now().toString().slice(-5)}`, date: new Date().toLocaleDateString(), ...data.invoice });
    } catch (e: any) { alert(e.message); }
    setLoading(false);
  };

  const toggleMic = async () => {
    if (rec) { mr.current?.stop(); setRec(false); return; }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mr.current = new MediaRecorder(stream);
    chunks.current = [];
    mr.current.ondataavailable = (e) => chunks.current.push(e.data);
    mr.current.onstop = () => { runAI(new Blob(chunks.current, { type: "audio/webm" }), null); stream.getTracks().forEach((t) => t.stop()); };
    mr.current.start();
    setRec(true);
  };

  const subtotal = inv?.items?.reduce((s: number, i: any) => s + i.quantity * i.unitPrice, 0) || 0;

  const downloadPDF = () => {
    if (!isPro && used >= 3) return setPaywall(true);
    const doc = new jsPDF();
    doc.setFontSize(18); doc.text(biz.toUpperCase(), 14, 20);
    doc.setFontSize(10); doc.text(`${inv.id} | ${inv.date} | Bill To: ${inv.clientName} | Status: ${inv.paymentStatus}`, 14, 28);
    autoTable(doc, {
      startY: 35,
      head: [["Item", "Qty", "Price", "Total"]],
      body: inv.items.map((i: any) => [i.description, i.quantity, `${inv.currency} ${i.unitPrice}`, `${inv.currency} ${i.quantity * i.unitPrice}`]),
    });
    const y = (doc as any).lastAutoTable.finalY + 10;
    doc.text(`Total: ${inv.currency} ${subtotal.toLocaleString()} | Paid: ${inv.currency} ${inv.amountPaid} | Balance: ${inv.currency} ${Math.max(0, subtotal - inv.amountPaid)}`, 14, y);
    if (!isPro) doc.text("Generated with VoiceBill", 14, 285);
    doc.save(`${inv.id}.pdf`);
    localStorage.setItem("vb_used", String(used + 1)); setUsed(used + 1);
  };

  const shareWA = () => {
    const msg = `*${biz} - ${inv.id}*\nClient: ${inv.clientName}\nTotal: ${inv.currency} ${subtotal}\nPaid: ${inv.currency} ${inv.amountPaid}\nStatus: *${inv.paymentStatus}*`;
    window.open(`https://wa.me{encodeURIComponent(msg)}`, "_blank");
  };

  const payWithPaystack = () => {
    const email = prompt("Enter your email for receipt:");
    if (!email || !email.includes("@")) return alert("Enter a valid email.");
    const PaystackPop = (window as any).PaystackPop;
    if (!PaystackPop) return alert("Payment loading, try again in 2 seconds.");
    PaystackPop.setup({
      key: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
      email,
      amount: 3500 * 100,
      currency: "NGN",
      ref: `VB_${Date.now()}`,
      callback: async (res: any) => {
        const v = await fetch("/api/verify-paystack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference: res.reference }) });
        const d = await v.json();
        if (d.verified) { setIsPro(true); localStorage.setItem("vb_pro", "true"); setPaywall(false); alert("Pro Unlocked!"); }
      },
    }).openIframe();
  };

  return (
    <main className="max-w-3xl mx-auto p-4 space-y-6">
      <div className="flex justify-between items-center border-b border-slate-800 pb-4">
        <h1 className="text-xl font-bold text-emerald-400">VoiceBill</h1>
        <button onClick={() => setPaywall(true)} className="px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1">
          <Crown className="w-3.5 h-3.5" /> {isPro ? "PRO" : `Upgrade (${Math.max(0, 3 - used)} left)`}
        </button>
      </div>

      <input value={biz} onChange={(e) => { setBiz(e.target.value); localStorage.setItem("vb_biz", e.target.value); }} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm" placeholder="Your Business Name" />

      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-4">
        <div className="flex gap-3">
          <button onClick={toggleMic} className={`px-4 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 ${rec ? "bg-red-500 text-white" : "bg-emerald-500 text-slate-950"}`}>
            {rec ? <><Square className="w-4 h-4" /> Stop</> : <><Mic className="w-4 h-4" /> Speak Sale</>}
          </button>
          <label className="px-4 py-2.5 rounded-lg bg-slate-800 text-sm flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" /> Audio <input type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && runAI(e.target.files[0], null)} />
          </label>
        </div>
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type: Sold 5 bags cement at 8500 to Musa..." className="flex-1 bg-slate-950 border border-slate-700 rounded p-2 text-sm" />
          <button onClick={() => runAI(null, text)} className="px-4 py-2 bg-slate-800 rounded text-sm">Go</button>
        </div>
        {loading && <p className="text-emerald-400 text-xs flex items-center gap-1"><Loader2 className="w-4 h-4 animate-spin" /> Processing...</p>}
        {transcript && <p className="text-xs text-slate-400">Heard: &ldquo;{transcript}&rdquo;</p>}
      </div>

      {inv && (
        <div className="bg-white text-slate-900 p-5 rounded-xl space-y-4">
          <div className="flex justify-between items-center">
            <input value={inv.clientName} onChange={(e) => setInv({ ...inv, clientName: e.target.value })} className="font-bold border-b border-slate-300" />
            <div className="flex gap-2">
              <button onClick={downloadPDF} className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
              <button onClick={shareWA} className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs font-bold flex items-center gap-1"><Share2 className="w-3.5 h-3.5" /> WhatsApp</button>
            </div>
          </div>
          {inv.items.map((item: any, idx: number) => (
            <div key={idx} className="flex gap-2 items-center">
              <input value={item.description} onChange={(e) => { const items = [...inv.items]; items[idx].description = e.target.value; setInv({ ...inv, items }); }} className="flex-1 border rounded p-1 text-xs" />
              <input type="number" value={item.quantity} onChange={(e) => { const items = [...inv.items]; items[idx].quantity = Number(e.target.value); setInv({ ...inv, items }); }} className="w-14 border rounded p-1 text-xs" />
              <input type="number" value={item.unitPrice} onChange={(e) => { const items = [...inv.items]; items[idx].unitPrice = Number(e.target.value); setInv({ ...inv, items }); }} className="w-24 border rounded p-1 text-xs" />
              <button onClick={() => setInv({ ...inv, items: inv.items.filter((_: any, i: number) => i !== idx) })} className="text-red-500"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button onClick={() => setInv({ ...inv, items: [...inv.items, { description: "Item", quantity: 1, unitPrice: 0 }] })} className="text-xs text-emerald-600 font-bold flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Item</button>
          <div className="border-t pt-3 text-right text-sm font-bold">Total: {inv.currency} {subtotal.toLocaleString()}</div>
        </div>
      )}

      {paywall && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 p-6 rounded-xl max-w-sm text-center space-y-4">
            <h2 className="font-bold text-lg">Upgrade to VoiceBill Pro</h2>
            <p className="text-xs text-slate-400">Unlock unlimited watermark-free PDF invoices.</p>
            <button onClick={payWithPaystack} className="w-full py-2.5 bg-amber-500 text-slate-950 font-bold rounded-lg text-sm">Subscribe — ₦3,500/mo</button>
            <button onClick={() => setPaywall(false)} className="text-xs text-slate-400">Close</button>
          </div>
        </div>
      )}
    </main>
  );
}
