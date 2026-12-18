import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { readAppDictionary } from "./app-i18n.mjs";

export async function browserFixture(name) {
  const require = createRequire(import.meta.url);
  const { webpack } = require("next/dist/compiled/webpack/webpack");
  const output = path.resolve("tmp", name);
  await mkdir(output, { recursive: true });
  await new Promise((resolve, reject) => {
    const compiler = webpack({
      mode: "development",
      devtool: false,
      entry: path.resolve("tests/fixtures", name + ".tsx"),
      output: { path: output, filename: "bundle.js" },
      resolve: { extensions: [".tsx", ".ts", ".js"] },
      module: {
        rules: [
          {
            test: /\.(tsx?|css)$/,
            exclude: /node_modules/,
            use: path.resolve("tests/helpers/dashboard-browser-loader.cjs")
          }
        ]
      }
    });
    compiler.run((error, stats) =>
      compiler.close(() =>
        error || stats.hasErrors()
          ? reject(error || new Error(stats.toString({ all: false, errors: true })))
          : resolve()
      )
    );
  });
  const server = createServer(async (req, res) => {
    try {
      if (req.url?.startsWith("/fixture-i18n.json")) {
        // The guide follows the application locale, so a Polish run needs the Polish dictionary.
        const locale =
          new URL(req.url, "http://fixture").searchParams.get("locale") === "pl" ? "pl" : "en";
        const dictionary = readAppDictionary(locale);
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            locale,
            locales: [{ code: locale, name: locale, nativeName: locale }],
            dictionary
          })
        );
      } else if (/^\/[\w.-]+\.js$/.test(req.url)) {
        res.setHeader("Content-Type", "text/javascript");
        res.end(await readFile(path.join(output, req.url.slice(1))));
      } else if (/^\/[\w-]+\.css$/.test(req.url)) {
        res.setHeader("Content-Type", "text/css");
        res.end(await readFile(path.join("app/resume/templates", req.url.slice(1))));
      } else if (req.url === "/test-geist.woff2") {
        res.end(await readFile("node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2"));
      } else if (/^\/fonts\/[\w.-]+$/.test(req.url)) {
        res.end(await readFile(path.join(process.cwd(), "public", req.url)));
      } else {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(
          '<!doctype html><html data-app-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>@font-face{font-family:Geist;src:url(/test-geist.woff2);font-weight:100 900}:root{--font-geist-sans:Geist;--font-geist-mono:monospace}</style></head><body><div id="root"></div><script>window.process={env:{}};</script><script src="/bundle.js"></script></body></html>'
        );
      }
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, output, base: `http://127.0.0.1:${server.address().port}` };
}
