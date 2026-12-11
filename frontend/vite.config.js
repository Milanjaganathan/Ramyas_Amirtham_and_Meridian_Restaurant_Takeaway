
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Build-time route-aware hero preload: no duplicated images or extra dependencies.
function ramyasHeroPreload() {
  return {
    name: "ramyas-hero-preload",
    transformIndexHtml: {
      order: "post",
      handler(html, context) {
        const files = Object.keys(context.bundle || {});
        const asset = (stem) => {
          if (!context.bundle) return `/src/assets/${stem}.webp`;
          const matches = files.filter((name) => name.startsWith(`assets/${stem}-`) && name.endsWith(".webp"));
          if (matches.length !== 1) throw new Error(`Expected exactly one hero asset: ${stem}`);
          return "/" + matches[0];
        };
        const heroes = Object.fromEntries(["amirtham", "meridian"].map((slug) => [slug, {
          desktop: asset(`${slug}-dining-hero`), mobile: asset(`${slug}-mobile-hero`),
        }]));
        return [{ tag: "script", attrs: { id: "ramyas-hero-preload" }, injectTo: "head-prepend",
          children: `(()=>{const p=location.pathname.replace(/\\/+$/,'')||'/';if(p==='/admin'||p.startsWith('/admin/'))return;const slug=p==='/meridian'?'meridian':'amirtham';const h=${JSON.stringify(heroes)}[slug];document.documentElement.dataset.ramyasEntry=slug;const l=document.createElement('link');l.rel='preload';l.as='image';l.type='image/webp';l.setAttribute('fetchpriority','high');l.href=matchMedia('(max-width: 700px)').matches?h.mobile:h.desktop;document.documentElement.style.setProperty('--ramyas-entry-photo','url('+JSON.stringify(l.href)+')');document.head.appendChild(l);})()` }];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ramyasHeroPreload()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/media": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
