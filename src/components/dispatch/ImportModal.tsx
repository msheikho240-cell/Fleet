"use client";

import { useState } from "react";
import { parseCsv } from "@/lib/csv";
import { api, btnPrimary, btnSecondary, ICON, Icon, Modal } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

interface ImportResult {
  imported: number;
  failed: number;
  duplicates?: number;
  located: number;
  errors: { row: number; error: string }[];
}

const SAMPLE = `customerName,deliveryAddress,postcode,description,customerPhone,sellingPrice,services,reference,deliveryDate
John Smith,"14 High Street, Aylesbury",HP20 1SQ,3-seater sofa bed,07700900123,,Assembly / Fitting:35;Removal of Old Item:25,WEB-1001,29/12/2026
Sarah Jones,"22 Buckingham Road, Bicester",OX26 6BT,Coffee table,07700900456,189,,WEB-1002,30/12/2026`;

export default function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const rows = csv.trim() ? parseCsv(csv) : [];

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setCsv(await f.text());
    setResult(null);
    setError("");
  };

  const handleImport = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api<ImportResult>("/api/orders/import", { method: "POST", json: { orders: rows } });
      setResult(data);
      toast(
        `${data.imported} orders imported${data.duplicates ? ` · ${data.duplicates} duplicates skipped` : ""}${
          data.failed - (data.duplicates || 0) > 0 ? ` · ${data.failed - (data.duplicates || 0)} failed` : ""
        }`,
        data.failed ? "info" : "success"
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE + "\n"], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "orders-template.csv";
    a.click();
  };

  return (
    <Modal title="Import Orders" subtitle="Upload a CSV from your shop or spreadsheet" icon={ICON.upload} onClose={onClose} wide>
      <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-200 hover:border-brand-300 hover:bg-brand-50/30 rounded-xl p-6 cursor-pointer transition-colors mb-4">
        <Icon d={ICON.upload} className="w-8 h-8 text-brand-400" />
        <span className="text-sm font-semibold text-slate-700">{fileName || "Choose a .csv file"}</span>
        <span className="text-xs text-slate-400">or paste the rows below</span>
        <input type="file" accept=".csv,text/csv,.txt" onChange={onFile} className="hidden" />
      </label>

      <textarea
        value={csv}
        onChange={(e) => {
          setCsv(e.target.value);
          setResult(null);
        }}
        rows={6}
        className="w-full border border-slate-200 rounded-lg p-4 font-mono text-xs mb-3 focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none resize-y bg-slate-50"
        placeholder={SAMPLE}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-4">
        <span>
          Required: <b>customerName, deliveryAddress, postcode</b>. Optional: description, customerPhone, customerEmail, sellingPrice (the driver collects this at the door; leave empty or 0 if paid), services
          (<code className="bg-slate-100 px-1 rounded">Assembly / Fitting:30;Removal of Old Item:20</code>; the driver collects price + services), notes, reference, deliveryDate (<code className="bg-slate-100 px-1 rounded">29/12/2026</code>, the day the customer expects it).
        </span>
        <button type="button" onClick={downloadTemplate} className="text-brand-600 font-semibold hover:underline">
          Download template
        </button>
      </div>

      {rows.length > 0 && !result && (
        <div className="bg-brand-50 border border-brand-100 text-brand-800 rounded-lg px-4 py-3 text-sm mb-4">
          Ready to import <b>{rows.length}</b> order{rows.length === 1 ? "" : "s"} — first: {rows[0].customerName || rows[0].name || "?"}, {rows[0].postcode || "?"}
        </div>
      )}

      {result && (
        <div className="bg-brand-50 border border-brand-100 text-brand-800 p-4 rounded-lg mb-4 text-sm">
          <p className="font-semibold">
            Imported {result.imported}
            {result.duplicates ? ` · Duplicates skipped ${result.duplicates}` : ""} · Failed {result.failed - (result.duplicates || 0)} · Located on map{" "}
            {result.located}
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 text-red-600 text-xs space-y-0.5">
              {result.errors.map((e) => (
                <li key={e.row}>
                  Row {e.row}: {e.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg mb-4 text-sm">{error}</div>}

      <div className="flex gap-3 justify-end">
        <button onClick={onClose} className={btnSecondary}>
          Close
        </button>
        <button onClick={handleImport} disabled={loading || rows.length === 0 || !!result} className={btnPrimary}>
          {loading ? "Importing…" : `Import ${rows.length || ""}`}
        </button>
      </div>
    </Modal>
  );
}
