export interface InvoiceResponse {
  orderNumber: string;
  lines: {
    variantId: string;
    sku: string | null;
    name: string | null;
    quantity: number;
    unitPrice: number;
  }[];
  address: { locationId: string; recipient: string; street: string; phone: string };
  subtotal: number;
  discount: number;
  tax: number;
  fee: number;
  total: number;
}
