import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("CSP security headers and Manifest assets", () => {
  it("ensures public/placeholder.svg exists and contains valid SVG", () => {
    const svgPath = path.resolve(process.cwd(), "public/placeholder.svg");
    expect(fs.existsSync(svgPath)).toBe(true);
    const content = fs.readFileSync(svgPath, "utf-8");
    expect(content).toContain("<svg");
    expect(content).toContain("</svg>");
  });

  it("ensures public/og-placeholder.png exists", () => {
    const pngPath = path.resolve(process.cwd(), "public/og-placeholder.png");
    expect(fs.existsSync(pngPath)).toBe(true);
    const stat = fs.statSync(pngPath);
    expect(stat.size).toBeGreaterThan(100);
  });

  it("ensures CSP connect-src permits tenant subdomains, Cloudflare, GA4, and Meta", () => {
    const serverTsPath = path.resolve(process.cwd(), "src/server.ts");
    const content = fs.readFileSync(serverTsPath, "utf-8");
    const cspMatch = content.match(/"Content-Security-Policy":\s*\n?\s*"([^"]+)"/);
    expect(cspMatch).not.toBeNull();
    const csp = cspMatch![1];

    const connectSrcMatch = csp.match(/connect-src\s+([^;]+);/);
    expect(connectSrcMatch).not.toBeNull();
    const connectSrc = connectSrcMatch![1];

    expect(connectSrc).toContain("https://*.boutq.store");
    expect(connectSrc).toContain("https://boutq.store");
    expect(connectSrc).toContain("wss://*.boutq.store");
    expect(connectSrc).toContain("https://*.cloudflare.com");
    expect(connectSrc).toContain("https://*.cloudflareinsights.com");
    expect(connectSrc).toContain("https://*.google-analytics.com");
    expect(connectSrc).toContain("https://*.facebook.com");
  });

  it("lets every ad pixel the storefront loads load and send (the audit of 2026-11-12)", () => {
    // The TikTok and Snapchat pixels (2026-11-08) were left out of the policy: a store that
    // turned one on had its script refused by the browser, with nothing on screen to say so.
    const content = fs.readFileSync(path.resolve(process.cwd(), "src/server.ts"), "utf-8");
    const csp = content.match(/"Content-Security-Policy":\s*\n?\s*"([^"]+)"/)![1];
    const scriptSrc = csp.match(/script-src\s+([^;]+);/)![1];
    const connectSrc = csp.match(/connect-src\s+([^;]+);/)![1];
    const pixels = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/ad-events/pixel-scripts.ts"),
      "utf-8",
    );
    const hosts = [...pixels.matchAll(/https:\/\/([a-z0-9.-]+)\//g)].map((m) => m[1]);
    expect(hosts).toEqual(expect.arrayContaining(["analytics.tiktok.com", "sc-static.net"]));
    for (const host of new Set(hosts)) expect(scriptSrc).toContain(`https://${host}`);
    // Where they send their events.
    expect(connectSrc).toContain("https://analytics.tiktok.com");
    expect(connectSrc).toContain("https://*.snapchat.com");
  });

  it("lets Meta's pixel post a long event, and sends no other form or frame to Facebook", () => {
    // An event too long for an address goes as a form into a hidden frame; both were refused, so
    // the event was lost with nothing on screen to say so.
    const content = fs.readFileSync(path.resolve(process.cwd(), "src/server.ts"), "utf-8");
    const csp = content.match(/"Content-Security-Policy":\s*\n?\s*"([^"]+)"/)![1];
    const facebook = (directive: string) =>
      csp
        .match(new RegExp(`${directive}\\s+([^;]+);`))![1]
        .split(" ")
        .filter((source) => source.includes("facebook"));
    expect(facebook("form-action")).toEqual(["https://www.facebook.com/tr/"]);
    expect(facebook("frame-src")).toEqual(["https://www.facebook.com/tr/"]);
  });

  it("lets a store's uploaded font load from the media host", () => {
    // A font uploaded in the typography settings lives on media.boutq.store; the policy allowed
    // only Google's fonts, so Pura's chosen admin font was blocked and never shown.
    const content = fs.readFileSync(path.resolve(process.cwd(), "src/server.ts"), "utf-8");
    const csp = content.match(/"Content-Security-Policy":\s*\n?\s*"([^"]+)"/)![1];
    const fontSrc = csp.match(/font-src\s+([^;]+);/)![1];
    expect(fontSrc).toContain("https://media.boutq.store");
    expect(fontSrc).toContain("https://fonts.gstatic.com");
  });

  it("detects SVG vs PNG icons correctly for manifest", () => {
    const isSvg = (url: string) => /\.svg(\?.*)?$/i.test(url);

    const svgIcon = "https://media.boutq.store/brands/brand-1/logo/logo.svg";
    const pngIcon = "https://media.boutq.store/brands/brand-1/logo/logo.png";
    const svgWithQuery = "https://media.boutq.store/brands/brand-1/logo/logo.svg?v=2";

    expect(isSvg(svgIcon)).toBe(true);
    expect(isSvg(svgWithQuery)).toBe(true);
    expect(isSvg(pngIcon)).toBe(false);

    const getIconConfig = (url: string) => ({
      src: url,
      sizes: isSvg(url) ? "any" : "192x192 512x512",
      type: isSvg(url) ? "image/svg+xml" : "image/png",
      purpose: "any maskable",
    });

    const svgConfig = getIconConfig(svgIcon);
    expect(svgConfig.type).toBe("image/svg+xml");
    expect(svgConfig.sizes).toBe("any");

    const pngConfig = getIconConfig(pngIcon);
    expect(pngConfig.type).toBe("image/png");
    expect(pngConfig.sizes).toBe("192x192 512x512");
  });
});
