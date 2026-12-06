// Managed by MahirGPT. "react-router-dom" points here in the Vite build (see vite.config.ts):
// BrowserRouter gets the site's base path, so links and reloads work in a subfolder too.
import { BrowserRouter as Base, type BrowserRouterProps } from "react-router";

export * from "react-router";

export function siteBase(): string {
  const base = (window as { __MAHIRGPT_BASE__?: string }).__MAHIRGPT_BASE__ ?? "/";
  return base.replace(/\/+$/, "");
}

export function BrowserRouter(props: BrowserRouterProps) {
  return <Base basename={props.basename ?? (siteBase() || undefined)} {...props} />;
}
