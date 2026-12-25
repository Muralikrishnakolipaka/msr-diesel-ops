import { AwsClient } from "aws4fetch";
import type { Storage } from "@/features/backup/application/storage";
import { assertSafeEndpoint } from "./safe-url";

export interface S3Settings {
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
}

export function s3Storage(settings: S3Settings, secretAccessKey: string): Storage {
  const client = new AwsClient({ accessKeyId: settings.accessKeyId, secretAccessKey, region: settings.region, service: "s3", retries: 2 });

  async function send(method: string, name: string, body?: Uint8Array<ArrayBuffer>) {
    await assertSafeEndpoint(settings.endpoint);
    const path = [settings.bucket, ...`${settings.prefix}${name}`.split("/")].map(encodeURIComponent).join("/");
    // A redirect could point somewhere the address check never saw.
    const response = await client.fetch(`${settings.endpoint.replace(/\/+$/, "")}/${path}`, { method, body, redirect: "manual" });
    if (!response.ok && !(method === "DELETE" && response.status === 404)) {
      throw new Error(`Storage answered ${response.status} to ${method}.`);
    }
    return response;
  }

  return {
    put: async (name, data) => void (await send("PUT", name, data)),
    get: async (name) => new Uint8Array(await (await send("GET", name)).arrayBuffer()),
    remove: async (name) => void (await send("DELETE", name)),
  };
}
