// Service monitor checks if a website is up or down.
import { api } from "encore.dev/api";
import * as tls from "tls";

export interface PingParams {
  url: string;
}

export interface PingResponse {
  up: boolean;
  tls_expiry?: string;
}

// Ping pings a specific site and determines whether it's up or down right now.
export const ping = api<PingParams, PingResponse>(
  { expose: true, path: "/ping/:url", method: "GET" },
  async ({ url }) => {
    // If the url does not start with "http:" or "https:", default to "https:".
    if (!url.startsWith("http:") && !url.startsWith("https:")) {
      url = "https://" + url;
    }

    try {
      // Make an HTTP request to check if it's up.
      const resp = await fetch(url, { method: "GET" });
      // 2xx and 3xx status codes are considered up
      const up = resp.status >= 200 && resp.status < 300;

      // Get TLS certificate expiration if applicable
      const tls_expiry = await getTLSExpiry(url);

      return { up, tls_expiry };
    } catch (err) {
      return { up: false };
    }
  },
);

// getTLSExpiry extracts the TLS certificate expiration date from a URL
async function getTLSExpiry(url: string): Promise<string | undefined> {
  try {
    const urlObj = new URL(url);

    // Only check TLS for HTTPS URLs
    if (urlObj.protocol !== "https:") {
      return undefined;
    }

    return new Promise((resolve) => {
      const options = {
        host: urlObj.hostname,
        port: parseInt(urlObj.port) || 443,
        servername: urlObj.hostname,
        rejectUnauthorized: false,
      };

      const socket = tls.connect(options, () => {
        const cert = socket.getPeerCertificate();
        socket.destroy();

        if (cert && cert.valid_to) {
          resolve(new Date(cert.valid_to).toISOString());
        } else {
          resolve(undefined);
        }
      });

      socket.on("error", () => {
        socket.destroy();
        resolve(undefined);
      });

      // Timeout after 5 seconds
      socket.setTimeout(5000, () => {
        socket.destroy();
        resolve(undefined);
      });
    });
  } catch {
    return undefined;
  }
}
