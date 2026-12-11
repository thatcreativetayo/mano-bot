import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 1_000_000;
const MAX_CHARS = 12_000;
const blockedHosts = new Set(["localhost", "localhost.localdomain", "metadata.google.internal"]);

function privateIPv4(address: string) {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = octets;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || a >= 224 ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

function publicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !privateIPv4(address);
  if (family === 6) {
    const normalized = address.toLowerCase();
    // Only global-unicast IPv6 is accepted. This excludes loopback, link-local,
    // unique-local, unspecified, multicast, and IPv4-mapped ranges.
    const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
    return first >= 0x2000 && first <= 0x3fff && !normalized.startsWith("2001:db8:");
  }
  return false;
}

async function validateUrl(input: string) {
  const url = new URL(input);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported.");
  if (url.username || url.password) throw new Error("URLs containing credentials are not allowed.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("Non-standard URL ports are not allowed.");
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (blockedHosts.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Local and internal hosts are not allowed.");
  }
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => !publicAddress(entry.address))) {
    throw new Error("The URL resolves to a private, reserved, or unsupported network address.");
  }
  return url;
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error("The page exceeds the 1 MB text-fetch limit.");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function extractText(html: string, isHtml: boolean) {
  if (!isHtml) return html.slice(0, MAX_CHARS);
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/article|\/section|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_CHARS);
}

export async function fetchPublicUrl(input: string): Promise<string> {
  let url: URL;
  try {
    url = await validateUrl(input);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "Invalid URL.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "User-Agent": "MANO-Personal-Assistant/1.0", Accept: "text/html,text/plain,application/json,application/xml,text/xml;q=0.9" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("The website returned a redirect without a destination.");
      await response.body?.cancel();
      throw new Error("This URL redirects. Send the final HTTPS URL directly; automatic redirects are disabled for safety.");
    }
    if (!response.ok) throw new Error("Website returned HTTP " + response.status + ".");
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    const isHtml = contentType.includes("text/html");
    if (!isHtml && !["text/plain", "application/json", "application/xml", "text/xml"].some((type) => contentType.includes(type))) {
      throw new Error("This page type is unsupported. MANO currently fetches HTML, text, JSON, and XML only.");
    }
    const raw = await readLimited(response);
    const text = extractText(raw, isHtml);
    if (!text) throw new Error("No readable text was found on the page.");
    return "URL: " + url.toString() + "\nContent type: " + contentType + "\n\n" + text;
  } finally {
    clearTimeout(timeout);
  }
}
