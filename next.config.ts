import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Autorise l'ouverture du serveur de dev via l'adresse réseau du Mac
  // (affichée par "next dev" : Network http://192.0.0.2:3000). Sans ça, Next
  // bloque le client de dev depuis cette adresse et la page ne s'hydrate pas :
  // les boutons ne réagissent plus.
  allowedDevOrigins: ["192.0.0.2"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
