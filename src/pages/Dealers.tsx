import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Clock3,
  CreditCard,
  Eye,
  FileText,
  History,
  Loader2,
  MapPin,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Store,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dealer,
  DealerAuditLog,
  DealerBalance,
  DealerInvoice,
  DealerInvoiceRequest,
  DealerInvoiceItem,
  DealerPayment,
  DealerPaymentRequest,
  DealerProductPriceAudit,
  DealerProductPriceAuditRequest,
  DealerRequest,
  Product,
  ProductPurchasePriceSummary,
} from '@/types';
import {
  apiPost,
  apiGet,
  cancelDealerInvoice,
  createDealer,
  createDealerInvoice,
  createDealerPayment,
  deleteDealer,
  getDealerAudits,
  getDealerBalance,
  getDealerInvoices,
  getDealerInvoice,
  getDealerInvoiceAudits,
  getDealerInvoicePayments,
  getDealerPayments,
  getDealerProductPriceSummary,
  getDealers,
  recordDealerProductPriceAudit,
  updateDealer,
  updateDealerInvoiceItems,
} from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

type PaymentMethod = 'cash' | 'card' | 'upi' | 'credit';
type Section = 'dealers' | 'invoices' | 'prices' | 'activity';
type DealerLedgerTab = 'overview' | 'invoices' | 'payments' | 'activity';

const paymentMethods: PaymentMethod[] = ['cash', 'card', 'upi', 'credit'];

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function dateTimeLocalValue(date = new Date()) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function dateLabel(value?: string) {
  return value ? formatDate(value) : '—';
}

function formatIndianNumberInput(value: string) {
  const sanitized = value.replace(/[^\d.]/g, '');
  const decimalIndex = sanitized.indexOf('.');
  const whole = decimalIndex === -1 ? sanitized : sanitized.slice(0, decimalIndex);
  const fraction = decimalIndex === -1 ? '' : sanitized.slice(decimalIndex + 1).replace(/\./g, '');
  const groupedWhole = whole.length > 3
    ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`
    : whole;
  return `${groupedWhole}${decimalIndex === -1 ? '' : `.${fraction}`}`;
}

function parseMoney(value: string) {
  const amount = Number(value.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : 0;
}

function StatusBadge({ status }: { status: DealerInvoice['status'] }) {
  const styles: Record<DealerInvoice['status'], string> = {
    unpaid: 'bg-amber-500/10 text-amber-700',
    partial: 'bg-blue-500/10 text-blue-700',
    paid: 'bg-emerald-500/10 text-emerald-700',
    cancelled: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ${styles[status]}`}>
      {status}
    </span>
  );
}

function MetricCard({
  label,
  value,
  caption,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  icon: typeof Users;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{caption}</p>
        </div>
        <div className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></div>
      </div>
    </div>
  );
}

export default function Dealers() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>('dealers');
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [invoices, setInvoices] = useState<DealerInvoice[]>([]);
  const [payments, setPayments] = useState<DealerPayment[]>([]);
  const [audits, setAudits] = useState<DealerAuditLog[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [dealerDialog, setDealerDialog] = useState(false);
  const [editingDealer, setEditingDealer] = useState<Dealer | null>(null);
  const [deletingDealer, setDeletingDealer] = useState<Dealer | null>(null);
  const [cancelingInvoice, setCancelingInvoice] = useState<DealerInvoice | null>(null);
  const [invoiceDialog, setInvoiceDialog] = useState(false);
  const [itemsInvoice, setItemsInvoice] = useState<DealerInvoice | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<{ dealer: Dealer; invoice?: DealerInvoice } | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<DealerInvoice | null>(null);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [priceSummary, setPriceSummary] = useState<ProductPurchasePriceSummary | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [quoteDialog, setQuoteDialog] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [dealerResult, invoiceResult, paymentResult, auditResult, productResult] = await Promise.allSettled([
      getDealers(),
      getDealerInvoices(),
      getDealerPayments(),
      getDealerAudits(),
      apiGet<Product[]>('/api/products'),
    ]);
    const nextErrors: string[] = [];
    if (dealerResult.status === 'fulfilled') setDealers(dealerResult.value ?? []);
    else nextErrors.push(`Dealers: ${messageOf(dealerResult.reason)}`);
    if (invoiceResult.status === 'fulfilled') setInvoices(invoiceResult.value ?? []);
    else nextErrors.push(`Invoices: ${messageOf(invoiceResult.reason)}`);
    if (paymentResult.status === 'fulfilled') setPayments(paymentResult.value ?? []);
    else nextErrors.push(`Payments: ${messageOf(paymentResult.reason)}`);
    if (auditResult.status === 'fulfilled') setAudits(auditResult.value ?? []);
    else nextErrors.push(`Audit log: ${messageOf(auditResult.reason)}`);
    if (productResult.status === 'fulfilled') {
      const loadedProducts = productResult.value ?? [];
      setProducts(loadedProducts);
      setSelectedProductId((current) => current || loadedProducts[0]?.id || '');
    } else nextErrors.push(`Products: ${messageOf(productResult.reason)}`);
    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!selectedProductId) {
      setPriceSummary(null);
      return;
    }
    let active = true;
    setPriceLoading(true);
    setPriceError('');
    getDealerProductPriceSummary(selectedProductId)
      .then((summary) => {
        if (active) setPriceSummary(summary);
      })
      .catch((error: unknown) => {
        if (active) {
          setPriceSummary(null);
          setPriceError(messageOf(error));
        }
      })
      .finally(() => {
        if (active) setPriceLoading(false);
      });
    return () => { active = false; };
  }, [selectedProductId]);

  const filteredDealers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return dealers;
    return dealers.filter((dealer) =>
      [dealer.name, dealer.shopName, dealer.phone, dealer.city, dealer.gstNumber]
        .some((value) => value?.toLowerCase().includes(query))
    );
  }, [dealers, search]);

  const outstanding = dealers.reduce((total, dealer) => total + (dealer.balance || 0), 0);
  const openInvoices = invoices.filter((invoice) => invoice.status === 'unpaid' || invoice.status === 'partial').length;
  const paidThisMonth = payments
    .filter((payment) => {
      const date = new Date(payment.paymentDate);
      const now = new Date();
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    })
    .reduce((total, payment) => total + payment.amount, 0);

  const saveDealer = async (request: DealerRequest) => {
    try {
      if (editingDealer) await updateDealer(editingDealer.id, request);
      else await createDealer(request);
      toast({ title: editingDealer ? 'Dealer updated' : 'Dealer created', description: 'Dealer details have been saved.' });
      setDealerDialog(false);
      setEditingDealer(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not save dealer', description: messageOf(error), variant: 'destructive' });
    }
  };

  const removeDealer = async () => {
    if (!deletingDealer) return;
    try {
      await deleteDealer(deletingDealer.id);
      toast({ title: 'Dealer deleted', description: `${deletingDealer.name} was removed.` });
      setDeletingDealer(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not delete dealer', description: messageOf(error), variant: 'destructive' });
    }
  };

  const saveInvoice = async (payload: DealerInvoiceRequest) => {
    try {
      await createDealerInvoice(payload);
      toast({ title: 'Purchase invoice created', description: 'The dealer balance has been updated.' });
      setInvoiceDialog(false);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not create invoice', description: messageOf(error), variant: 'destructive' });
    }
  };

  const createProductForPurchase = async (payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
    const product = await apiPost<Product>('/api/products', payload);
    setProducts((current) => [...current, product]);
    return product;
  };

  const saveItems = async (
    invoice: DealerInvoice,
    items: DealerInvoiceItem[],
    recalculateTotal: boolean,
    updateStock: boolean,
    replace: boolean,
  ) => {
    try {
      await updateDealerInvoiceItems(invoice.id, { items, recalculateTotal, updateStock }, replace);
      toast({ title: 'Invoice products saved', description: 'Purchase price history has been recorded.' });
      setItemsInvoice(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not save invoice products', description: messageOf(error), variant: 'destructive' });
    }
  };

  const makePayment = async (payload: DealerPaymentRequest, invoiceId?: string) => {
    try {
      await createDealerPayment(payload, invoiceId);
      toast({ title: 'Payment recorded', description: 'The dealer balance and payment history have been updated.' });
      setPaymentTarget(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not record payment', description: messageOf(error), variant: 'destructive' });
    }
  };

  const cancelInvoice = async () => {
    if (!cancelingInvoice) return;
    try {
      await cancelDealerInvoice(cancelingInvoice.id);
      toast({ title: 'Invoice cancelled', description: `${cancelingInvoice.invoiceNumber} was cancelled.` });
      setCancelingInvoice(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not cancel invoice', description: messageOf(error), variant: 'destructive' });
    }
  };

  const recordQuote = async (payload: DealerProductPriceAuditRequest) => {
    try {
      await recordDealerProductPriceAudit(payload);
      setQuoteDialog(false);
      toast({ title: 'Price history updated', description: 'The dealer quote is now part of this product’s history.' });
    } catch (error) {
      toast({ title: 'Could not record price quote', description: messageOf(error), variant: 'destructive' });
      return;
    }

    if (selectedProductId) {
      try {
        setPriceSummary(await getDealerProductPriceSummary(selectedProductId));
        setPriceError('');
      } catch (error) {
        setPriceError(`Price was saved, but history could not be refreshed: ${messageOf(error)}`);
      }
    }
  };

  const openDealerForm = (dealer?: Dealer) => {
    setEditingDealer(dealer ?? null);
    setDealerDialog(true);
  };

  const startPayment = (dealer: Dealer, invoice?: DealerInvoice) => setPaymentTarget({ dealer, invoice });
  const openDealerLedger = (dealer: Dealer, tab: DealerLedgerTab = 'overview') => {
    navigate(`/dealers/${dealer.id}${tab === 'overview' ? '' : `?tab=${tab}`}`);
  };

  return (
    <MainLayout>
      <PageHeader
        title="Dealers"
        description="Track supplier purchases, outstanding balances, payments, and changing product costs."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" onClick={() => setInvoiceDialog(true)}>
              <FileText size={17} /> New purchase
            </Button>
            <Button className="gap-2" onClick={() => openDealerForm()}>
              <Plus size={18} /> Add dealer
            </Button>
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total dealers" value={String(dealers.length)} caption="Supplier accounts" icon={Users} tone="bg-primary/10 text-primary" />
        <MetricCard label="Outstanding balance" value={formatCurrency(outstanding)} caption="Amount currently owed" icon={Wallet} tone="bg-amber-500/10 text-amber-700" />
        <MetricCard label="Open invoices" value={String(openInvoices)} caption="Unpaid or partially paid" icon={FileText} tone="bg-blue-500/10 text-blue-700" />
        <MetricCard label="Paid this month" value={formatCurrency(paidThisMonth)} caption="Dealer payments recorded" icon={CreditCard} tone="bg-emerald-500/10 text-emerald-700" />
      </div>

      {errors.length > 0 && (
        <div role="alert" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p className="font-medium">Some dealer data could not be loaded.</p>
          <ul className="mt-1 list-inside list-disc">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}

      <Tabs value={section} onValueChange={(value) => setSection(value as Section)} className="space-y-5">
        <div className="overflow-x-auto">
          <TabsList className="h-auto min-w-max">
            <TabsTrigger value="dealers" className="gap-2"><Store size={15} /> Dealers</TabsTrigger>
            <TabsTrigger value="invoices" className="gap-2"><FileText size={15} /> Purchase invoices</TabsTrigger>
            <TabsTrigger value="prices" className="gap-2"><History size={15} /> Product price history</TabsTrigger>
            <TabsTrigger value="activity" className="gap-2"><Clock3 size={15} /> Balance activity</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="dealers" className="mt-0">
          <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Supplier accounts</h2>
              <p className="text-sm text-muted-foreground">Review balances and manage each dealer ledger.</p>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, shop, city..." className="pl-9" />
            </div>
          </div>
          {loading && dealers.length === 0 ? <LoadingState /> : filteredDealers.length ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px]">
                  <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-5 py-3">Dealer</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3 text-right">Purchased</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Outstanding</th>
                      <th className="px-4 py-3">Last activity</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDealers.map((dealer) => (
                      <tr key={dealer.id} className="border-t border-border hover:bg-muted/20">
                        <td className="px-5 py-4">
                          <button className="text-left" onClick={() => openDealerLedger(dealer)}>
                            <span className="block font-medium hover:text-primary">{dealer.name}</span>
                            <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                              <Building2 size={12} /> {dealer.shopName || 'Shop not specified'}
                              {dealer.city && <><span>·</span><MapPin size={11} /> {dealer.city}</>}
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-4 text-sm">
                          <span className="block">{dealer.phone || '—'}</span>
                          <span className="text-xs text-muted-foreground">{dealer.email || ''}</span>
                        </td>
                        <td className="px-4 py-4 text-right text-sm">{formatCurrency(dealer.totalPurchased || 0)}</td>
                        <td className="px-4 py-4 text-right text-sm text-emerald-700">{formatCurrency(dealer.totalPaid || 0)}</td>
                        <td className="px-4 py-4 text-right font-semibold">{formatCurrency(dealer.balance || 0)}</td>
                        <td className="px-4 py-4 text-sm text-muted-foreground">{dateLabel(dealer.lastInvoiceDate || dealer.lastPaymentDate)}</td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" onClick={() => openDealerLedger(dealer)}>Ledger</Button>
                            <Button variant="ghost" size="icon" title="View all invoices" aria-label={`View all invoices for ${dealer.name}`} onClick={() => openDealerLedger(dealer, 'invoices')}><FileText size={16} /></Button>
                            <Button variant="ghost" size="icon" title="Record payment" onClick={() => startPayment(dealer)}><Wallet size={16} /></Button>
                            <Button variant="ghost" size="icon" title="Edit dealer" onClick={() => openDealerForm(dealer)}><Pencil size={16} /></Button>
                            <Button variant="ghost" size="icon" title="Delete dealer" className="text-destructive" onClick={() => setDeletingDealer(dealer)}><Trash2 size={16} /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : <EmptyState icon={Store} title={search ? 'No dealers match your search' : 'No dealers yet'} text={search ? 'Try another name, shop, or city.' : 'Add a dealer to start recording purchases and balances.'} />}
        </TabsContent>

        <TabsContent value="invoices" className="mt-0">
          <SectionHeading title="Dealer purchase invoices" description="Invoices add to the amount owed; payments are recorded separately." action={<Button onClick={() => setInvoiceDialog(true)} className="gap-2"><Plus size={16} /> New invoice</Button>} />
          <InvoiceTable
            invoices={invoices.filter((invoice) => !search || `${invoice.invoiceNumber} ${invoice.dealerName} ${invoice.dealerBillNumber || ''}`.toLowerCase().includes(search.toLowerCase()))}
            dealers={dealers}
            onAddItems={setItemsInvoice}
            onPay={startPayment}
            onCancel={setCancelingInvoice}
            onView={setDetailInvoice}
          />
        </TabsContent>

        <TabsContent value="prices" className="mt-0">
          <SectionHeading title="Product purchase price history" description="Compare dealer quotes over time. The newest purchase price appears first." action={<Button variant="outline" disabled={!selectedProductId} onClick={() => setQuoteDialog(true)} className="gap-2"><Plus size={16} /> Record dealer quote</Button>} />
          <div className="mb-4 max-w-md space-y-2">
            <Label htmlFor="price-product">Product</Label>
            <Select value={selectedProductId} onValueChange={setSelectedProductId}>
              <SelectTrigger id="price-product"><SelectValue placeholder="Choose a product" /></SelectTrigger>
              <SelectContent>
                {products.map((product) => <SelectItem key={product.id} value={product.id}>{product.name}{product.code ? ` · ${product.code}` : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {priceLoading ? <LoadingState /> : priceError ? <ErrorPanel message={priceError} /> : priceSummary ? (
            <>
              <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <SmallStat label="Current cost" value={formatCurrency(priceSummary.currentCostPrice || 0)} />
                <SmallStat label="Lowest recorded" value={formatCurrency(priceSummary.lowestPrice || 0)} />
                <SmallStat label="Highest recorded" value={formatCurrency(priceSummary.highestPrice || 0)} />
                <SmallStat label="Average purchase" value={formatCurrency(priceSummary.averagePrice || 0)} />
                <SmallStat label="Price changes" value={String(priceSummary.priceChangeCount || 0)} />
              </div>
              <PriceHistoryTable audits={priceSummary.audits || []} />
            </>
          ) : <EmptyState icon={History} title="Select a product" text="Choose a product to see its dealer purchase prices and complete history." />}
        </TabsContent>

        <TabsContent value="activity" className="mt-0">
          <SectionHeading title="Dealer balance activity" description="Chronological audit of invoices, payments, and balance adjustments." />
          <AuditTable audits={audits} />
          <div className="mt-8">
            <SectionHeading title="Recent dealer payments" description="Every payment includes its date, method, reference, and resulting balance." />
            <PaymentTable payments={payments} />
          </div>
        </TabsContent>
      </Tabs>

      <DealerFormDialog open={dealerDialog} dealer={editingDealer} onOpenChange={setDealerDialog} onSave={saveDealer} />
      <InvoiceFormDialog open={invoiceDialog} dealers={dealers} products={products} onOpenChange={setInvoiceDialog} onSave={saveInvoice} onCreateProduct={createProductForPurchase} />
      <InvoiceItemsDialog invoice={itemsInvoice} products={products} onClose={() => setItemsInvoice(null)} onSave={saveItems} />
      <PaymentDialog target={paymentTarget} onClose={() => setPaymentTarget(null)} onSave={makePayment} />
      <InvoiceDetailDialog invoice={detailInvoice} onClose={() => setDetailInvoice(null)} />
      <QuoteDialog open={quoteDialog} productId={selectedProductId} dealers={dealers} onClose={() => setQuoteDialog(false)} onSave={recordQuote} />

      <AlertDialog open={!!deletingDealer} onOpenChange={(open) => !open && setDeletingDealer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete dealer?</AlertDialogTitle>
            <AlertDialogDescription>
              Delete {deletingDealer?.name}? Dealers with invoices or payments may not be removable.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep dealer</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={removeDealer}>Delete dealer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!cancelingInvoice} onOpenChange={(open) => !open && setCancelingInvoice(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel purchase invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              Cancel {cancelingInvoice?.invoiceNumber}? Its unpaid balance will be reversed. Existing payments remain in the payment history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invoice</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={cancelInvoice}>Cancel invoice</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}

function SectionHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted-foreground">{description}</p></div>
      {action}
    </div>
  );
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-border bg-card px-4 py-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>;
}

function LoadingState() {
  return <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading dealer data…</div>;
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Store; title: string; text: string }) {
  return <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-5 text-center"><div className="mb-3 rounded-full bg-muted p-3"><Icon className="h-6 w-6 text-muted-foreground" /></div><h3 className="font-medium">{title}</h3><p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p></div>;
}

function ErrorPanel({ message }: { message: string }) {
  return <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{message}</div>;
}

function DealerFormDialog({
  open,
  dealer,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  dealer: Dealer | null;
  onOpenChange: (open: boolean) => void;
  onSave: (request: DealerRequest) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [form, setForm] = useState<DealerRequest>({ name: '', phone: '', isActive: true });

  useEffect(() => {
    setForm(dealer ? {
      name: dealer.name,
      phone: dealer.phone || '',
      shopName: dealer.shopName,
      email: dealer.email,
      address: dealer.address,
      city: dealer.city,
      gstNumber: dealer.gstNumber,
      isActive: dealer.isActive,
      notes: dealer.notes,
    } : { name: '', phone: '', isActive: true });
    setPhoneError('');
  }, [dealer, open]);

  const set = (key: keyof DealerRequest, value: string | number | boolean) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const phone = form.phone.trim();
    if (!phone) {
      setPhoneError('Phone number is required.');
      return;
    }
    setSaving(true);
    await onSave({ ...form, phone });
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{dealer ? 'Edit dealer' : 'Add a dealer'}</DialogTitle><DialogDescription>Keep supplier contact details and account information in one place.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact name *"><Input required value={form.name || ''} onChange={(event) => set('name', event.target.value)} /></Field>
            <Field label="Shop name"><Input value={form.shopName || ''} onChange={(event) => set('shopName', event.target.value)} /></Field>
            <Field label="Phone number *"><Input required type="tel" autoComplete="tel" value={form.phone} aria-invalid={!!phoneError} onChange={(event) => { set('phone', event.target.value); setPhoneError(''); }} /></Field>
            <Field label="Email"><Input type="email" value={form.email || ''} onChange={(event) => set('email', event.target.value)} /></Field>
            <Field label="City"><Input value={form.city || ''} onChange={(event) => set('city', event.target.value)} /></Field>
            <Field label="GST number"><Input value={form.gstNumber || ''} onChange={(event) => set('gstNumber', event.target.value)} /></Field>
            {!dealer && <Field label="Opening balance"><MoneyInput value={form.initialBalance === undefined ? '' : String(form.initialBalance)} onChange={(value) => setForm((current) => ({ ...current, initialBalance: value ? parseMoney(value) : undefined }))} /></Field>}
            <Field label="Account status"><Select value={form.isActive === false ? 'inactive' : 'active'} onValueChange={(value) => set('isActive', value === 'active')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select></Field>
          </div>
          {phoneError && <p role="alert" className="text-sm text-destructive">{phoneError}</p>}
          <Field label="Address"><Textarea rows={2} value={form.address || ''} onChange={(event) => set('address', event.target.value)} /></Field>
          <Field label="Notes"><Textarea rows={2} value={form.notes || ''} onChange={(event) => set('notes', event.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={saving} type="submit">{saving ? 'Saving…' : dealer ? 'Save changes' : 'Create dealer'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceFormDialog({
  open,
  dealers,
  products,
  onOpenChange,
  onSave,
  onCreateProduct,
}: {
  open: boolean;
  dealers: Dealer[];
  products: Product[];
  onOpenChange: (open: boolean) => void;
  onSave: (payload: DealerInvoiceRequest) => Promise<void>;
  onCreateProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Product>;
}) {
  const [dealerId, setDealerId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(dateTimeLocalValue());
  const [billNumber, setBillNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{ productId: string; quantity: string; unitPrice: string }>>([]);
  const [updateStock, setUpdateStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const itemsTotal = items.reduce((total, item) => total + Number(item.quantity || 0) * parseMoney(item.unitPrice), 0);
  const invoiceTotal = items.length ? itemsTotal : parseMoney(amount);

  useEffect(() => {
    if (open) {
      setDealerId(dealers[0]?.id || '');
      setInvoiceDate(dateTimeLocalValue());
      setBillNumber('');
      setAmount('');
      setPaid('');
      setMethod('cash');
      setNotes('');
      setItems([]);
      setUpdateStock(true);
    }
  }, [open, dealers]);

  const addItem = () => setItems((current) => [...current, { productId: '', quantity: '1', unitPrice: '' }]);
  const updateItem = (index: number, field: 'productId' | 'quantity' | 'unitPrice', value: string) => {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      if (field === 'productId') {
        const product = products.find((candidate) => candidate.id === value);
        return { ...item, productId: value, unitPrice: product ? String(product.originalAmount ?? 0) : '' };
      }
      return { ...item, [field]: value };
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const amountPaid = parseMoney(paid);
    if (invoiceTotal <= 0 || amountPaid > invoiceTotal) return;
    setSaving(true);
    const payload: DealerInvoiceRequest = {
      dealerId,
      invoiceDate: new Date(invoiceDate).toISOString(),
      amountPaid,
      isPaid: amountPaid >= invoiceTotal,
      paymentMethod: method,
      notes: notes.trim() || undefined,
      dealerBillNumber: billNumber.trim() || undefined,
      ...(items.length > 0
        ? {
          items: items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            unitPrice: parseMoney(item.unitPrice),
          })),
          updateStock,
        }
        : { totalAmount: invoiceTotal }),
    };
    await onSave(payload);
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Record purchase invoice</DialogTitle><DialogDescription>Add products from this purchase or record an amount-only invoice and add products later.</DialogDescription></DialogHeader>
        {dealers.length ? <form onSubmit={submit} className="space-y-4">
          <Field label="Dealer *"><Select value={dealerId} onValueChange={setDealerId}><SelectTrigger><SelectValue placeholder="Choose dealer" /></SelectTrigger><SelectContent>{dealers.map((dealer) => <SelectItem key={dealer.id} value={dealer.id}>{dealer.name}{dealer.shopName ? ` · ${dealer.shopName}` : ''}</SelectItem>)}</SelectContent></Select></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Invoice date *"><Input type="datetime-local" required value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} /></Field>
            <Field label="Dealer bill number"><Input value={billNumber} onChange={(event) => setBillNumber(event.target.value)} placeholder="Optional" /></Field>
            <Field label="Paid at creation"><MoneyInput value={paid} onChange={setPaid} /></Field>
            <Field label="Payment method"><PaymentMethodSelect value={method} onChange={setMethod} /></Field>
          </div>

          <section className="space-y-3 rounded-xl border border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div><h3 className="font-medium">Items</h3><p className="text-sm text-muted-foreground">Unit price defaults to the product cost price. Adjust it to match the dealer’s quote.</p></div>
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setProductDialogOpen(true)} className="gap-1"><Plus size={15} /> Add product</Button>
                <Button type="button" variant="outline" size="sm" onClick={addItem} disabled={products.length === 0} className="gap-1"><Plus size={15} /> Add item</Button>
              </div>
            </div>
            {items.length > 0 ? (
              <div className="space-y-3">
                {items.map((item, index) => {
                  const product = products.find((candidate) => candidate.id === item.productId);
                  const lineTotal = Number(item.quantity || 0) * parseMoney(item.unitPrice);
                  return (
                    <div key={index} className="grid gap-3 rounded-lg bg-muted/30 p-3 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-5">
                        <Field label="Product *">
                          <Select value={item.productId} onValueChange={(value) => updateItem(index, 'productId', value)}>
                            <SelectTrigger><SelectValue placeholder="Choose a product" /></SelectTrigger>
                            <SelectContent>{products.map((productOption) => <SelectItem key={productOption.id} value={productOption.id}>{productOption.name}{productOption.code ? ` · ${productOption.code}` : ''}</SelectItem>)}</SelectContent>
                          </Select>
                        </Field>
                        {product && <p className="mt-1 text-xs text-muted-foreground">Cost {formatCurrency(product.originalAmount)} · Selling {formatCurrency(product.price)}</p>}
                      </div>
                      <div className="sm:col-span-2"><Field label="Quantity"><Input required type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} /></Field></div>
                      <div className="sm:col-span-3"><Field label="Unit price"><MoneyInput required value={item.unitPrice} onChange={(value) => updateItem(index, 'unitPrice', value)} /></Field></div>
                      <div className="sm:col-span-2">
                        <p className="text-xs text-muted-foreground">Line total</p>
                        <p className="font-semibold">{formatCurrency(lineTotal)}</p>
                        <Button type="button" variant="ghost" size="sm" className="h-7 px-0 text-destructive" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button>
                      </div>
                    </div>
                  );
                })}
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={updateStock} onChange={(event) => setUpdateStock(event.target.checked)} /> Add purchased quantities to inventory</label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                <Field label="Invoice total *"><MoneyInput required value={amount} onChange={setAmount} /></Field>
                {products.length === 0 && <p className="text-sm text-muted-foreground">No products available. You can still create an amount-only invoice.</p>}
              </div>
            )}
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-sm font-medium">Invoice total</span>
              <span className="text-lg font-semibold">{formatCurrency(invoiceTotal)}</span>
            </div>
          </section>

          {parseMoney(paid) > invoiceTotal && <p className="text-sm text-destructive">Paid amount cannot exceed the invoice total.</p>}
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={saving || !dealerId || invoiceTotal <= 0 || parseMoney(paid) > invoiceTotal || items.some((item) => !item.productId || Number(item.quantity) <= 0)}>{saving ? 'Saving…' : 'Create invoice'}</Button></DialogFooter>
        </form> : <EmptyState icon={Store} title="Add a dealer first" text="A purchase invoice must belong to a dealer account." />}
      </DialogContent>
      <QuickProductDialog
        open={productDialogOpen}
        onOpenChange={setProductDialogOpen}
        onSave={onCreateProduct}
        onCreated={(product) => setItems((current) => [...current, {
          productId: product.id,
          quantity: '1',
          unitPrice: String(product.originalAmount || 0),
        }])}
      />
    </Dialog>
  );
}

function QuickProductDialog({
  open,
  onOpenChange,
  onSave,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Product>;
  onCreated: (product: Product) => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [unit, setUnit] = useState('piece');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setCode('');
      setPrice('');
      setCost('');
      setUnit('piece');
    }
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const sellingPrice = parseMoney(price);
    if (!name.trim() || !code.trim() || sellingPrice <= 0) return;
    setSaving(true);
    try {
      const product = await onSave({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        barcode: '',
        price: sellingPrice,
        sellingAmount: sellingPrice,
        originalAmount: parseMoney(cost),
        stock: 0,
        unit: unit.trim() || 'piece',
        gstPercentage: 0,
        category: '',
        pricingType: 'standard',
      });
      onCreated(product);
      onOpenChange(false);
    } catch (error) {
      toast({ title: 'Could not add product', description: messageOf(error), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add product to inventory</DialogTitle><DialogDescription>The new product will be added to this purchase invoice.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Product name *"><Input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Product code *"><Input required value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Selling price *"><MoneyInput required value={price} onChange={setPrice} /></Field>
            <Field label="Purchase cost"><MoneyInput value={cost} onChange={setCost} /></Field>
            <Field label="Unit"><Input value={unit} onChange={(event) => setUnit(event.target.value)} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create and add'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceItemsDialog({
  invoice,
  products,
  onClose,
  onSave,
}: {
  invoice: DealerInvoice | null;
  products: Product[];
  onClose: () => void;
  onSave: (invoice: DealerInvoice, items: DealerInvoiceItem[], recalculate: boolean, updateStock: boolean, replace: boolean) => Promise<void>;
}) {
  const [rows, setRows] = useState<Array<{ productId: string; quantity: string; unitPrice: string; notes: string }>>([]);
  const [recalculate, setRecalculate] = useState(false);
  const [updateStock, setUpdateStock] = useState(false);
  const [replace, setReplace] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows([]);
    setRecalculate(false);
    setUpdateStock(false);
    setReplace(false);
  }, [invoice]);

  const addRow = () => setRows((current) => [...current, { productId: '', quantity: '1', unitPrice: '', notes: '' }]);
  const updateRow = (index: number, key: 'productId' | 'quantity' | 'unitPrice' | 'notes', value: string) => {
    setRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      if (key === 'productId') {
        const product = products.find((candidate) => candidate.id === value);
        return { ...row, productId: value, unitPrice: product ? String(product.originalAmount || 0) : row.unitPrice };
      }
      return { ...row, [key]: value };
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!invoice) return;
    const itemPayload = rows.map((row) => ({
      productId: row.productId,
      quantity: Number(row.quantity),
      unitPrice: parseMoney(row.unitPrice),
      notes: row.notes.trim() || undefined,
    }));
    setSaving(true);
    await onSave(invoice, itemPayload, recalculate, updateStock, replace);
    setSaving(false);
  };

  return (
    <Dialog open={!!invoice} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Add products to {invoice?.invoiceNumber}</DialogTitle><DialogDescription>Record product, quantity, and this dealer’s purchase price. Each line is saved to product price history.</DialogDescription></DialogHeader>
        {invoice && <>
          {invoice.items?.length > 0 && (
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="mb-2 text-sm font-medium">Current invoice lines</p>
              {invoice.items.map((item) => (
                <div key={item.id || `${item.productId}-${item.unitPrice}`} className="flex justify-between gap-3 py-1 text-sm">
                  <span>{item.productName} · {item.quantity} × {formatCurrency(item.unitPrice)}{item.previousPrice !== undefined && <span className="ml-2 text-xs text-muted-foreground">Previous: {formatCurrency(item.previousPrice)}</span>}</span>
                  <span>{formatCurrency(item.totalAmount ?? item.quantity * item.unitPrice)}</span>
                </div>
              ))}
              <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />Replace existing products instead of adding to them</label>
            </div>
          )}
          <form onSubmit={submit} className="space-y-4">
            {rows.map((row, index) => (
              <div key={index} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5"><Field label="Product *"><Select value={row.productId} onValueChange={(value) => updateRow(index, 'productId', value)}><SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger><SelectContent>{products.map((product) => <SelectItem key={product.id} value={product.id}>{product.name}{product.code ? ` · ${product.code}` : ''}</SelectItem>)}</SelectContent></Select></Field></div>
                <div className="sm:col-span-2"><Field label="Quantity"><Input required type="number" min="0.01" step="0.01" value={row.quantity} onChange={(event) => updateRow(index, 'quantity', event.target.value)} /></Field></div>
                <div className="sm:col-span-3"><Field label="Unit price"><MoneyInput required value={row.unitPrice} onChange={(value) => updateRow(index, 'unitPrice', value)} /></Field></div>
                <Button type="button" variant="ghost" className="text-destructive sm:col-span-2" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                <div className="sm:col-span-12"><Input aria-label="Line notes" placeholder="Line notes (optional)" value={row.notes} onChange={(event) => updateRow(index, 'notes', event.target.value)} /></div>
              </div>
            ))}
            {products.length === 0 && <p className="text-sm text-muted-foreground">No products found. Add products before entering invoice items.</p>}
            <Button type="button" variant="outline" onClick={addRow} disabled={!products.length} className="gap-2"><Plus size={15} /> Add product line</Button>
            <div className="space-y-2 rounded-lg bg-muted/30 p-3 text-sm">
              <label className="flex items-start gap-2"><input type="checkbox" checked={recalculate} onChange={(event) => setRecalculate(event.target.checked)} /><span><b>Recalculate invoice total</b><span className="block text-xs text-muted-foreground">Replace the invoice amount with the sum of its product lines.</span></span></label>
              <label className="flex items-start gap-2"><input type="checkbox" checked={updateStock} onChange={(event) => setUpdateStock(event.target.checked)} /><span><b>Increase product stock</b><span className="block text-xs text-muted-foreground">Update inventory for the quantities received.</span></span></label>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Close</Button><Button type="submit" disabled={saving || rows.length === 0 || rows.some((row) => !row.productId || Number(row.quantity) <= 0)}>{saving ? 'Saving…' : replace ? 'Replace invoice products' : 'Save products'}</Button></DialogFooter>
          </form>
        </>}
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  target,
  onClose,
  onSave,
}: {
  target: { dealer: Dealer; invoice?: DealerInvoice } | null;
  onClose: () => void;
  onSave: (payload: DealerPaymentRequest, invoiceId?: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paymentDate, setPaymentDate] = useState(dateTimeLocalValue());
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      setAmount(target.invoice ? String(target.invoice.balance) : '');
      setMethod('cash');
      setPaymentDate(dateTimeLocalValue());
      setReferenceNumber('');
      setNotes('');
    }
  }, [target]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!target) return;
    setSaving(true);
    await onSave({
      dealerId: target.dealer.id,
      dealerInvoiceId: target.invoice?.id,
      amount: parseMoney(amount),
      paymentMethod: method,
      paymentDate: new Date(paymentDate).toISOString(),
      referenceNumber: referenceNumber.trim() || undefined,
      notes: notes.trim() || undefined,
    }, target.invoice?.id);
    setSaving(false);
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{target?.invoice ? 'Pay invoice' : 'Record dealer payment'}</DialogTitle><DialogDescription>{target?.dealer.name}{target?.invoice ? ` · ${target.invoice.invoiceNumber}` : ' · Payment will be allocated to outstanding invoices in FIFO order.'}</DialogDescription></DialogHeader>
        {target && <form onSubmit={submit} className="space-y-4">
          {target.invoice && <div className="rounded-lg bg-muted/40 p-3 text-sm"><div className="flex justify-between"><span>Invoice balance</span><b>{formatCurrency(target.invoice.balance)}</b></div></div>}
          <Field label="Payment amount *"><MoneyInput required value={amount} onChange={setAmount} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Payment method"><PaymentMethodSelect value={method} onChange={setMethod} /></Field>
            <Field label="Payment date *"><Input required type="datetime-local" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></Field>
          </div>
          <Field label="Reference number"><Input value={referenceNumber} onChange={(event) => setReferenceNumber(event.target.value)} placeholder="Transaction or cheque number" /></Field>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving || parseMoney(amount) <= 0 || (!!target.invoice && parseMoney(amount) > target.invoice.balance)}>{saving ? 'Recording…' : 'Record payment'}</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
  );
}

function QuoteDialog({
  open,
  productId,
  dealers,
  onClose,
  onSave,
}: {
  open: boolean;
  productId: string;
  dealers: Dealer[];
  onClose: () => void;
  onSave: (payload: DealerProductPriceAuditRequest) => Promise<void>;
}) {
  const [dealerId, setDealerId] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(dateTimeLocalValue());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDealerId(dealers[0]?.id || '');
      setNewPrice('');
      setQuantity('');
      setPurchaseDate(dateTimeLocalValue());
      setNotes('');
    }
  }, [open, dealers]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave({
      productId,
      dealerId,
      newPrice: parseMoney(newPrice),
      quantity: quantity ? Number(quantity) : undefined,
      purchaseDate: new Date(purchaseDate).toISOString(),
      notes: notes.trim() || undefined,
    });
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Record a dealer quote</DialogTitle><DialogDescription>Save a quoted or purchased price even when there is no invoice yet.</DialogDescription></DialogHeader>
        {dealers.length ? <form onSubmit={submit} className="space-y-4">
          <Field label="Dealer *"><Select value={dealerId} onValueChange={setDealerId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{dealers.map((dealer) => <SelectItem key={dealer.id} value={dealer.id}>{dealer.name}</SelectItem>)}</SelectContent></Select></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quoted unit price *"><MoneyInput required value={newPrice} onChange={setNewPrice} /></Field>
            <Field label="Quantity"><Input type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
            <Field label="Quote / purchase date"><Input type="datetime-local" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} /></Field>
          </div>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={saving || !dealerId} type="submit">{saving ? 'Saving…' : 'Save price'}</Button></DialogFooter>
        </form> : <EmptyState icon={Store} title="Add a dealer first" text="A price quote must be associated with a dealer." />}
      </DialogContent>
    </Dialog>
  );
}

export function DealerLedgerPage() {
  const { dealerId } = useParams<{ dealerId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<DealerLedgerTab>(
    requestedTab === 'invoices' || requestedTab === 'payments' || requestedTab === 'activity' ? requestedTab : 'overview'
  );
  const [dealer, setDealer] = useState<Dealer | null>(null);
  const [balance, setBalance] = useState<DealerBalance | null>(null);
  const [invoices, setInvoices] = useState<DealerInvoice[]>([]);
  const [payments, setPayments] = useState<DealerPayment[]>([]);
  const [audits, setAudits] = useState<DealerAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailInvoice, setDetailInvoice] = useState<DealerInvoice | null>(null);

  useEffect(() => {
    setTab(requestedTab === 'invoices' || requestedTab === 'payments' || requestedTab === 'activity' ? requestedTab : 'overview');
  }, [dealerId, requestedTab]);

  useEffect(() => {
    if (!dealerId) return;
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      apiGet<Dealer>(`/api/dealers/${dealerId}`),
      getDealerBalance(dealerId),
      getDealerInvoices(dealerId),
      getDealerPayments(dealerId),
      getDealerAudits(dealerId),
    ]).then(([nextDealer, nextBalance, nextInvoices, nextPayments, nextAudits]) => {
      if (!active) return;
      setDealer(nextDealer);
      setBalance(nextBalance);
      setInvoices(nextInvoices || []);
      setPayments(nextPayments || []);
      setAudits(nextAudits || []);
    }).catch((reason: unknown) => {
      if (active) {
        setDealer(null);
        setError(messageOf(reason));
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [dealerId]);

  const handleTabChange = (nextValue: string) => {
    const nextTab = nextValue as DealerLedgerTab;
    setTab(nextTab);
    setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab }, { replace: true });
  };

  return (
    <MainLayout>
      <div className="space-y-5">
        {dealer && <>
          <PageHeader
            title={`${dealer.name} ledger`}
            description={`${dealer.shopName || 'Dealer account'}${dealer.city ? ` · ${dealer.city}` : ''}`}
            action={<Button variant="outline" className="gap-2" onClick={() => navigate('/dealers')}><ArrowLeft size={16} /> Back to dealers</Button>}
          />
          <div className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
            <p><span className="font-semibold text-foreground">Phone:</span> {dealer.phone || '—'}</p>
            <p><span className="font-semibold text-foreground">Email:</span> {dealer.email || '—'}</p>
            <p className="sm:col-span-2"><span className="font-semibold text-foreground">Address:</span> {[dealer.address, dealer.city].filter(Boolean).join(', ') || '—'}</p>
            <p><span className="font-semibold text-foreground">GST:</span> {dealer.gstNumber || '—'}</p>
            {dealer.notes && <p className="sm:col-span-2"><span className="font-semibold text-foreground">Notes:</span> {dealer.notes}</p>}
          </div>
        </>}
        {error && <ErrorPanel message={error} />}
        {loading ? <LoadingState /> : dealer && <Tabs value={tab} onValueChange={handleTabChange} className="space-y-4">
          <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <SmallStat label="Current balance" value={formatCurrency(balance?.currentBalance ?? dealer.balance)} />
                <SmallStat label="Total purchased" value={formatCurrency(balance?.totalPurchased ?? dealer.totalPurchased)} />
                <SmallStat label="Total paid" value={formatCurrency(balance?.totalPaid ?? dealer.totalPaid)} />
              </div>
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="invoices">Invoices ({invoices.length})</TabsTrigger><TabsTrigger value="payments">Payments ({payments.length})</TabsTrigger><TabsTrigger value="activity">Audit trail ({audits.length})</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="overview" className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <SmallStat label="Open invoices" value={String(balance?.unpaidInvoicesCount ?? 0)} />
                <SmallStat label="Partial invoices" value={String(balance?.partialInvoicesCount ?? 0)} />
                <SmallStat label="Paid invoices" value={String(balance?.paidInvoicesCount ?? 0)} />
              </div>
              <AccountLedgerTable audits={audits} />
              <p className="text-xs text-muted-foreground">Last invoice: {dateLabel(balance?.lastInvoiceDate || dealer.lastInvoiceDate)} · Last payment: {dateLabel(balance?.lastPaymentDate || dealer.lastPaymentDate)}</p>
            </TabsContent>
            <TabsContent value="invoices"><InvoiceTable invoices={invoices} dealers={[dealer]} onAddItems={() => { }} onPay={() => { }} onCancel={() => { }} onView={setDetailInvoice} compact /></TabsContent>
            <TabsContent value="payments"><PaymentTable payments={payments} invoices={invoices} /></TabsContent>
            <TabsContent value="activity"><AuditTable audits={audits} /></TabsContent>
        </Tabs>}
        {!loading && !dealer && !error && <ErrorPanel message="Dealer not found." />}
      </div>
      <InvoiceDetailDialog invoice={detailInvoice} onClose={() => setDetailInvoice(null)} />
    </MainLayout>
  );
}

function InvoiceTable({
  invoices,
  dealers,
  onAddItems,
  onPay,
  onCancel,
  onView,
  compact = false,
}: {
  invoices: DealerInvoice[];
  dealers: Dealer[];
  onAddItems: (invoice: DealerInvoice) => void;
  onPay: (dealer: Dealer, invoice?: DealerInvoice) => void;
  onCancel: (invoice: DealerInvoice) => void;
  onView: (invoice: DealerInvoice) => void;
  compact?: boolean;
}) {
  if (!invoices.length) return <EmptyState icon={FileText} title="No purchase invoices" text="Invoices will appear here as soon as a dealer purchase is recorded." />;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr><th className="px-4 py-3">Invoice</th>{!compact && <th className="px-4 py-3">Dealer</th>}<th className="px-4 py-3">Purchase date</th><th className="px-4 py-3">Products</th><th className="px-4 py-3 text-right">Purchased</th><th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Status</th><th className={`px-4 py-3 text-right ${compact ? 'w-24' : 'w-40'}`}>Actions</th></tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => {
              const dealer = dealers.find((item) => item.id === invoice.dealerId);
              return <tr key={invoice.id} className="border-t border-border">
                <td className="px-4 py-3"><button className="text-left font-medium text-primary hover:underline" onClick={() => onView(invoice)}>{invoice.invoiceNumber}</button>{invoice.dealerBillNumber && <span className="block text-xs text-muted-foreground">Bill {invoice.dealerBillNumber}</span>}</td>
                {!compact && <td className="px-4 py-3 text-sm">{invoice.dealerName || dealer?.name || '—'}</td>}
                <td className="px-4 py-3 text-sm">{dateLabel(invoice.invoiceDate)}</td>
                <td className="px-4 py-3 text-sm">{invoice.items?.length ? `${invoice.items.length} line${invoice.items.length === 1 ? '' : 's'}` : <span className="text-muted-foreground">Not added</span>}</td>
                <td className="px-4 py-3 text-right text-sm">{formatCurrency(invoice.totalAmount)}</td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-emerald-700">{formatCurrency(invoice.amountPaid || 0)}</td>
                <td className={`px-4 py-3 text-right text-sm font-semibold ${invoice.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{formatCurrency(invoice.balance)}</td>
                <td className="px-4 py-3"><StatusBadge status={invoice.status} /></td>
                <td className={`px-4 py-3 text-right ${compact ? 'w-24' : 'w-40'}`}><div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="icon" title="View invoice details" onClick={() => onView(invoice)}><Eye size={16} /></Button>
                  {!compact && <Button variant="ghost" size="icon" title="Add or edit products" onClick={() => onAddItems(invoice)}><PackagePlus size={16} /></Button>}
                  {!compact && invoice.status !== 'paid' && invoice.status !== 'cancelled' && <Button variant="ghost" size="icon" title="Pay invoice" onClick={() => dealer && onPay(dealer, invoice)}><Wallet size={16} /></Button>}
                  {!compact && invoice.status !== 'paid' && invoice.status !== 'cancelled' && <Button variant="ghost" size="icon" title="Cancel invoice" className="text-destructive" onClick={() => onCancel(invoice)}><Trash2 size={15} /></Button>}
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccountLedgerTable({ audits }: { audits: DealerAuditLog[] }) {
  const entries = [...audits].sort((first, second) =>
    new Date(second.eventDate).getTime() - new Date(first.eventDate).getTime()
  );

  if (!entries.length) {
    return <EmptyState icon={History} title="No ledger entries yet" text="Purchases and payments will appear here with their running balance." />;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 className="font-semibold">Account ledger</h3>
        <p className="text-sm text-muted-foreground">Purchases add to the balance; payments and reductions lower it.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Particulars</th>
              <th className="px-4 py-3 text-right">Added / purchase</th>
              <th className="px-4 py-3 text-right">Paid / reduced</th>
              <th className="px-4 py-3 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>{entries.map((audit) => {
            const delta = audit.balanceAfter !== undefined && audit.balanceBefore !== undefined
              ? audit.balanceAfter - audit.balanceBefore
              : audit.amount || 0;
            const added = delta > 0 ? delta : 0;
            const reduced = delta < 0 ? Math.abs(delta) : 0;
            const balance = audit.runningBalance ?? audit.balanceAfter;
            const title = audit.actionDescription || audit.actionType.replace(/_/g, ' ');
            return <tr key={audit.id} className="border-t border-border">
              <td className="whitespace-nowrap px-4 py-3 text-sm">{formatDateTime(audit.eventDate)}</td>
              <td className="px-4 py-3 text-sm">
                <span className="font-medium">{title}</span>
                {audit.invoiceNumber && <span className="block text-xs text-muted-foreground">Invoice {audit.invoiceNumber}</span>}
                {(audit.involvedDetails || audit.notes) && <span className="block max-w-[28rem] truncate text-xs text-muted-foreground">{audit.involvedDetails || audit.notes}</span>}
              </td>
              <td className="px-4 py-3 text-right text-sm font-semibold text-blue-600">{added > 0 ? `+${formatCurrency(added)}` : '—'}</td>
              <td className="px-4 py-3 text-right text-sm font-semibold text-rose-600">{reduced > 0 ? `−${formatCurrency(reduced)}` : '—'}</td>
              <td className={`px-4 py-3 text-right text-sm font-bold ${balance !== undefined && balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{balance === undefined ? '—' : formatCurrency(balance)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

function InvoiceDetailDialog({ invoice, onClose }: { invoice: DealerInvoice | null; onClose: () => void }) {
  const [detail, setDetail] = useState<DealerInvoice | null>(invoice);
  const [payments, setPayments] = useState<DealerPayment[]>([]);
  const [audits, setAudits] = useState<DealerAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!invoice) return;
    let active = true;
    setDetail(invoice);
    setLoading(true);
    setError('');
    Promise.all([
      getDealerInvoice(invoice.id),
      getDealerInvoicePayments(invoice.id),
      getDealerInvoiceAudits(invoice.id),
    ]).then(([nextInvoice, nextPayments, nextAudits]) => {
      if (!active) return;
      setDetail(nextInvoice);
      setPayments(nextPayments || []);
      setAudits(nextAudits || []);
    }).catch((reason: unknown) => {
      if (active) setError(messageOf(reason));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [invoice]);

  const selected = detail || invoice;

  return (
    <Dialog open={!!invoice} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[96dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Purchase invoice {selected?.invoiceNumber}</DialogTitle>
          <DialogDescription>{selected?.dealerName} · Purchased {dateLabel(selected?.invoiceDate)}</DialogDescription>
        </DialogHeader>
        {error && <ErrorPanel message={error} />}
        {loading && !detail ? <LoadingState /> : selected && <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SmallStat label="Invoice total" value={formatCurrency(selected.totalAmount)} />
            <SmallStat label="Total paid" value={formatCurrency(selected.amountPaid || 0)} />
            <SmallStat label="Current balance" value={formatCurrency(selected.balance)} />
            <SmallStat label="Payment method" value={selected.paymentMethod || '—'} />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Products and prices</h3><StatusBadge status={selected.status} /></div>
            {selected.items?.length ? <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[640px]">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Unit purchase price</th><th className="px-4 py-3 text-right">Line total</th></tr></thead>
                <tbody>{selected.items.map((item) => <tr key={item.id || `${item.productId}-${item.unitPrice}`} className="border-t border-border">
                  <td className="px-4 py-3 text-sm"><span className="font-medium">{item.productName || 'Product'}</span>{item.productCode && <span className="block text-xs text-muted-foreground">{item.productCode}</span>}{item.notes && <span className="block text-xs text-muted-foreground">{item.notes}</span>}</td>
                  <td className="px-4 py-3 text-right text-sm">{item.quantity}</td>
                  <td className="px-4 py-3 text-right text-sm">{formatCurrency(item.unitPrice)}</td>
                  <td className="px-4 py-3 text-right text-sm font-semibold">{formatCurrency(item.totalAmount ?? item.quantity * item.unitPrice)}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No product lines were recorded on this invoice.</p>}
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold">Payments and balance history</h3>
            <PaymentTable payments={payments} invoices={[selected]} />
          </section>

          {selected.notes && <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Notes:</span> {selected.notes}</p>}
          {audits.length > 0 && <section className="space-y-3"><h3 className="font-semibold">Invoice activity</h3><AuditTable audits={audits} /></section>}
        </div>}
      </DialogContent>
    </Dialog>
  );
}

function PaymentTable({ payments, invoices = [] }: { payments: DealerPayment[]; invoices?: DealerInvoice[] }) {
  if (!payments.length) return <EmptyState icon={Wallet} title="No payments recorded" text="Payments will be listed here with their reference, date, and balance impact." />;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px]">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Paid on</th><th className="px-4 py-3">Purchase date</th><th className="px-4 py-3">Dealer / invoice</th><th className="px-4 py-3">Method & reference</th><th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Balance after</th><th className="px-4 py-3">Recorded by</th></tr></thead>
          <tbody>{payments.map((payment) => <tr key={payment.id} className="border-t border-border">
            <td className="px-4 py-3 text-sm">{formatDateTime(payment.paymentDate)}</td>
            <td className="px-4 py-3 text-sm">{dateLabel(invoices.find((invoice) => invoice.id === payment.dealerInvoiceId)?.invoiceDate)}</td>
            <td className="px-4 py-3 text-sm"><span className="font-medium">{payment.dealerName}</span>{payment.invoiceNumber && <span className="block text-xs text-muted-foreground">{payment.invoiceNumber}</span>}</td>
            <td className="px-4 py-3 text-sm capitalize">{payment.paymentMethod}{payment.referenceNumber && <span className="block text-xs text-muted-foreground">Ref: {payment.referenceNumber}</span>}</td>
            <td className="px-4 py-3 text-right font-semibold text-emerald-700">−{formatCurrency(payment.amount)}</td>
            <td className={`px-4 py-3 text-right text-sm font-semibold ${payment.balanceAfter > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{formatCurrency(payment.balanceAfter)}</td>
            <td className="px-4 py-3 text-sm text-muted-foreground">{payment.performedByName || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function AuditTable({ audits }: { audits: DealerAuditLog[] }) {
  if (!audits.length) return <EmptyState icon={Clock3} title="No balance activity yet" text="Invoice creation, payments, and balance adjustments are recorded here automatically." />;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Dealer / invoice</th><th className="px-4 py-3 text-right">Paid / added</th><th className="px-4 py-3 text-right">Balance change</th><th className="px-4 py-3">Details</th><th className="px-4 py-3">Activity</th></tr></thead>
          <tbody>{audits.map((audit) => {
            const balanceChange = audit.balanceBefore !== undefined && audit.balanceAfter !== undefined
              ? audit.balanceAfter - audit.balanceBefore
              : undefined;
            const isReduction = balanceChange !== undefined && balanceChange < 0;
            const isIncrease = balanceChange !== undefined && balanceChange > 0;
            const amountTone = isReduction ? 'text-emerald-700' : isIncrease ? 'text-rose-600' : 'text-muted-foreground';
            return <tr key={audit.id} className="border-t border-border">
              <td className="px-4 py-3 text-sm">{formatDateTime(audit.eventDate)}</td>
              <td className="px-4 py-3 text-sm"><span className="font-medium">{audit.dealerName}</span>{audit.invoiceNumber && <span className="block text-xs text-muted-foreground">{audit.invoiceNumber}</span>}</td>
              <td className={`px-4 py-3 text-right text-sm font-semibold ${amountTone}`}>{audit.amount !== undefined ? `${isReduction ? '−' : '+'}${formatCurrency(Math.abs(audit.amount))}` : '—'}</td>
              <td className="px-4 py-3 text-right text-sm">
                {audit.balanceBefore !== undefined && audit.balanceAfter !== undefined
                  ? <span className={amountTone}>{formatCurrency(audit.balanceBefore)} → {formatCurrency(audit.balanceAfter)}<span className="block text-xs">{isIncrease ? 'Balance added' : isReduction ? 'Balance reduced' : 'No balance change'}</span></span>
                  : '—'}
              </td>
              <td className="max-w-xs px-4 py-3 text-xs text-muted-foreground">{audit.involvedDetails || audit.notes || '—'}</td>
              <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${amountTone === 'text-emerald-700' ? 'bg-emerald-500/10 text-emerald-700' : amountTone === 'text-rose-600' ? 'bg-rose-500/10 text-rose-700' : 'bg-muted text-muted-foreground'}`}>{(audit.actionType || 'activity').replace(/_/g, ' ')}</span><span className="mt-1 block max-w-48 text-xs text-muted-foreground">{audit.actionDescription || audit.performedByName || ''}</span></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

function PriceHistoryTable({ audits }: { audits: DealerProductPriceAudit[] }) {
  if (!audits.length) return <EmptyState icon={History} title="No price history yet" text="Add product lines to a dealer invoice or record a dealer quote to start tracking prices." />;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px]">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Dealer / invoice</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Previous cost</th><th className="px-4 py-3 text-right">Purchase price</th><th className="px-4 py-3 text-right">Change</th><th className="px-4 py-3">Recorded by</th></tr></thead>
          <tbody>{audits.map((audit) => <tr key={audit.id} className="border-t border-border">
            <td className="px-4 py-3 text-sm">{formatDateTime(audit.purchaseDate)}</td>
            <td className="px-4 py-3 text-sm"><span className="font-medium">{audit.dealerName}</span>{audit.invoiceNumber && <span className="block text-xs text-muted-foreground">{audit.invoiceNumber}</span>}</td>
            <td className="px-4 py-3 text-right text-sm">{audit.quantity ?? '—'}</td>
            <td className="px-4 py-3 text-right text-sm">{audit.oldPrice === undefined ? '—' : formatCurrency(audit.oldPrice)}</td>
            <td className="px-4 py-3 text-right font-semibold">{formatCurrency(audit.newPrice)}</td>
            <td className="px-4 py-3 text-right text-sm">{audit.priceChange === undefined ? '—' : <span className={audit.priceChange > 0 ? 'text-rose-600' : audit.priceChange < 0 ? 'text-emerald-700' : 'text-muted-foreground'}>{audit.priceChange > 0 ? <ArrowUpRight className="mr-1 inline h-3.5 w-3.5" /> : audit.priceChange < 0 ? <ArrowDownRight className="mr-1 inline h-3.5 w-3.5" /> : null}{formatCurrency(Math.abs(audit.priceChange))}</span>}</td>
            <td className="px-4 py-3 text-sm text-muted-foreground">{audit.performedByName || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}

function MoneyInput({
  value,
  onChange,
  required = false,
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <Input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      required={required}
      value={formatIndianNumberInput(value)}
      onChange={(event) => onChange(formatIndianNumberInput(event.target.value))}
    />
  );
}

function PaymentMethodSelect({ value, onChange }: { value: PaymentMethod; onChange: (value: PaymentMethod) => void }) {
  return <Select value={value} onValueChange={(next) => onChange(next as PaymentMethod)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{paymentMethods.map((method) => <SelectItem className="capitalize" key={method} value={method}>{method}</SelectItem>)}</SelectContent></Select>;
}
