export const openApiSecuritySchemes = {
  customerSession: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_customer_access",
    description: "HttpOnly customer access cookie issued by customer login.",
  },
  staffSession: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_staff_access",
    description: "HttpOnly staff access cookie issued by staff login.",
  },
  customerRefresh: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_customer_refresh",
    description: "HttpOnly customer refresh cookie.",
  },
  staffRefresh: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_staff_refresh",
    description: "HttpOnly staff refresh cookie.",
  },
  guestCartProof: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_guest_cart",
    description: "HttpOnly proof cookie for a guest cart.",
  },
  guestOrderReceipt: {
    type: "apiKey",
    in: "cookie",
    name: "shaaj_guest_receipt",
    description: "HttpOnly proof cookie scoped to a guest order receipt.",
  },
  readinessBearer: {
    type: "http",
    scheme: "bearer",
    bearerFormat: "opaque",
    description:
      "Service identity token configured for dependency readiness checks.",
  },
} as const;
