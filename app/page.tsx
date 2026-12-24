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

  // Start Voice Recording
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
      if (audioBlob) {
        formData.append("audio", audioBlob, "recording.webm");
      }
      if (text) {
        formData.append("text", text);
      }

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

  // Generate PDF Invoice
  const generatePDF = () => {
    if (!invoice) return;

    if (!isPro && exportsUsed >= FREE_LIMIT) {
      setShowPaywall(true);
      return;
    }

    const doc = new jsPDF();
    const subtotal = calculateSubtotal(invoice.items);
    const balanceDue = Math.max(0, subtotal - invoice.amountPaid);

    // Header
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.businessName.toUpperCase(), 14, 22);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Invoice #: ${invoice.id}`, 14, 30);
    doc.text(`Date: ${invoice.date}`, 14, 35);
    doc.text(`Bill To: ${invoice.clientName}`, 14, 42);

    // Status Badge
    doc.setFontSize(12);
    doc.setTextColor(
      invoice.paymentStatus === "PAID" ? 22 : 220,
      invoice.paymentStatus === "PAID" ? 163 : 38,
      invoice.paymentStatus === "PAID" ? 74 : 38
    );
    doc.text(`STATUS: ${invoice.paymentStatus}`, 150, 22);

    // Table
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

    // Totals
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Subtotal: ${invoice.currency} ${subtotal.toLocaleString()}`,
      135,
      finalY
    );
    doc.text(
      `Amount Paid: ${invoice.currency} ${invoice.amountPaid.toLocaleString()}`,
      135,
      finalY + 7
    );
    doc.setFontSize(13);
    doc.text(
      `Balance Due: ${invoice.currency} ${balanceDue.toLocaleString()}`,
      135,
      finalY + 15
    );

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

  // Share summary directly to WhatsApp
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
    // Connect Paystack / Stripe checkout webhook here in production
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
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-emerald-400 flex items-center gap-2">
            <FileText className="w-7 h-7" /> VoiceBill
          </h1>
          <p className="text-slate-400 text-sm">
