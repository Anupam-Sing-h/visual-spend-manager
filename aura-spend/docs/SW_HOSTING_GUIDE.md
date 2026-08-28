# Service Worker & Static CDN Hosting Guide

**AuraSpend v4.0 PWA Hosting & HTTP Header Specification**

This document specifies the required HTTP response headers and caching policies when deploying AuraSpend to any static CDN host (Vercel, Cloudflare Pages, Netlify, GitHub Pages, AWS S3/CloudFront).

---

## 1. Required Caching Headers

| Path Pattern | Header Policy | Rationale |
| :--- | :--- | :--- |
| `/sw.js` | `Cache-Control: no-cache, no-store, must-revalidate` | Service worker file MUST never be cached by edge CDNs or browser disk cache so update checks succeed on every visit (Invariant I24). |
| `/*.html`, `/`, `/settings/*`, `/ledger`, `/reports`, `/categories/*` | `Cache-Control: no-cache, no-store, must-revalidate` | HTML documents contain hashed asset references; must revalidate to pick up newly deployed releases. |
| `/_next/static/*` | `Cache-Control: public, max-age=31536000, immutable` | Content-hashed JavaScript chunks and CSS bundles are immutable and safely cached for 1 year. |
| `/manifest.webmanifest`, `/icons/*` | `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` | PWA manifest and branding icons can be cached with short TTL and background revalidation. |

---

## 2. Service Worker Scope & Headers

When serving `/sw.js`:
```http
HTTP/1.1 200 OK
Content-Type: application/javascript; charset=utf-8
Service-Worker-Allowed: /
Cache-Control: no-cache, no-store, must-revalidate
X-Content-Type-Options: nosniff
```

- **`Service-Worker-Allowed: /`**: Ensures service worker registered from root has permission to control all routes under `/`.
- **`Content-Type: application/javascript`**: Mandatory MIME type for service worker execution.

---

## 3. Security Headers (DEVOPS §8.2 P1-4)

Every response from the host should include the following security headers:

```http
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```

---

## 4. Platform-Specific Configurations

### Vercel (`vercel.json`)
```json
{
  "headers": [
    {
      "source": "/sw.js",
      "headers": [
        { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" },
        { "key": "Service-Worker-Allowed", "value": "/" }
      ]
    },
    {
      "source": "/_next/static/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

### Cloudflare Pages (`_headers`)
```text
/sw.js
  Cache-Control: no-cache, no-store, must-revalidate
  Service-Worker-Allowed: /

/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
```

### Netlify (`_headers` / `netlify.toml`)
```toml
[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache, no-store, must-revalidate"
    Service-Worker-Allowed = "/"

[[headers]]
  for = "/_next/static/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
```
