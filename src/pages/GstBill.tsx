import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Invoice } from '@/types';
import { apiGet } from '@/lib/api';
import { useSettingsContext } from '@/contexts/SettingsContext';
import { Trash2, Plus } from 'lucide-react';

interface GSTItem {
  id: string;
  particulars: string;
  hsnCode: string;
  quantity: number;
  rate: number;
  total: number;
}

export default function GstBill() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const navigate = useNavigate();
  const { settings } = useSettingsContext();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [printMode, setPrintMode] = useState<'a4' | 'thermal'>('a4');
  const [showPrintDialog, setShowPrintDialog] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('001');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<GSTItem[]>([
    { id: '1', particulars: '19mm Plywood 8x4', hsnCode: '4412', quantity: 1, rate: 35000, total: 35000 },
    { id: '2', particulars: '12mm Plywood 8x4', hsnCode: '4412', quantity: 2, rate: 28000, total: 56000 },
    { id: '3', particulars: 'S.H 50kg', hsnCode: '4412', quantity: 1, rate: 12000, total: 12000 },
    { id: '4', particulars: 'Hardware Fittings', hsnCode: '8480', quantity: 1, rate: 36712, total: 36712 }
  ]);

  useEffect(() => {
    const fetchInvoice = async () => {
      try {
        const data = await apiGet<Invoice>(`/api/invoices/${invoiceId}`);
        setInvoice(data);
        setCustomerName(data.customerName);
        setInvoiceNumber(data.invoiceNumber);
        setInvoiceDate(new Date(data.createdAt).toISOString().split('T')[0]);

        // Convert invoice items to GST items
        if (data.items) {
          const gstItems = data.items.map((item: any) => ({
            id: item.id,
            particulars: item.productName,
            hsnCode: '4412', // Default HSN code
            quantity: item.quantity,
            rate: item.rate || item.subtotal / item.quantity,
            total: item.subtotal
          }));
          setItems(gstItems);
        }
      } catch (error) {
        console.error('Failed to fetch invoice:', error);
      } finally {
        setLoading(false);
      }
    };

    if (invoiceId) {
      fetchInvoice();
    }
  }, [invoiceId]);

  const handlePrint = () => {
    setShowPrintDialog(true);
  };

    const confirmPrint = () => {
      setShowPrintDialog(false);
      // Save data to localStorage for preview page
      localStorage.setItem('gstBillData', JSON.stringify({
        customerName,
        customerAddress,
        invoiceNumber,
        invoiceDate,
        items,
        settings
      }));
      navigate(`/invoices/${invoiceId}/gst-bill/preview/${printMode}`);
    };

    const addItem = () => {
      const newItem: GSTItem = {
        id: Date.now().toString(),
        particulars: '',
        hsnCode: '4412',
        quantity: 1,
        rate: 0,
        total: 0
      };
      setItems([...items, newItem]);
    };

    const removeItem = (id: string) => {
      setItems(items.filter(item => item.id !== id));
    };

    const updateItem = (id: string, field: keyof GSTItem, value: string | number) => {
      setItems(items.map(item => {
        if (item.id === id) {
          const updated = { ...item, [field]: value };
          // Recalculate total if quantity or rate changes
          if (field === 'quantity' || field === 'rate') {
            updated.total = updated.quantity * updated.rate;
          }
          return updated;
        }
        return item;
      }));
    };

    const calculateTotals = () => {
      const subTotal = items.reduce((sum, item) => sum + item.total, 0);
      const sgst = items.reduce((sum, item) => sum + Math.round(item.total * 0.09 * 100) / 100, 0);
      const cgst = items.reduce((sum, item) => sum + Math.round(item.total * 0.09 * 100) / 100, 0);
      const grandTotal = subTotal + sgst + cgst;
      return { subTotal, sgst, cgst, grandTotal };
    };

    const getAmountInWords = (amount: number) => {
      // Simple conversion to words - you might want to use a proper library
      const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
      return `${amount.toFixed(2)} Rupees Only`;
    };

    if (loading) {
      return (
        <MainLayout>
          <div className="flex items-center justify-center py-16">
            <p>Loading...</p>
          </div>
        </MainLayout>
      );
    }

    if (!invoice) {
      return (
        <MainLayout>
          <div className="flex flex-col items-center justify-center py-16">
            <p>Invoice not found</p>
            <Button onClick={() => navigate('/invoices')} className="mt-4">
              Back to Invoices
            </Button>
          </div>
        </MainLayout>
      );
    }

    const totals = calculateTotals();

    return (
      <MainLayout>
        <PageHeader title="GST Bill" description={`Invoice ${invoice.invoiceNumber}`} />

        <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg" id="gst-bill-content">
          {/* Header */}
          <div className="bg-slate-900 px-6 py-5 text-white">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">Tax Invoice</p>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{settings.name}</h1>
                <p className="mt-1 max-w-xl whitespace-pre-wrap text-sm text-slate-300">{settings.address}</p>
              </div>
              <div className="rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-right">
                <p className="text-xs uppercase tracking-wider text-slate-300">Invoice Number</p>
                <p className="mt-1 text-lg font-bold">{invoiceNumber}</p>
                <p className="mt-1 text-xs text-slate-300">{invoiceDate}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-white/15 pt-3 text-xs text-slate-300">
              <span><strong className="text-white">GSTIN</strong> {settings.gstNumber || 'N/A'}</span>
              <span><strong className="text-white">Phone</strong> {settings.phone || 'N/A'}</span>
            </div>
          </div>

          <div className="space-y-5 p-4 md:p-6">
          {/* Customer Details */}
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-700">Customer Details</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label className="font-semibold text-slate-700">Customer name</Label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 border-slate-300 bg-white focus-visible:ring-sky-600"
              />
            </div>
            <div>
              <Label className="font-semibold text-slate-700">Customer address</Label>
              <Input
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="mt-1 border-slate-300 bg-white focus-visible:ring-sky-600"
              />
            </div>
            </div>
          </section>

          {/* Invoice Details */}
          <section className="rounded-lg border border-slate-200 p-4">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-700">Invoice Details</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label className="font-semibold text-slate-700">Invoice number</Label>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="mt-1 border-slate-300 bg-white focus-visible:ring-sky-600"
              />
            </div>
            <div>
              <Label className="font-semibold text-slate-700">Invoice date</Label>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="mt-1 border-slate-300 bg-white focus-visible:ring-sky-600"
              />
            </div>
            </div>
          </section>

          {/* Product Table */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">Items</h2>
                <p className="mt-1 text-xs text-slate-500">Update quantities, rates, and HSN codes for this bill.</p>
              </div>
              <Button onClick={addItem} variant="outline" className="border-slate-300 text-slate-700 hover:bg-slate-100">
                <Plus className="mr-2 h-4 w-4" />
                Add item
              </Button>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[1180px] border-collapse">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="border border-slate-700 p-3 text-left text-xs">No.</th>
                  <th className="border border-slate-700 p-3 text-left text-xs">Particulars</th>
                  <th className="border border-slate-700 p-3 text-left text-xs">HSN Code</th>
                  <th className="border border-slate-700 p-3 text-center text-xs">Qty.</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">Item Amount / Rate</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">Actual Amount</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">CGST</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">SGST</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">IGST</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">CESS</th>
                  <th className="border border-slate-700 p-3 text-right text-xs">Final Amount</th>
                  <th className="border border-slate-700 p-3 text-center text-xs">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={item.id} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="border border-slate-200 p-3 text-center text-sm text-slate-500">{index + 1}</td>
                    <td className="border border-slate-200 p-2">
                      <Input
                        value={item.particulars}
                        onChange={(e) => updateItem(item.id, 'particulars', e.target.value)}
                        aria-label={`Particulars for item ${index + 1}`}
                        className="h-9 border-slate-300 bg-white"
                      />
                    </td>
                    <td className="border border-slate-200 p-2">
                      <Input
                        value={item.hsnCode}
                        onChange={(e) => updateItem(item.id, 'hsnCode', e.target.value)}
                        aria-label={`HSN code for item ${index + 1}`}
                        className="h-9 border-slate-300 bg-white"
                      />
                    </td>
                    <td className="border border-slate-200 p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                        aria-label={`Quantity for item ${index + 1}`}
                        className="h-9 min-w-16 border-slate-300 bg-white text-center"
                      />
                    </td>
                    <td className="border border-slate-200 p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.rate}
                        onChange={(e) => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                        aria-label={`Rate for item ${index + 1}`}
                        className="h-9 min-w-24 border-slate-300 bg-white text-right"
                      />
                    </td>
                    <td className="border border-slate-200 p-3 text-right text-sm text-slate-700">₹{item.total.toFixed(2)}</td>
                    <td className="border border-slate-200 p-3 text-right text-sm">₹{(Math.round(item.total * 0.09 * 100) / 100).toFixed(2)}</td>
                    <td className="border border-slate-200 p-3 text-right text-sm">₹{(Math.round(item.total * 0.09 * 100) / 100).toFixed(2)}</td>
                    <td className="border border-slate-200 p-3 text-right text-sm">₹0.00</td>
                    <td className="border border-slate-200 p-3 text-right text-sm">₹0.00</td>
                    <td className="border border-slate-200 p-3 text-right text-sm font-bold text-slate-900">
                      ₹{(item.total + (Math.round(item.total * 0.09 * 100) / 100) * 2).toFixed(2)}
                    </td>
                    <td className="border border-slate-200 p-2 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove item ${index + 1}`}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>

          {/* Summary */}
          <section className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 lg:grid-cols-[1fr_0.8fr]">
            <div className="rounded-md border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Amount in words</p>
              <p className="mt-2 text-sm font-semibold text-slate-800">{getAmountInWords(totals.grandTotal)}</p>
              <div className="mt-6 border-t border-slate-200 pt-4 text-center">
                <p className="text-sm font-semibold text-slate-700">For {settings.name}</p>
                <p className="mt-8 border-t border-slate-300 pt-2 text-xs text-slate-500">Authorised Signatory</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <div className="flex justify-between border-b border-slate-200 px-4 py-3 text-sm">
                <span className="text-slate-600">Taxable subtotal</span>
                <span className="font-semibold text-slate-900">₹{totals.subTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-4 py-3 text-sm">
                <span className="text-slate-600">CGST 9%</span>
                <span className="font-semibold text-slate-900">₹{totals.cgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-4 py-3 text-sm">
                <span className="text-slate-600">SGST 9%</span>
                <span className="font-semibold text-slate-900">₹{totals.sgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-4 py-3 text-sm">
                <span className="text-slate-600">IGST</span>
                <span className="font-semibold text-slate-900">₹0.00</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 px-4 py-3 text-sm">
                <span className="text-slate-600">CESS</span>
                <span className="font-semibold text-slate-900">₹0.00</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-4 py-4 text-white">
                <span className="font-bold uppercase tracking-wide">Final Amount</span>
                <span className="text-lg font-extrabold">₹{totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </section>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <p className="text-xs text-slate-500">Review the bill details before printing.</p>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => navigate('/invoices')} className="border-slate-300">
                Back to Invoices
              </Button>
              <Button onClick={handlePrint} className="bg-sky-700 text-white hover:bg-sky-800">
                Print / Preview
              </Button>
            </div>
          </div>
          </div>
        </div>

        {/* Print Dialog */}
        {showPrintDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="mx-4 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-sky-700">Print settings</p>
              <h3 className="mb-1 mt-1 text-xl font-bold text-slate-900">Select print mode</h3>
              <p className="mb-5 text-sm text-slate-500">Choose a paper size for this GST bill.</p>
              <div className="space-y-4">
                <label htmlFor="a4" className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${printMode === 'a4' ? 'border-sky-600 bg-sky-50' : 'border-slate-200'}`}>
                  <input
                    type="radio"
                    id="a4"
                    name="printMode"
                    value="a4"
                    checked={printMode === 'a4'}
                    onChange={(e) => setPrintMode(e.target.value as 'a4' | 'thermal')}
                    className="mt-1 h-4 w-4 accent-sky-700"
                  />
                  <span className="text-sm">
                    <span className="font-semibold">A4 Sheet</span>
                    <span className="mt-1 block text-xs text-slate-500">Standard A4 paper print</span>
                  </span>
                </label>
                <label htmlFor="thermal" className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${printMode === 'thermal' ? 'border-sky-600 bg-sky-50' : 'border-slate-200'}`}>
                  <input
                    type="radio"
                    id="thermal"
                    name="printMode"
                    value="thermal"
                    checked={printMode === 'thermal'}
                    onChange={(e) => setPrintMode(e.target.value as 'a4' | 'thermal')}
                    className="mt-1 h-4 w-4 accent-sky-700"
                  />
                  <span className="text-sm">
                    <span className="font-semibold">Thermal Print (4 inch)</span>
                    <span className="mt-1 block text-xs text-slate-500">For 4-inch thermal printers</span>
                  </span>
                </label>
              </div>
              <div className="flex gap-3 mt-6">
                <Button onClick={confirmPrint} className="flex-1">
                  Print
                </Button>
                <Button variant="outline" onClick={() => setShowPrintDialog(false)} className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </MainLayout>
    );
  }
