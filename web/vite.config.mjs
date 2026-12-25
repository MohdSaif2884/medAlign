import { defineConfig } from "vite";

const hosted = "https://medalign-rag.vercel.app";
const api = process.env.MEDALIGN_LOCAL_API === "1" ? "http://127.0.0.1:8001" : hosted;

function route(target) {
  return {
    target,
    changeOrigin: true,
    configure(proxy) {
      // Local browser sessions are unrelated to the public research service.
      proxy.on("proxyReq", (request) => {
        for (const header of ["cookie", "authorization", "proxy-authorization"]) {
          request.removeHeader(header);
        }
      });
      proxy.on("proxyRes", (response) => {
        delete response.headers["set-cookie"];
      });
    },
  };
}

const proxy = {
  "^/api/(status|evaluation|browse|original|apply|doc/[^/?]+)(\\?|$)": route(api),
  "^/(benchmarks\\.json|paper\\.pdf|manuscript\\.zip)(\\?|$)": route(hosted),
};

export default defineConfig({
  server: { host: "127.0.0.1", proxy },
  preview: { host: "127.0.0.1", proxy },
});
