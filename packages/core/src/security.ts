/** Only allow relative application targets or explicitly approved HTTPS destinations. */
export function safeTarget(value: string): boolean {
  if (/[\u0000-\u0020\\]/u.test(value)) return false;
  if (value.startsWith("/") && !value.startsWith("//")) {
    try { const url = new URL(value, "https://denemeparti.example"); return url.origin === "https://denemeparti.example" && !/%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(value); } catch { return false; }
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && url.hostname === "www.instagram.com" && url.pathname === "/denemeparti/" && !url.search && !url.hash;
  } catch { return false; }
}

export function safeMailto(address: string): string | null {
  if (!/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(address) || /[\r\n%?&#]/.test(address)) return null;
  return `mailto:${address}`;
}

/** JSON for an inline <script> element: markup and JS line separators cannot end the element. */
export function safeJsonScript(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, char => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
}

export function effectiveActive(parent: boolean | null, own: boolean | null): boolean | null {
  if (parent === false || own === false) return false;
  if (parent === null || own === null) return null;
  return true;
}

export function securityHeaders(admin = false, https = false): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Referrer-Policy": admin ? "no-referrer" : "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Resource-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    ...(https ? { "Strict-Transport-Security": `max-age=${/^(?:300|3600|86400|604800|15552000|31536000)$/.test(process.env.CEM_HSTS_SECONDS??"")?process.env.CEM_HSTS_SECONDS:"15552000"}` } : {})
  };
}

export function contentSecurityPolicy(nonce: string, development: boolean, https = false): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("Invalid CSP nonce");
  return ["default-src 'none'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    development ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`, "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self'", `connect-src 'self'${development ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "media-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'", "frame-src 'none'", ...(https ? ["upgrade-insecure-requests"] : [])].join("; ");
}

export function allowedHost(host: string | null, configuredOrigin: string, localPort: number): boolean {
  if (!host) return false;
  try {
    const configured = new URL(configuredOrigin);
    if (!["http:", "https:"].includes(configured.protocol) || configured.username || configured.password) return false;
    const normalized = host.toLowerCase();
    if (normalized === configured.host.toLowerCase()) return true;
    return process.env.NODE_ENV !== "production" && [`localhost:${localPort}`, `127.0.0.1:${localPort}`].includes(normalized);
  } catch { return false; }
}
export function localDesignPreviewAllowed(flag:string|undefined,originValue:string|undefined):boolean {
  if(flag!=="true")return false;
  try{const origin=new URL(originValue??"");return origin.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(origin.hostname)&&!origin.username&&!origin.password&&origin.pathname==="/"&&!origin.search&&!origin.hash;}catch{return false;}
}

/** Narrow perimeter rules, not a replacement for authorization or a managed WAF. */
export function perimeterStatus(pathname:string,method:string):400|404|405|414|null {
  if(pathname.length>4096)return 414;
  if(!["GET","HEAD","POST","PUT","PATCH","DELETE","OPTIONS"].includes(method))return 405;
  let path=pathname;
  try{for(let i=0;i<2;i++)path=decodeURIComponent(path);}catch{return 400;}
  if(/[\u0000-\u001f\u007f\\]/u.test(path))return 400;
  if(path.split('/').some(part=>part==='..'||part==='.'||part.startsWith('.')&&part!=='.well-known'))return 404;
  if(/^\/(?:deploy|dokumanlar|gelistirme-kayitlari|node_modules|packages|tests|backups?)(?:\/|$)/i.test(path))return 404;
  if(/\.(?:sql|sqlite|db|bak|backup|old|orig|swp|pem|key|pfx|p12|map|php\d*|phtml|asp|aspx|jsp|cgi)(?:\/|$)/i.test(path))return 404;
  return null;
}

/** JSON.parse silently keeps the last duplicate key; untrusted request bodies must not contain any. */
export function strictJsonParse(text: string): unknown {
  const value: unknown = JSON.parse(text);
  const stack: { keys: Set<string>; expectKey: boolean }[] = [];
  const containers: ("o" | "a")[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\"") {
      let end = i + 1;
      while (text[end] !== "\"") end += text[end] === "\\" ? 2 : 1;
      const top = containers.at(-1) === "o" ? stack.at(-1) : undefined;
      if (top?.expectKey) {
        const key = JSON.parse(text.slice(i, end + 1)) as string;
        if (top.keys.has(key)) throw new SyntaxError("Duplicate JSON key");
        top.keys.add(key); top.expectKey = false;
      }
      i = end;
    } else if (char === "{") { containers.push("o"); stack.push({ keys: new Set(), expectKey: true }); }
    else if (char === "[") containers.push("a");
    else if (char === "}") { containers.pop(); stack.pop(); }
    else if (char === "]") containers.pop();
    else if (char === "," && containers.at(-1) === "o") stack.at(-1)!.expectKey = true;
  }
  return value;
}

export function publicAssetCachePolicy(pathname:string){return /^\/images\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpg|jpeg|svg|ico)$/.test(pathname)?'public, max-age=86400, stale-while-revalidate=604800':'private, no-store';}
