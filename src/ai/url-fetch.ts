import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";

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
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && octets[2] === 100))) ||
    (a === 203 && b === 0 && octets[2] === 113);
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

async function validateUrl(input: string): Promise<{ url: URL; addresses: LookupAddress[] }> {
  const url = new URL(input);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported.");
  if (url.username || url.password) throw new Error("URLs containing credentials are not allowed.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("Non-standard URL ports are not allowed.");
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (blockedHosts.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Local and internal hosts are not allowed.");
  }
  const family = isIP(hostname);
  const addresses: LookupAddress[] = family
    ? [{ address: hostname, family }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => !publicAddress(entry.address))) {
    throw new Error("The URL resolves to a private, reserved, or unsupported network address.");
  }
  return { url, addresses };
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

export function createPinnedLookup(addresses: LookupAddress[]): LookupFunction {
  if (!addresses.length) throw new Error("At least one validated public address is required.");
  return ((hostname: string, options: number | { family?: number; all?: boolean }, callback: (...args: unknown[]) => void) => {
    const requestedFamily = typeof options === "number" ? options : options.family;
    const candidates = requestedFamily ? addresses.filter((entry) => entry.family === requestedFamily) : addresses;
    if (!candidates.length) {
      callback(Object.assign(new Error("No validated address matches the requested IP family."), { code: "ENOTFOUND" }));
      return;
    }
    if (typeof options === "object" && options.all) callback(null, candidates);
    else callback(null, candidates[0]!.address, candidates[0]!.family);
  }) as unknown as LookupFunction;
}

async function requestPinned(url: URL, addresses: LookupAddress[], signal: AbortSignal): Promise<Response> {
  const hostname = url.hostname.replace(/^\\[|\\]$/g, "");
  const transport = url.protocol === "https:" ? httpsRequest : httpRequest;
  const lookupPinned = createPinnedLookup(addresses);
  return new Promise((resolve, reject) => {
    const request = transport(url, {
      method: "GET",
      lookup: lookupPinned,
      ...(url.protocol === "https:" && !isIP(hostname) ? { servername: hostname } : {}),
      headers: { "User-Agent": "MANO-Personal-Assistant/1.0", Accept: "text/html,text/plain,application/json,application/xml,text/xml;q=0.9" },
    }, (incoming) => {
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) for (const item of value) headers.append(name, item);
        else if (value !== undefined) headers.set(name, value);
      }
      const status = incoming.statusCode ?? 502;
      const body = [204, 205, 304].includes(status) ? null : Readable.toWeb(incoming) as unknown as BodyInit;
      resolve(new Response(body, { status, headers }));
    });
    const abort = () => request.destroy(new Error("The public URL request was aborted."));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    request.once("error", reject);
    request.once("close", () => signal.removeEventListener("abort", abort));
    request.end();
  });
}

export async function fetchPublicUrl(input: string): Promise<string> {
  let url: URL;
  let addresses: LookupAddress[];
  try {
    const validated = await validateUrl(input);
    url = validated.url;
    addresses = validated.addresses;
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "Invalid URL.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await requestPinned(url, addresses, controller.signal);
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
