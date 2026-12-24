import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "VoiceBill — Speak Your Sale, Get an Instant Invoice",
  description: "Convert voice notes into professional PDF invoices and receipts in seconds.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased min-h-screen">
        {children}
        <Script src="https://paystack.co" strategy="lazyOnload" />
      </body>
    </html>
  );
}
