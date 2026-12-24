"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  Square,
  Upload,
  FileText,
  Download,
  Share2,
  Crown,
  Trash2,
  Plus,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface InvoiceData {
  id: string;
  date: string;
  businessName: string;
  clientName: string;
  currency: string;
  currencySymbol: string;
  items: InvoiceItem[];
  amountPaid: number;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  notes: string;
}

const FREE_LIMIT = 3;

export default function VoiceBillApp() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [manualText, setManualText] = useState("");
  const [businessName, setBusinessName] = useState("My Business Enterprise");
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [history, setHistory] = useState<InvoiceData[]>([]);
  const [isPro, setIsPro] = useState(false);
  const [exportsUsed, setExportsUsed] = useState(0);
  const [showPaywall, setShowPaywall] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const savedHistory = localStorage.getItem("vb_history");
    const savedExports = localStorage.getItem("vb_exports");
    const savedPro = localStorage.getItem("vb_pro");
    const savedBiz = localStorage.getItem("vb_biz");

    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedExports) setExportsUsed(Number(savedExports));
    if (savedPro === "true") setIsPro(true);
    if (savedBiz) setBusinessName(savedBiz);
  }, []);

  const saveBusinessName = (name: string) => {
    setBusinessName(name);
    localStorage.setItem("vb_biz", name);
  };














  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: "audio/webm",
        });
        await processSubmission(audioBlob, null);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      alert("Microphone permission denied or unavailable on this browser.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSubmission(file, null);
  };

  const handleTextSubmit = async () => {
    if (!manualText.trim()) return;
    await processSubmission(null, manualText);
  };

  const processSubmission = async (
    audioBlob: Blob | null,
    text: string | null
  ) => {
    setIsProcessing(true);
    try {
      const formData = new FormData();
      if (audioBlob) formData.append("audio", audioBlob, "recording.webm");
      if (text) formData.append("text", text);

      const res = await fetch("/api/process-voice", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setTranscript(data.transcript);

      const newInvoice: InvoiceData = {
        id: `INV-${Math.floor(100000 + Math.random() * 900000)}`,
        date: new Date().toLocaleDateString(),
        businessName,
        clientName: data.invoice.clientName || "Valued Customer",
        currency: data.invoice.currency || "NGN",
        currencySymbol: data.invoice.currencySymbol || "₦",
        items: data.invoice.items || [],
        amountPaid: Number(data.invoice.amountPaid) || 0,
        paymentStatus: data.invoice.paymentStatus || "UNPAID",
        notes: data.invoice.notes || "",
      };

      setInvoice(newInvoice);

      const updatedHistory = [newInvoice, ...history];
      setHistory(updatedHistory);
      localStorage.setItem("vb_history", JSON.stringify(updatedHistory));
    } catch (err: any) {
      alert(err.message || "Error processing transaction.");
    } finally {
      setIsProcessing(false);
    }
  };














  const calculateSubtotal = (items: InvoiceItem[]) =>
    items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const updateItem = (
    index: number,
    field: keyof InvoiceItem,
    value: string | number
  ) => {
    if (!invoice) return;
    const updatedItems = [...invoice.items];
    const item = { ...updatedItems[index], [field]: value };
    item.total = Number(item.quantity) * Number(item.unitPrice);
    updatedItems[index] = item;
    setInvoice({ ...invoice, items: updatedItems });
  };

  const addItem = () => {
    if (!invoice) return;
    setInvoice({
      ...invoice,
      items: [
        ...invoice.items,
        { description: "New Item", quantity: 1, unitPrice: 0, total: 0 },
      ],
    });
  };

  const removeItem = (index: number) => {
    if (!invoice) return;
    const updatedItems = invoice.items.filter((_, i) => i !== index);
    setInvoice({ ...invoice, items: updatedItems });
  };

  const generatePDF = () => {
    if (!invoice) return;
    if (!isPro && exportsUsed >= FREE_LIMIT) {
      setShowPaywall(true);
      return;
    }

    const doc = new jsPDF();
    const subtotal = calculateSubtotal(invoice.items);
    const balanceDue = Math.max(0, subtotal - invoice.amountPaid);

    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.businessName.toUpperCase(), 14, 22);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Invoice #: ${invoice.id}`, 14, 30);
    doc.text(`Date: ${invoice.date}`, 14, 35);
    doc.text(`Bill To: ${invoice.clientName}`, 14, 42);

    doc.setFontSize(12);
    doc.setTextColor(
      invoice.paymentStatus === "PAID" ? 22 : 220,
      invoice.paymentStatus === "PAID" ? 163 : 38,
      invoice.paymentStatus === "PAID" ? 74 : 38
    );
    doc.text(`STATUS: ${invoice.paymentStatus}`, 150, 22);

    autoTable(doc, {
      startY: 50,
      head: [["Item Description", "Qty", "Unit Price", "Total"]],
      body: invoice.items.map((item) => [
        item.description,
        item.quantity.toString(),
        `${invoice.currency} ${item.unitPrice.toLocaleString()}`,
        `${invoice.currency} ${(item.quantity * item.unitPrice).toLocaleString()}`,
      ]),
      theme: "striped",
      headStyles: { fillColor: [16, 185, 129] },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Subtotal: ${invoice.currency} ${subtotal.toLocaleString()}`, 135, finalY);
    doc.text(`Amount Paid: ${invoice.currency} ${invoice.amountPaid.toLocaleString()}`, 135, finalY + 7);
    doc.setFontSize(13);
    doc.text(`Balance Due: ${invoice.currency} ${balanceDue.toLocaleString()}`, 135, finalY + 15);

    if (invoice.notes) {
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Notes: ${invoice.notes}`, 14, finalY + 25);
    }

    if (!isPro) {
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text("Generated with VoiceBill — Upgrade to remove watermark", 14, 285);
    }

    doc.save(`${invoice.id}_${invoice.clientName.replace(/\s+/g, "_")}.pdf`);

    const nextExports = exportsUsed + 1;
    setExportsUsed(nextExports);
    localStorage.setItem("vb_exports", nextExports.toString());
  };

  const shareToWhatsApp = () => {
    if (!invoice) return;
    const subtotal = calculateSubtotal(invoice.items);
    const balance = Math.max(0, subtotal - invoice.amountPaid);

    const lines = invoice.items
      .map(
        (i) =>
          `• ${i.description} (x${i.quantity}): ${invoice.currency} ${(
            i.quantity * i.unitPrice
          ).toLocaleString()}`
      )
      .join("\n");

    const message = `*INVOICE ${invoice.id}*\nFrom: *${invoice.businessName}*\nTo: ${invoice.clientName}\nDate: ${invoice.date}\n\n${lines}\n\n*Total:* ${invoice.currency} ${subtotal.toLocaleString()}\n*Paid:* ${invoice.currency} ${invoice.amountPaid.toLocaleString()}\n*Balance Due:* ${invoice.currency} ${balance.toLocaleString()}\nStatus: *${invoice.paymentStatus}*`;

    window.open(`https://wa.me{encodeURIComponent(message)}`, "_blank");
  };

  const unlockProDemo = () => {
    setIsPro(true);
    localStorage.setItem("vb_pro", "true");
    setShowPaywall(false);
    alert("Pro Plan Activated! Unlimited watermark-free invoices unlocked.");
  };

  const totalRevenue = history.reduce(
    (acc, inv) => acc + calculateSubtotal(inv.items),
    0
  );














  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-emerald-400 flex items-center gap-2">
            <FileText className="w-7 h-7" /> VoiceBill
          </h1>
          <p className="text-slate-400 text-sm">
            Speak your sale. Download an instant PDF invoice &amp; receipt.
          </p>
        </div>

        <div>
          {isPro ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
              <Crown className="w-4 h-4" /> PRO UNLIMITED
            </span>
          ) : (
            <button
              onClick={() => setShowPaywall(true)}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
            >
              <Crown className="w-4 h-4" /> Upgrade ({Math.max(0, FREE_LIMIT - exportsUsed)} free left)
            </button>
          )}
        </div>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4">
          <label className="block text-xs text-slate-400 mb-1">
            Your Business / Brand Name (Appears on Invoice)
          </label>
          <input
            type="text"
            value={businessName}
            onChange={(e) => saveBusinessName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
            placeholder="e.g. Chinedu Building Materials Ltd"
          />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-center">
          <span className="text-xs text-slate-400">
            Tracked Sales ({history.length} Invoices)
          </span>
          <span className="text-2xl font-bold text-white mt-1">
            {totalRevenue.toLocaleString()}
          </span>
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 mb-8">
        <h2 className="text-base font-semibold text-white mb-2">
          Record or Describe Your Transaction
        </h2>
        <p className="text-xs text-slate-400 mb-5">
          Example: &ldquo;Sold 5 bags of Dangote cement at 8,500 Naira each and 2 trips of sharp sand at 45,000 to Engr. Musa. He paid 100,000 transfer.&rdquo;
        </p>

        <div className="flex flex-wrap items-center gap-3 mb-5">
          {!isRecording ? (
            <button
              onClick={startRecording}
              disabled={isProcessing}
              className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition disabled:opacity-50"
            >
              <Mic className="w-4 h-4" /> Tap to Speak Sale
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="px-5 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm flex items-center gap-2 animate-pulse"
            >
              <Square className="w-4 h-4" /> Stop &amp; Generate Invoice
            </button>
          )}

          <label className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium flex items-center gap-2 cursor-pointer transition">
            <Upload className="w-4 h-4" /> Upload Audio
            <input
              type="file"
              accept="audio/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Or type it quickly here..."
            className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            onClick={handleTextSubmit}
            disabled={isProcessing || !manualText.trim()}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium disabled:opacity-50"
          >
            Generate
          </button>
        </div>

        {isProcessing && (
          <div className="mt-4 flex items-center gap-2 text-emerald-400 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> AI is extracting items, prices &amp; balances...
          </div>
        )}

        {transcript && !isProcessing && (
          <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
            <span className="text-slate-500 font-semibold">Heard:</span> &ldquo;{transcript}&rdquo;
          </div>
        )}
      </section>














      {invoice && (
        <section className="bg-white text-slate-900 rounded-2xl p-6 shadow-xl mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Editable Invoice Preview
              </span>
              <h3 className="text-xl font-bold text-slate-900">
                {invoice.businessName}
              </h3>
              <p className="text-xs text-slate-500">
                {invoice.id} • {invoice.date}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={generatePDF}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Download PDF
              </button>
              <button
                onClick={shareToWhatsApp}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" /> WhatsApp
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Client Name
              </label>
              <input
                type="text"
                value={invoice.clientName}
                onChange={(e) =>
                  setInvoice({ ...invoice, clientName: e.target.value })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Currency
              </label>
              <input
                type="text"
                value={invoice.currency}
                onChange={(e) =>
                  setInvoice({ ...invoice, currency: e.target.value })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Payment Status
              </label>
              <select
                value={invoice.paymentStatus}
                onChange={(e) =>
                  setInvoice({
                    ...invoice,
                    paymentStatus: e.target.value as any,
                  })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                <option value="PAID">PAID</option>
                <option value="PARTIAL">PARTIAL</option>
                <option value="UNPAID">UNPAID</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 mb-4">
            <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-500 border-b border-slate-200 pb-2">
              <div className="col-span-5">Description</div>
              <div className="col-span-2">Qty</div>
              <div className="col-span-3">Unit Price</div>
              <div className="col-span-2 text-right">Action</div>
            </div>

            {invoice.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center border-b border-slate-100 pb-2">
                <div className="col-span-5">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      updateItem(idx, "description", e.target.value)
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(idx, "quantity", Number(e.target.value))
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateItem(idx, "unitPrice", Number(e.target.value))
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div className="col-span-2 flex items-center justify-end gap-2">
                  <span className="text-xs font-semibold">
                    {(item.quantity * item.unitPrice).toLocaleString()}
                  </span>
                  <button
                    onClick={() => removeItem(idx)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={addItem}
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 mb-6"
          >
            <Plus className="w-3.5 h-3.5" /> Add Line Item
          </button>

          <div className="flex flex-col items-end space-y-2 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between w-64">
              <span className="text-slate-500">Subtotal:</span>
              <span className="font-semibold">
                {invoice.currency} {calculateSubtotal(invoice.items).toLocaleString()}
              </span>
            </div>

            <div className="flex justify-between items-center w-64">
              <span className="text-slate-500">Amount Paid:</span>
              <input
                type="number"
                value={invoice.amountPaid}
                onChange={(e) =>
                  setInvoice({ ...invoice, amountPaid: Number(e.target.value) })
                }
                className="w-28 border border-slate-300 rounded px-2 py-1 text-right font-semibold"
              />
            </div>

            <div className="flex justify-between w-64 text-base font-bold text-slate-900 pt-1">
              <span>Balance Due:</span>
              <span>
                {invoice.currency}{" "}
                {Math.max(
                  0,
                  calculateSubtotal(invoice.items) - invoice.amountPaid
                ).toLocaleString()}
              </span>
            </div>
          </div>
        </section>
      )}

      {showPaywall && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 text-center">
            <Crown className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h3 className="text-xl font-bold text-white mb-2">
              Upgrade to VoiceBill Pro
            </h3>
            <p className="text-sm text-slate-400 mb-5">
              You have used your {FREE_LIMIT} free invoice downloads. Upgrade to unlock unlimited PDF invoices, remove watermarks, and export monthly tax ledgers.
            </p>

            <ul className="text-left text-xs text-slate-300 space-y-2 mb-6 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Unlimited Voice-to-PDF Invoices
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Zero VoiceBill Branding Watermark
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Multi-Currency (NGN, USD, GBP, EUR)
              </li>
            </ul>

            <button
              onClick={unlockProDemo}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm mb-3 transition"
            >
              Subscribe — ₦3,500 / month ($5/mo)
            </button>
            <button
              onClick={() => setShowPaywall(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
