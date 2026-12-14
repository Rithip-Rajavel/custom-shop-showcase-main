//const BASE_URL = '/selvahardware';
// const BASE_URL = 'http://localhost:5090';
// const BASE_URL = window.location.origin
const BASE_URL = 'http://46.202.166.220:5090'
const TOKEN_KEY = 'shiva-jwt-token';

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

function buildHeaders(extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json') || contentType.includes('*/*');

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body?.error?.message || body?.message || message;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;

  try {
    const body = await res.json();
    // Unwrap ApiResponse envelope { success, data, message, error }
    if (body && typeof body === 'object' && 'data' in body) {
      return body.data as T;
    }
    return body as T;
  } catch {
    return undefined as T;
  }
}

export async function apiGet<T>(path: string, params?: Record<string, string | boolean | number | undefined>): Promise<T> {
  let url = `${BASE_URL}${path}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        searchParams.set(k, String(v));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }
  const res = await fetch(url, { method: 'GET', headers: buildHeaders() });
  return handleResponse<T>(res);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: buildHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(res);
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: buildHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(res);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: buildHeaders(),
  });
  return handleResponse<T>(res);
}

// Quotation API endpoints
export async function getQuotations() {
  return apiGet<any[]>('/api/quotations');
}

export async function getQuotationById(id: string) {
  return apiGet<any>(`/api/quotations/${id}`);
}

export async function createQuotation(quotation: any) {
  return apiPost<any>('/api/quotations', quotation);
}

export async function updateQuotation(id: string, quotation: any) {
  return apiPut<any>(`/api/quotations/${id}`, quotation);
}

export async function deleteQuotation(id: string) {
  return apiDelete<any>(`/api/quotations/${id}`);
}

export async function confirmQuotation(id: string) {
  return apiPost<any>(`/api/quotations/${id}/confirm`);
}

export async function cancelQuotation(id: string) {
  return apiPost<any>(`/api/quotations/${id}/cancel`);
}

export async function convertQuotationToInvoice(id: string, amountPaid?: number) {
  let url = `/api/quotations/${id}/convert-to-invoice`;
  if (amountPaid !== undefined) {
    url += `?amountPaid=${amountPaid}`;
  }
  return apiPost<any>(url);
}

export async function getQuotationsByCustomer(customerId: string) {
  return apiGet<any[]>(`/api/quotations/customer/${customerId}`);
}

export async function getQuotationsByStatus(status: string) {
  return apiGet<any[]>(`/api/quotations/status/${status}`);
}

export async function getExpiredQuotations() {
  return apiGet<any[]>('/api/quotations/expired');
}

export async function filterQuotations(filters: any) {
  return apiGet<any[]>('/api/quotations/filter', filters);
}

// Customer API endpoints
export async function getCustomers() {
  return apiGet<any[]>('/api/customers');
}

export async function getCustomerById(id: string) {
  return apiGet<any>(`/api/customers/${id}`);
}

export async function createCustomer(customer: any) {
  return apiPost<any>('/api/customers', customer);
}

export async function updateCustomer(id: string, customer: any) {
  return apiPut<any>(`/api/customers/${id}`, customer);
}

export async function deleteCustomer(id: string) {
  return apiDelete<any>(`/api/customers/${id}`);
}

// Customer-Contractor API endpoints
export async function getCustomersByContractor(contractorId: string) {
  return apiGet<any[]>(`/api/customers/contractor/${contractorId}`);
}

// Invoice API endpoints
export async function getInvoices() {
  return apiGet<any[]>('/api/invoices');
}

export async function getInvoiceById(id: string) {
  return apiGet<any>(`/api/invoices/${id}`);
}

export async function createInvoice(invoice: any) {
  return apiPost<any>('/api/invoices', invoice);
}

export async function updateInvoice(id: string, invoice: any) {
  return apiPut<any>(`/api/invoices/${id}`, invoice);
}

export async function deleteInvoice(id: string) {
  return apiDelete<any>(`/api/invoices/${id}`);
}

export async function getInvoicesByCustomer(customerId: string) {
  return apiGet<any[]>(`/api/invoices/customer/${customerId}`);
}

export async function filterInvoices(filters: any) {
  return apiGet<any[]>('/api/invoices/filter', filters);
}

export async function getNextInvoiceNumber(prefix: string = 'INV') {
  return apiGet<string>('/api/invoices/next-number', { prefix });
}

export async function applyPaymentToInvoice(invoiceId: string, amount: number, paymentMethod: string, notes?: string, nextPayDate?: string) {
  return apiPost<any>(`/api/invoices/${invoiceId}/pay`, { amount, paymentMethod, notes, nextPayDate });
}

export async function getInvoiceStats(period: string = 'month') {
  return apiGet<any>('/api/invoices/stats', { period });
}

export async function getCustomerBalance(customerId: string) {
  return apiGet<any>(`/api/customers/${customerId}/balance`);
}

// Product Stock and Price Management
export async function updateProductStock(productId: string, stockData: any) {
  return apiPut<any>(`/api/products/${productId}/stock`, stockData);
}

export async function updateProductPrice(productId: string, priceData: any) {
  return apiPut<any>(`/api/products/${productId}/price`, priceData);
}

export async function getProductAudits(productId: string) {
  return apiGet<any[]>(`/api/products/${productId}/audits`);
}

export async function getProductAuditsByAction(productId: string, action: string) {
  return apiGet<any[]>(`/api/products/${productId}/audits/${action}`);
}

// Contractor API endpoints
export async function getContractorPendingBills(contractorId: string) {
  return apiGet<any>(`/api/contractors/${contractorId}/pending-bills`);
}

export async function getAllContractorsPendingBills() {
  return apiGet<any>('/api/contractors/pending-bills');
}

// Commission API endpoints
export async function getCommissionsByContractor(contractorId: string) {
  return apiGet<any[]>(`/api/commissions/contractor/${contractorId}`);
}

export async function getTotalCommissionByContractor(contractorId: string) {
  return apiGet<{ total: number }>(`/api/commissions/contractor/${contractorId}/total`);
}

// Invoice Returns API endpoints
export async function getAllReturns() {
  return apiGet<any[]>('/api/invoice-returns');
}

export async function getReturnsByInvoice(invoiceId: string) {
  return apiGet<any[]>(`/api/invoice-returns/invoice/${invoiceId}`);
}

export async function getReturnById(returnId: string) {
  return apiGet<any>(`/api/invoice-returns/${returnId}`);
}

export async function getReturnsByCustomer(customerId: string) {
  return apiGet<any[]>(`/api/invoice-returns/customer/${customerId}`);
}

export async function createReturnRequest(returnData: any) {
  return apiPost<any>('/api/invoice-returns', returnData);
}

export async function processReturn(returnId: string, refundMethod: string, processedBy: string) {
  return apiPost<any>(`/api/invoice-returns/${returnId}/process?refundMethod=${refundMethod}&processedBy=${processedBy}`);
}

export async function refundReturn(returnId: string, refundMethod: string, processedBy: string) {
  return apiPost<any>(`/api/invoice-returns/${returnId}/refund?refundMethod=${refundMethod}&processedBy=${processedBy}`);
}

export async function cancelReturn(returnId: string) {
  return apiDelete<any>(`/api/invoice-returns/${returnId}`);
}

export async function getTotalReturnedAmountByCustomer(customerId: string) {
  return apiGet<{ totalReturned: number }>(`/api/invoice-returns/customer/${customerId}/total-returned`);
}

// Invoice Audit API endpoints
export async function getInvoiceAuditTrail(invoiceId: string) {
  return apiGet<any>(`/api/invoice-audit/invoice/${invoiceId}`);
}

export async function getCustomerAuditLogs(customerId: string) {
  return apiGet<any[]>(`/api/invoice-audit/customer/${customerId}`);
}

export async function getOverduePaymentLogs() {
  return apiGet<any[]>('/api/invoice-audit/overdue-payments');
}

// Overdue Bills API endpoints
export async function getOverdueBills() {
  return apiGet<any[]>('/api/overdue-bills');
}

export async function getOverdueBillsByCustomer(customerId: string) {
  return apiGet<any[]>(`/api/overdue-bills/customer/${customerId}`);
}

export async function getOverdueSummary() {
  return apiGet<any>('/api/overdue-bills/summary');
}

export async function getPendingInvoicesByDate(date: string) {
  return apiGet<any[]>('/api/invoices/pending-due-by-date', { date });
}

// E-Way Bill API endpoints
export async function getEwayBills(params?: { page?: number; limit?: number }) {
  return apiGet<any[]>('/api/eway-bills', params);
}

export async function getEwayBillById(id: string) {
  return apiGet<any>(`/api/eway-bills/${id}`);
}

export async function getEwayBillByNumber(ewayBillNo: string) {
  return apiGet<any>(`/api/eway-bills/number/${ewayBillNo}`);
}

export async function getEwayBillsByInvoice(invoiceId: string) {
  return apiGet<any[]>(`/api/eway-bills/invoice/${invoiceId}`);
}

export async function getEwayBillsByStatus(status: 'draft' | 'generated' | 'cancelled') {
  return apiGet<any[]>(`/api/eway-bills/status/${status}`);
}

export async function getEwayBillsByDateRange(fromDate: string, toDate: string) {
  return apiGet<any[]>('/api/eway-bills/date-range', { fromDate, toDate });
}

export async function createEwayBill(ewayBill: any) {
  return apiPost<any>('/api/eway-bills', ewayBill);
}

export async function updateEwayBill(id: string, ewayBill: any) {
  return apiPut<any>(`/api/eway-bills/${id}`, ewayBill);
}

export async function generateEwayBill(id: string) {
  return apiPost<any>(`/api/eway-bills/${id}/generate`);
}

export async function cancelEwayBill(id: string) {
  return apiPost<any>(`/api/eway-bills/${id}/cancel`);
}

export async function deleteEwayBill(id: string) {
  return apiDelete<any>(`/api/eway-bills/${id}`);
}

export async function getEwayBillCountByStatus(status: 'draft' | 'generated' | 'cancelled') {
  return apiGet<number>(`/api/eway-bills/count/status/${status}`);
}

export async function getEwayBillStatistics() {
  return apiGet<any>('/api/eway-bills/statistics');
}

// GST Bill API endpoints
export async function getGstBills(params?: { page?: number; limit?: number; customerName?: string; fromDate?: string; toDate?: string }) {
  return apiGet<any[]>('/api/gst-bills', params);
}

export async function getGstBillById(id: string) {
  return apiGet<any>(`/api/gst-bills/${id}`);
}

export async function getGstBillByInvoice(invoiceId: string) {
  return apiGet<any>(`/api/gst-bills/invoice/${invoiceId}`);
}

export async function createGstBill(gstBill: any) {
  return apiPost<any>('/api/gst-bills', gstBill);
}

export async function updateGstBill(id: string, gstBill: any) {
  return apiPut<any>(`/api/gst-bills/${id}`, gstBill);
}

export async function deleteGstBill(id: string) {
  return apiDelete<any>(`/api/gst-bills/${id}`);
}

// Dealer management API endpoints
export async function getDealers() {
  return apiGet<import('@/types').Dealer[]>('/api/dealers');
}

export async function getDealerById(id: string) {
  return apiGet<import('@/types').Dealer>(`/api/dealers/${id}`);
}

export async function createDealer(dealer: import('@/types').DealerRequest) {
  return apiPost<import('@/types').Dealer>('/api/dealers', dealer);
}

export async function updateDealer(id: string, dealer: import('@/types').DealerRequest) {
  return apiPut<import('@/types').Dealer>(`/api/dealers/${id}`, dealer);
}

export async function deleteDealer(id: string) {
  return apiDelete<void>(`/api/dealers/${id}`);
}

export async function getDealerBalance(id: string) {
  return apiGet<import('@/types').DealerBalance>(`/api/dealers/${id}/balance`);
}

export async function getDealerInvoices(id?: string) {
  return apiGet<import('@/types').DealerInvoice[]>(
    id ? `/api/dealers/${id}/invoices` : '/api/dealer-invoices'
  );
}

export async function getDealerInvoice(id: string) {
  return apiGet<import('@/types').DealerInvoice>(`/api/dealer-invoices/${id}`);
}

export async function getDealerInvoicePayments(id: string) {
  return apiGet<import('@/types').DealerPayment[]>(`/api/dealer-invoices/${id}/payments`);
}

export async function getDealerInvoiceAudits(id: string) {
  return apiGet<import('@/types').DealerAuditLog[]>(`/api/dealer-invoices/${id}/audits`);
}

export async function createDealerInvoice(invoice: import('@/types').DealerInvoiceRequest) {
  return apiPost<import('@/types').DealerInvoice>('/api/dealer-invoices', invoice);
}

export async function updateDealerInvoiceItems(
  id: string,
  request: {
    items: import('@/types').DealerInvoiceItem[];
    recalculateTotal: boolean;
    updateStock: boolean;
  },
  replace = false,
) {
  const path = `/api/dealer-invoices/${id}/items`;
  return replace
    ? apiPut<import('@/types').DealerInvoice>(path, request)
    : apiPost<import('@/types').DealerInvoice>(path, request);
}

export async function cancelDealerInvoice(id: string) {
  return apiPost<import('@/types').DealerInvoice>(`/api/dealer-invoices/${id}/cancel`);
}

export async function getDealerPayments(id?: string) {
  return apiGet<import('@/types').DealerPayment[]>(
    id ? `/api/dealer-payments/dealer/${id}` : '/api/dealer-payments'
  );
}

export async function createDealerPayment(
  request: import('@/types').DealerPaymentRequest,
  invoiceId?: string,
) {
  return apiPost<import('@/types').DealerPayment>(
    invoiceId ? `/api/dealer-invoices/${invoiceId}/pay` : '/api/dealer-payments',
    request,
  );
}

export async function getDealerAudits(id?: string) {
  return apiGet<import('@/types').DealerAuditLog[]>(
    id ? `/api/dealers/${id}/audits` : '/api/dealers/audits'
  );
}

export async function getDealerProductPriceAudits(productId: string) {
  return apiGet<import('@/types').DealerProductPriceAudit[]>(
    `/api/dealer-product-audits/product/${productId}`
  );
}

export async function getDealerProductPriceSummary(productId: string) {
  return apiGet<import('@/types').ProductPurchasePriceSummary>(
    `/api/dealer-product-audits/product/${productId}/summary`
  );
}

export async function getDealerProductAuditsByDealer(dealerId: string) {
  return apiGet<import('@/types').DealerProductPriceAudit[]>(
    `/api/dealer-product-audits/dealer/${dealerId}`
  );
}

export async function recordDealerProductPriceAudit(
  audit: import('@/types').DealerProductPriceAuditRequest,
) {
  return apiPost<import('@/types').DealerProductPriceAudit>('/api/dealer-product-audits', audit);
}
