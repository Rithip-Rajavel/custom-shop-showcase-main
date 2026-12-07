import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSettingsContext } from '@/contexts/SettingsContext';
import { getEwayBillById, deleteEwayBill, createEwayBill } from '@/lib/api';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import { Eye, Edit, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface GoodsItem {
  hsnCode: string;
  productName: string;
  quantity: number;
  taxableAmount: number;
  taxRate?: string | null;
}

const amountOrZero = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const formatAmount = (value: number) => amountOrZero(value).toFixed(2);

const getGoodsItemTaxAmounts = (item: GoodsItem) => {
  const taxableAmount = amountOrZero(item.taxableAmount);
  const rates = (item.taxRate ?? '').split('+').slice(0, 4).map((rate) => {
    if (rate.trim().toUpperCase() === 'NE') return 0;
    const parsedRate = Number.parseFloat(rate);
    return Number.isFinite(parsedRate) ? parsedRate : 0;
  });
  const [cgstRate = 0, sgstRate = 0, igstRate = 0, cessRate = 0] = rates;
  const calculateTax = (rate: number) => Math.round(taxableAmount * rate) / 100;

  return {
    cgst: calculateTax(cgstRate),
    sgst: calculateTax(sgstRate),
    igst: calculateTax(igstRate),
    cess: calculateTax(cessRate),
  };
};

interface EwayBillData {
  id: string;
  invoiceId: string;
  ewayBillNo: string;
  generatedDate: string;
  generatedBy: string;
  validUpto: string;
  status: 'draft' | 'generated' | 'cancelled';
  subtotal?: number | null;
  taxableAmount?: number | null;
  sgstAmount?: number | null;
  cgstAmount?: number | null;
  igstAmount?: number | null;
  cessAmount?: number | null;
  otherAmount?: number | null;
  grandTotal?: number | null;
  totalInvoiceAmount?: number | null;
  mode: string;
  type: string;
  documentType: string;
  documentNumber: string;
  documentDate: string;
  transactionType: string;
  vehicleType: string;
  toName: string;
  toAddress: string;
  vehicleNo: string;
  goodsDetails: GoodsItem[];
}

export default function EwayBillPreview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings } = useSettingsContext();
  const [billData, setBillData] = useState<EwayBillData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    const fetchBillData = async () => {
      if (!id) return;
      try {
        const data = await getEwayBillById(id);
        setBillData(data);
      } catch (error) {
        console.error('Failed to fetch E-way bill:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchBillData();
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleEdit = () => {
    if (billData) {
      navigate(`/invoices/${billData.invoiceId}/ebay-bill`);
    }
  };

  const handleDeleteClick = () => {
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (id) {
      try {
        await deleteEwayBill(id);
        navigate('/eway-bills');
      } catch (error) {
        console.error('Failed to delete E-way bill:', error);
      }
    }
  };

  const handleSave = async () => {
    if (!billData) return;
    try {
      await createEwayBill(billData);
      alert('E-Way Bill saved successfully!');
    } catch (error) {
      console.error('Failed to save E-Way bill:', error);
      alert('Failed to save E-Way bill');
    }
  };

  const handleSaveAndPrint = async () => {
    if (!billData) return;
    try {
      await createEwayBill(billData);
      alert('E-Way Bill saved successfully!');
      window.print();
    } catch (error) {
      console.error('Failed to save E-Way bill:', error);
      alert('Failed to save E-Way bill');
    }
  };

  const handleCancel = () => {
    navigate('/eway-bills');
  };

  const calculateTotals = () => {
    if (!billData) return { taxable: 0, actual: 0, cgst: 0, sgst: 0, igst: 0, cess: 0, other: 0, total: 0 };
    const goodsTotals = billData.goodsDetails.reduce((sum, item) => {
      const taxableAmount = amountOrZero(item.taxableAmount);
      const taxes = getGoodsItemTaxAmounts(item);
      return {
        taxable: sum.taxable + taxableAmount,
        actual: sum.actual + taxableAmount + taxes.cgst + taxes.sgst + taxes.igst + taxes.cess,
        cgst: sum.cgst + taxes.cgst,
        sgst: sum.sgst + taxes.sgst,
        igst: sum.igst + taxes.igst,
        cess: sum.cess + taxes.cess,
      };
    }, { taxable: 0, actual: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 });
    const hasGoodsDetails = billData.goodsDetails.length > 0;
    const taxable = hasGoodsDetails
      ? goodsTotals.taxable
      : amountOrZero(billData.taxableAmount ?? billData.subtotal);
    const cgst = hasGoodsDetails ? goodsTotals.cgst : amountOrZero(billData.cgstAmount);
    const sgst = hasGoodsDetails ? goodsTotals.sgst : amountOrZero(billData.sgstAmount);
    const igst = hasGoodsDetails ? goodsTotals.igst : amountOrZero(billData.igstAmount);
    const cess = hasGoodsDetails ? goodsTotals.cess : amountOrZero(billData.cessAmount);
    const other = amountOrZero(billData.otherAmount);
    const actual = hasGoodsDetails
      ? goodsTotals.actual
      : taxable + cgst + sgst + igst + cess;

    return {
      taxable,
      actual,
      cgst,
      sgst,
      igst,
      cess,
      other,
      total: hasGoodsDetails
        ? actual + other
        : amountOrZero(billData.totalInvoiceAmount ?? billData.grandTotal)
    };
  };

  useEffect(() => {
    // Apply print styles
    const style = document.createElement('style');
    style.id = 'eway-print-styles';
    style.textContent = `
      @media print {
        @page {
          size: A4;
          margin: 0.5in;
        }
        body {
          margin: 0;
          padding: 0;
        }
        .no-print {
          display: none !important;
        }
        #eway-bill-preview {
          width: 100% !important;
        }
      }
    `;
    document.head.appendChild(style);

    return () => {
      const existingStyle = document.getElementById('eway-print-styles');
      if (existingStyle) {
        existingStyle.remove();
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <p>Loading...</p>
      </div>
    );
  }

  if (!billData) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <p>E-Way Bill not found</p>
        <Button onClick={() => navigate('/eway-bills')} className="mt-4">
          Back to E-Way Bills
        </Button>
      </div>
    );
  }

  const totals = calculateTotals();
  const generatedDate = new Date(billData.generatedDate).toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Action Bar */}
      <div className="bg-white border-b border-gray-300 p-4 flex justify-between items-center no-print">
        <h1 className="text-xl font-bold">E-Way Bill Preview</h1>
        <div className="flex gap-3 flex-wrap items-center">
          <Button onClick={handlePrint}>
            Print
          </Button>
          <Button variant="outline" onClick={handleCancel}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            Save
          </Button>
          <Button onClick={handleSaveAndPrint}>
            Save and Print
          </Button>
        </div>
      </div>

      {/* Preview Content */}
      <div className="p-8 flex justify-center">
        <div
          id="eway-bill-preview"
          className="bg-white border border-gray-300 rounded-lg p-6 max-w-5xl"
        >
          {/* e-Way Bill Header with QR Code */}
          <div className="flex justify-between items-start border-b-2 border-gray-800 pb-4 mb-4">
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-center">e-WAY BILL</h1>
            </div>
            <div className="w-24 h-24 bg-white border-2 border-gray-300 flex items-center justify-center">
              {settings.gstNumber && (
                <QRCodeSVG
                  value={settings.gstNumber}
                  size={80}
                  level="M"
                  includeMargin={false}
                />
              )}
            </div>
          </div>

          {/* e-Way Bill Details */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-sm">
            <div>
              <label className="font-semibold">eWay Bill No</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">{billData.ewayBillNo}</div>
            </div>
            <div>
              <label className="font-semibold">Generated Date</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">{generatedDate}</div>
            </div>
            <div>
              <label className="font-semibold">Generated By</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">{billData.generatedBy}</div>
            </div>
            <div>
              <label className="font-semibold">Valid Upto</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">
                {billData.validUpto ? new Date(billData.validUpto).toLocaleDateString('en-IN') : '-'}
              </div>
            </div>
          </div>

          {/* Transportation Details */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-sm">
            <div>
              <label className="font-semibold">Mode</label>
              <div className="mt-1 p-2 bg-gray-100 rounded capitalize">{billData.mode}</div>
            </div>
            <div>
              <label className="font-semibold">Type</label>
              <div className="mt-1 p-2 bg-gray-100 rounded capitalize">{billData.type.replace('_', ' ')}</div>
            </div>
            <div>
              <label className="font-semibold">Document Type</label>
              <div className="mt-1 p-2 bg-gray-100 rounded capitalize">{billData.documentType.replace('_', ' ')}</div>
            </div>
            <div>
              <label className="font-semibold">Transaction Type</label>
              <div className="mt-1 p-2 bg-gray-100 rounded capitalize">{billData.transactionType}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-sm">
            <div>
              <label className="font-semibold">Document No</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">{billData.documentNumber}</div>
            </div>
            <div>
              <label className="font-semibold">Document Date</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">
                {new Date(billData.documentDate).toLocaleDateString('en-IN')}
              </div>
            </div>
            <div>
              <label className="font-semibold">Vehicle Type</label>
              <div className="mt-1 p-2 bg-gray-100 rounded">{billData.vehicleType}</div>
            </div>
            <div>
              <label className="font-semibold">Status</label>
              <div className="mt-1 p-2 bg-gray-100 rounded capitalize">{billData.status}</div>
            </div>
          </div>

          {/* Address Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            {/* From Address */}
            <div className="border border-gray-300 rounded p-4">
              <h3 className="font-bold mb-3 text-lg border-b pb-2">FROM (Supplier)</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <label className="font-semibold">GSTIN</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{settings.gstNumber || 'N/A'}</div>
                </div>
                <div>
                  <label className="font-semibold">Name</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{settings.name}</div>
                </div>
                <div>
                  <label className="font-semibold">Address</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{settings.address}</div>
                </div>
              </div>
            </div>

            {/* To Address */}
            <div className="border border-gray-300 rounded p-4">
              <h3 className="font-bold mb-3 text-lg border-b pb-2">TO (Recipient)</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <label className="font-semibold">Name</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{billData.toName}</div>
                </div>
                <div>
                  <label className="font-semibold">Address</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{billData.toAddress}</div>
                </div>
                <div>
                  <label className="font-semibold">Vehicle No</label>
                  <div className="mt-1 p-2 bg-gray-100 rounded">{billData.vehicleNo}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Goods Details Table */}
          <div className="mb-6">
            <h3 className="font-bold mb-3 text-lg border-b pb-2">Goods Details</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-gray-300 p-2">HSN Code</th>
                    <th className="border border-gray-300 p-2">Product Name & Desc.</th>
                    <th className="border border-gray-300 p-2">Quantity</th>
                    <th className="border border-gray-300 p-2">Item Cost (Rs.)</th>
                    <th className="border border-gray-300 p-2">Actual Amount (Rs.)</th>
                    <th className="border border-gray-300 p-2">CGST Amt</th>
                    <th className="border border-gray-300 p-2">SGST Amt</th>
                    <th className="border border-gray-300 p-2">IGST Amt</th>
                    <th className="border border-gray-300 p-2">CESS Amt</th>
                    <th className="border border-gray-300 p-2">Final Amount (Rs.)</th>
                  </tr>
                </thead>
                <tbody>
                  {billData.goodsDetails.map((item, index) => {
                    const taxes = getGoodsItemTaxAmounts(item);
                    const taxableAmount = amountOrZero(item.taxableAmount);
                    const productCost = item.quantity > 0 ? taxableAmount / item.quantity : 0;
                    const actualAmount = taxableAmount + taxes.cgst + taxes.sgst + taxes.igst + taxes.cess;
                    return (
                      <tr key={index}>
                        <td className="border border-gray-300 p-2">{item.hsnCode}</td>
                        <td className="border border-gray-300 p-2">{item.productName}</td>
                        <td className="border border-gray-300 p-2">{formatAmount(item.quantity)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(productCost)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(taxableAmount)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(taxes.cgst)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(taxes.sgst)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(taxes.igst)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(taxes.cess)}</td>
                        <td className="border border-gray-300 p-2 text-right">{formatAmount(actualAmount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary of Amounts */}
          <div className="mb-6">
            <h3 className="font-bold mb-3 text-lg border-b pb-2">Summary of Amounts</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <tbody>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">Tot. Tax'ble Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.taxable.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">CGST Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.cgst.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">SGST Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.sgst.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">IGST Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.igst.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">CESS Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.cess.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 p-2 font-semibold">Other Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.other.toFixed(2)}</td>
                  </tr>
                  <tr className="font-bold text-lg">
                    <td className="border border-gray-300 p-2">Total Inv.Amt</td>
                    <td className="border border-gray-300 p-2 text-right">₹{totals.total.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* GST Barcode */}
          <div className="flex justify-center items-center mb-6">
            <div className="w-64 h-16 bg-white border-2 border-gray-300 flex items-center justify-center">
              {billData.ewayBillNo && (
                <Barcode
                  value={billData.ewayBillNo}
                  width={1.5}
                  height={50}
                  format="CODE128"
                  displayValue={true}
                  fontSize={12}
                  margin={5}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete E-Way Bill</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this E-Way bill? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConfirm} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
