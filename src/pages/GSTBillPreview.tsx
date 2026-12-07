import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSettingsContext } from '@/contexts/SettingsContext';
import { createGstBill, getGstBillById, updateGstBill } from '@/lib/api';
import type { ShopSettings } from '@/types';

interface GSTItem {
  id: string;
  itemNumber?: number;
  particulars: string;
  hsnCode: string;
  quantity: number;
  rate: number;
  total: number;
}

interface GSTBillData {
  id?: string;
  invoiceId?: string;
  customerName: string;
  customerAddress: string;
  invoiceNumber: string;
  invoiceDate: string;
  items: GSTItem[];
  subtotal?: number | null;
  sgstAmount?: number | null;
  cgstAmount?: number | null;
  igstAmount?: number | null;
  grandTotal?: number | null;
  amountInWords?: string | null;
  settings?: ShopSettings;
}

const amountOrZero = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const formatAmount = (value: number) => amountOrZero(value).toFixed(2);

export default function GSTBillPreview() {
  const { invoiceId, mode } = useParams<{ invoiceId: string; mode: string }>();
  const [searchParams] = useSearchParams();
  const billId = searchParams.get('billId');
  const navigate = useNavigate();
  const { settings } = useSettingsContext();
  const [billData, setBillData] = useState<GSTBillData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    const loadBillData = async () => {
      setLoading(true);
      setLoadError('');
      try {
        if (billId) {
          const response = await getGstBillById(billId) as GSTBillData | GSTBillData[];
          const bill = Array.isArray(response)
            ? response.find((entry) => entry.id === billId)
            : response;
          if (!bill) {
            throw new Error('GST bill not found');
          }
          if (active) setBillData({ ...bill, settings });
        } else {
          const savedData = localStorage.getItem('gstBillData');
          if (!savedData) throw new Error('GST bill data is unavailable');
          const parsedData = JSON.parse(savedData) as GSTBillData;
          if (active) setBillData({ ...parsedData, settings: parsedData.settings || settings });
        }
      } catch (error) {
        console.error('Failed to load bill data:', error);
        if (active) {
          setBillData(null);
          setLoadError(error instanceof Error ? error.message : 'Failed to load GST bill');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadBillData();
    return () => { active = false; };
  }, [billId, settings]);

  const handlePrint = () => {
    window.print();
  };

  const saveBill = async (): Promise<boolean> => {
    if (!billData) return false;
    try {
      const totals = calculateTotals();
      const payload = {
        ...billData,
        invoiceId: billData.invoiceId || invoiceId,
        subtotal: totals.subTotal,
        sgstAmount: totals.sgst,
        cgstAmount: totals.cgst,
        igstAmount: totals.igst,
        grandTotal: totals.grandTotal,
        items: billData.items.map((item, index) => ({
          ...item,
          itemNumber: index + 1
        }))
      };

      if (billData.id) {
        await updateGstBill(billData.id, payload);
      } else {
        await createGstBill(payload);
      }
      alert('GST Bill saved successfully!');
      return true;
    } catch (error) {
      console.error('Failed to save GST bill:', error);
      alert('Failed to save GST bill');
      return false;
    }
  };

  const handleSave = async () => { await saveBill(); };

  const handleSaveAndPrint = async () => {
    if (await saveBill()) window.print();
  };

  const handleCancel = () => {
    navigate(`/invoices/${invoiceId}/gst-bill`);
  };

  const calculateTotals = () => {
    if (!billData) return { subTotal: 0, sgst: 0, cgst: 0, igst: 0, grandTotal: 0 };

    const subTotal = billData.subtotal ?? billData.items.reduce((sum, item) => sum + amountOrZero(item.total), 0);
    const sgst = billData.sgstAmount ?? Math.round((subTotal * 0.09) * 100) / 100;
    const cgst = billData.cgstAmount ?? Math.round((subTotal * 0.09) * 100) / 100;
    const igst = billData.igstAmount ?? 0;
    const grandTotal = billData.grandTotal ?? subTotal + sgst + cgst + igst;

    return {
      subTotal: amountOrZero(subTotal),
      sgst: amountOrZero(sgst),
      cgst: amountOrZero(cgst),
      igst: amountOrZero(igst),
      grandTotal: amountOrZero(grandTotal)
    };
  };

  const getAmountInWords = (amount: number): string => {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const convertLessThanThousand = (n: number): string => {
      if (n === 0) return '';
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
      return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + convertLessThanThousand(n % 100) : '');
    };

    const convert = (n: number): string => {
      if (n === 0) return 'Zero';

      let result = '';

      if (n >= 10000000) {
        result += convertLessThanThousand(Math.floor(n / 10000000)) + ' Crore ';
        n %= 10000000;
      }
      if (n >= 100000) {
        result += convertLessThanThousand(Math.floor(n / 100000)) + ' Lakh ';
        n %= 100000;
      }
      if (n >= 1000) {
        result += convertLessThanThousand(Math.floor(n / 1000)) + ' Thousand ';
        n %= 1000;
      }
      if (n > 0) {
        result += convertLessThanThousand(n);
      }

      return result.trim();
    };

    const roundedAmount = Math.round(amount);
    return convert(roundedAmount) + ' Rupees Only';
  };

  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'gst-print-styles';

    if (mode === 'thermal') {
      style.textContent = `
        @media print {
          @page {
            size: 4in auto;
            margin: 0.2in;
          }
          body {
            margin: 0;
            padding: 0;
          }
          .no-print {
            display: none !important;
          }
          #gst-bill-preview {
            width: 100% !important;
          }
          table {
            font-size: 6px !important;
            width: 100% !important;
            table-layout: fixed !important;
          }
          table td, table th {
            padding: 1px !important;
            word-wrap: break-word !important;
            word-break: break-word !important;
            overflow: hidden !important;
          }
          .border {
            border-width: 1px !important;
          }
          .text-2xl {
            font-size: 10px !important;
          }
          .text-lg {
            font-size: 8px !important;
          }
          .p-6 {
            padding: 0.1in !important;
          }
          .p-4 {
            padding: 0.1in !important;
          }
          .mb-4, .mb-6 {
            margin-bottom: 0.1in !important;
          }
          .gap-4 {
            gap: 0.05in !important;
          }
          .gap-6 {
            gap: 0.1in !important;
          }
          .grid-cols-2 {
            grid-template-columns: repeat(2, 1fr) !important;
          }
          .overflow-x-auto {
            overflow-x: hidden !important;
          }
        }
      `;
    } else {
      style.textContent = `
        @media print {
          @page {
            size: A4;
            margin: 0;
          }
          body {
            margin: 0;
            padding: 0;
            background: white !important;
            color: #0f172a !important;
            font-family: Arial, Helvetica, sans-serif !important;
          }
          .no-print {
            display: none !important;
          }
          #gst-preview-page {
            display: block !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #gst-bill-preview {
            width: 210mm !important;
            min-height: 297mm !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 12mm !important;
            border: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 10pt !important;
            line-height: 1.4 !important;
          }
          #gst-bill-preview * {
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 9pt !important;
          }
          #gst-bill-preview h1 {
            font-size: 20pt !important;
          }
          #gst-bill-preview h2 {
            font-size: 12pt !important;
          }
          #gst-bill-preview table {
            width: 100% !important;
            table-layout: fixed !important;
            font-size: 8.5pt !important;
          }
          #gst-bill-preview th,
          #gst-bill-preview td {
            padding: 2mm 1.2mm !important;
            border: 0.3mm solid #64748b !important;
            color: #0f172a !important;
            font-size: 8.5pt !important;
            overflow-wrap: anywhere !important;
          }
          #gst-bill-preview thead th,
          #gst-bill-preview .bg-slate-900 {
            background: #e2e8f0 !important;
            color: #0f172a !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          #gst-bill-preview .text-white,
          #gst-bill-preview .text-slate-300,
          #gst-bill-preview .text-slate-500,
          #gst-bill-preview .text-slate-600 {
            color: #0f172a !important;
          }
        }
      `;
    }
    document.head.appendChild(style);

    return () => {
      const existingStyle = document.getElementById('gst-print-styles');
      if (existingStyle) {
        existingStyle.remove();
      }
    };
  }, [mode]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <p>Loading...</p>
      </div>
    );
  }

  if (!billData) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16">
        <p className="font-semibold text-slate-800">{loadError || 'Bill data not found'}</p>
        <Button onClick={() => navigate(`/invoices/${invoiceId}/gst-bill`)} className="mt-4">
          Back to GST Bill
        </Button>
      </div>
    );
  }

  const totals = calculateTotals();
  const isThermal = mode === 'thermal';
  const effectiveSettings = billData.settings || settings;
  const formattedInvoiceDate = new Date(`${billData.invoiceDate}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const getItemTaxBreakdown = (itemIndex: number) => {
    const item = billData.items[itemIndex];
    const allocateTax = (totalTax: number) => {
      if (totals.subTotal <= 0) return 0;
      const shareFor = (row: GSTItem) =>
        Math.round((totalTax * amountOrZero(row.total) / totals.subTotal) * 100) / 100;
      if (itemIndex === billData.items.length - 1) {
        const alreadyAllocated = billData.items
          .slice(0, itemIndex)
          .reduce((sum, row) => sum + shareFor(row), 0);
        return Math.round((totalTax - alreadyAllocated) * 100) / 100;
      }
      return shareFor(item);
    };

    return {
      cgst: allocateTax(totals.cgst),
      sgst: allocateTax(totals.sgst),
      igst: allocateTax(totals.igst),
    };
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="bg-slate-900 text-white p-4 flex flex-wrap justify-between items-center gap-3 no-print">
        <h1 className="text-lg font-bold md:text-xl">
          GST Bill Preview <span className="text-slate-300 font-medium">({mode === 'thermal' ? 'Thermal 4 inch' : 'A4 Sheet'})</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          <Button onClick={handlePrint}>
            Print
          </Button>
          <Button variant="outline" className="bg-white text-slate-900" onClick={handleCancel}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={handleSave}>
            {billData.id ? 'Update' : 'Save'}
          </Button>
          <Button variant="default" onClick={handleSaveAndPrint}>
            {billData.id ? 'Update and Print' : 'Save and Print'}
          </Button>
        </div>
      </div>

      <div id="gst-preview-page" className="p-3 md:p-8 flex justify-center">
        <div
          id="gst-bill-preview"
          className={`bg-white border border-slate-200 shadow-xl ${isThermal ? 'w-[4in] rounded-lg p-4' : 'w-[210mm] min-h-[297mm] max-w-none p-[12mm]'}`}
        >
          <div className={`mb-5 border-b-4 border-sky-700 ${isThermal ? 'pb-3' : 'pb-5'}`}>
            <div className={`flex ${isThermal ? 'flex-col text-center' : 'justify-between items-start'} gap-4`}>
              <div>
                <p className={`${isThermal ? 'text-xs' : 'text-[10px]'} font-bold uppercase tracking-[0.2em] text-sky-700`}>
                  {effectiveSettings.gstNumber ? 'Tax Invoice' : 'Invoice'}
                </p>
                <h1 className={`${isThermal ? 'text-sm' : 'text-2xl'} mt-1 font-extrabold tracking-tight text-slate-900`}>
                  {effectiveSettings.name || 'Business Name'}
                </h1>
                <p className={`${isThermal ? 'text-xs' : 'text-xs'} mt-1 text-slate-600 whitespace-pre-wrap`}>
                  {effectiveSettings.address}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {effectiveSettings.phone ? `Phone: ${effectiveSettings.phone}` : ''}
                  {effectiveSettings.email ? ` · ${effectiveSettings.email}` : ''}
                </p>
              </div>
              {!isThermal && (
                <div className="min-w-[180px] rounded-md bg-slate-900 px-4 py-3 text-right text-white">
                  <p className="text-xs uppercase tracking-widest text-slate-300">Invoice No.</p>
                  <p className="mt-1 text-lg font-bold">{billData.invoiceNumber}</p>
                  <p className="mt-1 text-xs text-slate-300">{formattedInvoiceDate}</p>
                </div>
              )}
            </div>
            <div className={`mt-3 flex ${isThermal ? 'flex-col items-center' : 'justify-between'} gap-2 text-xs`}>
              <p className="font-semibold text-slate-700">GSTIN: {effectiveSettings.gstNumber || 'N/A'}</p>
              {isThermal && <p className="font-semibold text-slate-700">Invoice: {billData.invoiceNumber} · {formattedInvoiceDate}</p>}
              <p className="rounded bg-sky-50 px-2 py-1 font-bold uppercase tracking-wide text-sky-800">
                {mode === 'thermal' ? 'Customer Copy' : 'Original for Recipient'}
              </p>
            </div>
          </div>

          <div className={`grid ${isThermal ? 'grid-cols-1' : 'grid-cols-2'} gap-3 mb-5`}>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Bill To</p>
              <p className="mt-1 text-sm font-bold text-slate-900">{billData.customerName}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">{billData.customerAddress || 'Address not provided'}</p>
            </div>
            {!isThermal && (
              <div className="rounded-md border border-slate-200 p-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Invoice Details</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <span className="text-slate-500">Invoice number</span>
                  <span className="text-right font-semibold text-slate-800">{billData.invoiceNumber}</span>
                  <span className="text-slate-500">Invoice date</span>
                  <span className="text-right font-semibold text-slate-800">{formattedInvoiceDate}</span>
                </div>
              </div>
            )}
            {isThermal && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span className="font-semibold">Invoice No.</span><span>{billData.invoiceNumber}</span>
                <span className="font-semibold">Date</span><span>{formattedInvoiceDate}</span>
              </div>
            )}
          </div>

          <div className="mb-5">
            {!isThermal && <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-800">Item Details</h2>}
            <div className="overflow-x-auto">
              <table className={`w-full border-collapse ${isThermal ? 'table-fixed' : 'table-fixed'} text-[10px]`}>
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="border border-slate-700 p-2 text-center">No.</th>
                    <th className="border border-slate-700 p-2 text-left">Particulars</th>
                    <th className="border border-slate-700 p-2 text-left">HSN</th>
                    <th className="border border-slate-700 p-2 text-right">Qty.</th>
                    {isThermal ? (
                      <>
                        <th className="border border-slate-700 p-2 text-right">Rate</th>
                        <th className="border border-slate-700 p-2 text-right">Total</th>
                      </>
                    ) : (
                      <>
                        <th className="border border-slate-700 p-2 text-right">Item Cost</th>
                        <th className="border border-slate-700 p-2 text-right">Taxable</th>
                        <th className="border border-slate-700 p-2 text-right">CGST</th>
                        <th className="border border-slate-700 p-2 text-right">SGST</th>
                        <th className="border border-slate-700 p-2 text-right">IGST</th>
                        <th className="border border-slate-700 p-2 text-right">Final Amount</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {billData.items.map((item, index) => {
                    const taxes = getItemTaxBreakdown(index);
                    const taxable = amountOrZero(item.total);
                    const finalAmount = taxable + taxes.cgst + taxes.sgst + taxes.igst;
                    return (
                      <tr key={item.id || `${item.particulars}-${index}`} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="border border-slate-200 p-2 text-center text-slate-500">{item.itemNumber || index + 1}</td>
                        <td className="border border-slate-200 p-2 font-semibold text-slate-800">{item.particulars}</td>
                        <td className="border border-slate-200 p-2 text-slate-600">{item.hsnCode}</td>
                        <td className="border border-slate-200 p-2 text-right">{formatAmount(item.quantity)}</td>
                        {isThermal ? (
                          <>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(item.rate)}</td>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(taxable)}</td>
                          </>
                        ) : (
                          <>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(item.rate)}</td>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(taxable)}</td>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(taxes.cgst)}</td>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(taxes.sgst)}</td>
                            <td className="border border-slate-200 p-2 text-right">₹{formatAmount(taxes.igst)}</td>
                            <td className="border border-slate-200 p-2 text-right font-bold text-slate-900">₹{formatAmount(finalAmount)}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`grid ${isThermal ? 'grid-cols-1' : 'grid-cols-[1fr_0.8fr]'} gap-4 items-start`}>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Amount in words</p>
              <p className="mt-2 text-xs font-semibold text-slate-800">{billData.amountInWords || getAmountInWords(totals.grandTotal)}</p>
              {!isThermal && (
                <div className="mt-6 border-t border-slate-200 pt-3 text-center">
                  <p className="text-xs font-semibold text-slate-700">For {effectiveSettings.name}</p>
                  <div className="mt-10 border-t border-slate-300 pt-2 text-[10px] text-slate-500">Authorised Signatory</div>
                </div>
              )}
            </div>
            <div className="overflow-hidden rounded-md border border-slate-200">
              <div className="flex justify-between border-b border-slate-200 px-3 py-2 text-xs">
                <span className="text-slate-600">Taxable Subtotal</span>
                <span className="font-semibold text-slate-900">₹{formatAmount(totals.subTotal)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-3 py-2 text-xs">
                <span className="text-slate-600">CGST</span>
                <span className="font-semibold text-slate-900">₹{formatAmount(totals.cgst)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-3 py-2 text-xs">
                <span className="text-slate-600">SGST</span>
                <span className="font-semibold text-slate-900">₹{formatAmount(totals.sgst)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-3 py-2 text-xs">
                <span className="text-slate-600">IGST</span>
                <span className="font-semibold text-slate-900">₹{formatAmount(totals.igst)}</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-3 py-3 text-sm text-white">
                <span className="font-bold uppercase tracking-wide">Final Amount</span>
                <span className="font-extrabold">₹{formatAmount(totals.grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}