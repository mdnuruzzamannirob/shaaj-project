export class CatalogWriteError extends Error {
  readonly status: 400 | 403 | 404 | 409;

  constructor(status: 400 | 403 | 404 | 409) {
    super("Catalog update rejected");
    this.status = status;
  }
}
