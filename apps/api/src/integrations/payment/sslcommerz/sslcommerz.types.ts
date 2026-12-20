export interface SslcommerzBilling {
  name: string;
  email: string;
  address: string;
  city: string;
  postcode: string;
  phone: string;
}

export function isSslcommerzAmount(paisa: bigint) {
  return paisa >= 1000n && paisa <= 50_000_000n;
}
