export type PathaoBooking = {
  warehouseId: string;
  reference: string;
  recipient: { name: string; phone: string; address: string };
  cityId: number;
  zoneId: number;
  areaId?: number;
  units: number;
  weight: number;
  codPaisa: bigint;
};
export type PathaoGateway = {
  stores: ReadonlyMap<string, number>;
  book(
    input: PathaoBooking,
  ): Promise<{ tracking: string; reference: string; status: string }>;
  track(
    tracking: string,
    reference: string,
  ): Promise<{ tracking: string; reference: string; status: string }>;
};
export type SteadfastBooking = Pick<
  PathaoBooking,
  "warehouseId" | "reference" | "recipient" | "codPaisa"
>;
export type SteadfastGateway = {
  warehouseId: string;
  book(input: SteadfastBooking): ReturnType<PathaoGateway["book"]>;
  track: PathaoGateway["track"];
};
export type RedxBooking = SteadfastBooking & {
  areaId: number;
  area: string;
  weightGrams: number;
  declaredValueTaka: number;
};
export type RedxGateway = {
  stores: ReadonlyMap<string, number>;
  book(input: RedxBooking): ReturnType<PathaoGateway["book"]>;
  track: PathaoGateway["track"];
};
export type ShippingGateways = {
  pathao?: PathaoGateway;
  steadfast?: SteadfastGateway;
  redx?: RedxGateway;
};
