import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

export interface StoredObject {
  storageKey: string;
}

export interface StorageProvider {
  putObject(storageKey: string, body: Buffer, contentType: string): Promise<StoredObject>;
  getObject(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
}

class LocalStorageProvider implements StorageProvider {
  private readonly root = path.join(process.cwd(), ".storage");

  async putObject(storageKey: string, body: Buffer): Promise<StoredObject> {
    const destination = path.join(this.root, storageKey);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, body);
    return { storageKey };
  }

  async getObject(storageKey: string): Promise<Buffer> {
    return readFile(path.join(this.root, storageKey));
  }

  async deleteObject(storageKey: string): Promise<void> {
    await rm(path.join(this.root, storageKey), { force: true });
  }
}

class S3StorageProvider implements StorageProvider {
  private readonly bucket = process.env.S3_BUCKET;
  private readonly prefix = (process.env.S3_PREFIX ?? "job-finder").replace(/\/$/, "");
  private readonly client = new S3Client({
    region: process.env.AWS_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  });

  private objectKey(storageKey: string) {
    return this.prefix ? `${this.prefix}/${storageKey}` : storageKey;
  }

  async putObject(storageKey: string, body: Buffer, contentType: string): Promise<StoredObject> {
    if (!this.bucket) throw new Error("S3_BUCKET is required when STORAGE_PROVIDER=s3");

    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: this.objectKey(storageKey),
      Body: body,
      ContentType: contentType,
    }));

    return { storageKey };
  }

  async getObject(storageKey: string): Promise<Buffer> {
    if (!this.bucket) throw new Error("S3_BUCKET is required when STORAGE_PROVIDER=s3");

    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: this.objectKey(storageKey),
    }));

    const chunks: Buffer[] = [];
    for await (const chunk of response.Body as AsyncIterable<Buffer | Uint8Array | string>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (!this.bucket) throw new Error("S3_BUCKET is required when STORAGE_PROVIDER=s3");

    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: this.objectKey(storageKey),
    }));
  }
}

let provider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (provider) return provider;
  provider = process.env.STORAGE_PROVIDER === "s3" ? new S3StorageProvider() : new LocalStorageProvider();
  return provider;
}
