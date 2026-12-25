/** A place backups are kept. Adapters live in infrastructure. */
export interface Storage {
  put(name: string, data: Uint8Array<ArrayBuffer>): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  /** Removing something already gone succeeds. */
  remove(name: string): Promise<void>;
}
