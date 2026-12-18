export interface ImageStorage {
  putImage(key: string, bytes: Buffer): Promise<void>;
  publicUrl(key: string): string;
}
