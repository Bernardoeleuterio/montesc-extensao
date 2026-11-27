import type { NextConfig } from "next";

// Cache Components desligado de propósito: todas as telas dependem do
// usuário logado e dos dados do momento (saldo de estoque, vendas),
// então tudo é renderizado por requisição.
const nextConfig: NextConfig = {
  cacheComponents: false,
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
