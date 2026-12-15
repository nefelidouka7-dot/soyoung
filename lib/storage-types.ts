export type StoredFile = {
  url: string;
  key: string;
  contentType: string;
};

export interface StorageAdapter {
  upload(
    file: Buffer,
    filename: string,
    contentType: string
  ): Promise<StoredFile>;
  delete?(key: string): Promise<void>;
  /** Store bytes under an exact key (used for an image and its card copy). */
  put?(key: string, file: Buffer, contentType: string): Promise<StoredFile>;
}
