import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { browserFixture } from "./helpers/browser-fixture.mjs";

function sample(defaultResumeDocument, count) {
  return {
    ...defaultResumeDocument("Zoë Żuk"),
    summary: [
      {
        position: "Technical Writer",
        description: "Dokumentacja API i narzędzia dla zespołów.\n- Design systems",
        default: true
      }
    ],
    contact: [{ label: "Email", value: "zoe@example.org", link: "mailto:zoe@example.org" }],
    experience: Array.from({ length: count }, (_, i) => ({
      company: "Studio " + (i + 1),
      role: "Writer",
      period: "2020–2025",
      highlights: [
        "Designed and maintained accessible documentation for a multilingual application.",
        "Wdrożenie i współpraca z zespołem."
      ]
    })),
    skills: [
      { name: "Writing", level: 4 },
      { name: "Research", level: 5 }
    ],
    languages: [{ name: "Polski", level_text: "C2", level: 5 }],
    education: [],
    courses: [],
    interests: ["UX"],
    tech_stack: ["Git", "API"],
    qr_codes: [{ value: "https://example.org", label: "Portfolio", size: count === 1 ? 96 : 400 }]
  };
}

// Normalize to the same resolution. Averaging over small areas tolerates subpixel
// glyph smoothing but keeps missing rules, shifted columns and recoloured bands visible.
async function imageError(page, actual, expected) {
  return page.evaluate(
    async (images) => {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 424;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      const pixels = [];
      for (const data of images) {
        const img = new Image();
        img.src = "data:image/png;base64," + data;
        await img.decode();
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        pixels.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
      }
      const [a, b] = pixels;
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / (a.length * 0.75);
    },
    [actual.toString("base64"), expected.toString("base64")]
  );
}

// No full-page screenshot: it resizes the viewport while it captures, the sheet re-measures,
// and about one run in three caught the hidden sheet or the HTML copy behind it. Scroll the
// page to the sheet and clip the viewport with rounded coordinates, the same way for both
// surfaces (an element screenshot rounds each one differently and shifts them by a pixel).
// The iframe stays hidden until it has a scale and a body, so wait for it, then keep the
// first two captures that agree.
async function capture(page, selector, index) {
  const sheet = page.frameLocator(selector).locator(".cv-paper").nth(index);
  await sheet.waitFor();
  await page.locator(selector).evaluate((frame) => new Promise((resolve) => {
    const check = () => (getComputedStyle(frame).visibility === "visible" ? resolve() : requestAnimationFrame(check));
    check();
  }));
  await sheet.evaluate(async (node) => {
    await node.ownerDocument.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const start = await sheet.boundingBox();
  await page.evaluate((y) => window.scrollBy(0, y), Math.round(start.y));
  const box = await sheet.boundingBox();
  assert.ok(Math.abs(box.width / box.height - 210 / 297) < 0.002);
  const shot = () => page.screenshot({
    clip: {
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height)
    }
  });
  let previous = await shot();
  for (let attempt = 0; attempt < 5; attempt++) {
    const next = await shot();
    if (next.equals(previous)) return next;
    previous = next;
  }
  return previous;
}

async function checkThumbnailQueue(page, base, input) {
  await page.goto(base);
  let workers = 0;
  const count = () => workers++;
  page.on("worker", count);
  await page.evaluate(input => window.renderThumbnails(input), input);
  for (const [index, title] of ["Studio 1", "Studio 2", "Studio 3"].entries()) {
    const frame = page.frameLocator("iframe").nth(index);
    await frame.locator(".cv-paper").getByText(title, { exact: true }).waitFor();
    assert.equal(await frame.locator(".cv-paper").count(), 1);
  }
  page.off("worker", count);
  assert.equal(workers, 1, "distinct thumbnails share one worker");
}

async function checkBlockedWorker(page, base, input) {
  await page.goto(base);
  await page.evaluate(input => {
    window.Worker = class {
      constructor() { throw new DOMException("Worker blocked", "SecurityError"); }
    };
    window.renderCV(input, true);
  }, input);
  for (const selector of [".public-cv-sheet iframe", "#preview iframe"]) {
    const frame = page.frameLocator(selector);
    await frame.getByRole("status").filter({ hasText: "A4" }).waitFor();
    await frame.locator(".resume").waitFor();
  }
}

async function checkLateStyles(page) {
  const expectStyle = async value => {
    await page.waitForFunction(value => {
      const frames = Array.from(document.querySelectorAll("iframe"));
      return frames.length === 2 && frames.every(frame => {
        const paper = frame.contentDocument.querySelector(".cv-paper");
        return paper && frame.contentWindow.getComputedStyle(paper).getPropertyValue("--late-test").trim() === value;
      });
    }, value);
  };
  const style = await page.addStyleTag({ content: ".cv-paper { --late-test: first }" });
  await expectStyle("first");
  await style.evaluate(el => { el.firstChild.data = ".cv-paper { --late-test: edited }"; });
  await expectStyle("edited");
  await page.route("**/late-theme.css", route =>
    route.fulfill({ contentType: "text/css", body: ".cv-paper { --late-test: linked }" })
  );
  const link = await page.addStyleTag({ url: "/late-theme.css" });
  await expectStyle("linked");
  await link.evaluate(el => { el.media = "print"; });
  await expectStyle("edited");
  await link.evaluate(el => el.remove());
  await style.evaluate(el => el.remove());
  await expectStyle("");
  await page.unroute("**/late-theme.css");
}

test(
  "CV templates in Chromium match the generated PDF on every page",
  {
    skip: process.env.CV_VISUAL_TEST !== "1",
    timeout: 150000
  },
  async () => {
    register("./helpers/ts-extension-resolve.mjs", import.meta.url);
    const { chromium } = await import("playwright");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const { createElement } = await import("react");
    const { renderToBuffer } = await import("@react-pdf/renderer");
    const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
    const { applyResumeStyleToTheme, RESUME_TEMPLATES } =
      await import("../app/lib/resume-style.ts");
    const { cvBasicDotTheme } = await import("../app/lib/pdf/theme.ts");
    const { loadPdfFonts } = await import("../app/lib/pdf/engine-react-pdf.ts");
    const { CvPdfDocument } = await import("../app/lib/pdf/CvPdfDocument.tsx");
    await loadPdfFonts();
    const { server, output, base } = await browserFixture("cv-visual");
    let browser;
    try {
      browser = await chromium.launch();
      const page = await browser.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      const sampleInput = { resume: sample(defaultResumeDocument, 3), locale: "en", style: { template: "sample-two-column" } };
      await checkThumbnailQueue(page, base, sampleInput);
      await checkBlockedWorker(page, base, sampleInput);
      for (const { id, pdfMode } of RESUME_TEMPLATES) {
        if (pdfMode !== "generated") continue;
        for (const [locale, count] of [
          ["en", 1],
          ["pl", 10]
        ]) {
          const input = {
            resume: sample(defaultResumeDocument, count),
            locale,
            style: { template: id }
          };
          const theme = applyResumeStyleToTheme(cvBasicDotTheme, input.style);
          const pdf = await renderToBuffer(
            createElement(CvPdfDocument, { resume: input.resume, locale, theme })
          );
          const doc = await getDocument({
            data: new Uint8Array(pdf),
            standardFontDataUrl: path.resolve("node_modules/pdfjs-dist/standard_fonts") + "/"
          }).promise;
          assert.ok(count === 1 ? doc.numPages === 1 : doc.numPages > 1);
          await page.setViewportSize({ width: 1200, height: 1500 });
          await page.goto(base);
          const fonts = new Set();
          const onRequest = (req) => {
            if (req.url.endsWith(".ttf")) fonts.add(req.url);
          };
          server.on("request", onRequest);
          let workers = 0;
          const onWorker = () => workers++;
          page.on("worker", onWorker);
          const start = Date.now();
          await page.evaluate((input) => window.renderCV(input, false), input);
          const live = ".public-cv-sheet iframe";
          const preview = "#preview iframe";
          await page.frameLocator(live).locator(".cv-paper").first().waitFor();
          const firstMs = Date.now() - start;
          await page.evaluate((input) => window.renderCV(input, true), input);
          await page.frameLocator(preview).locator(".cv-paper").first().waitFor();
          server.off("request", onRequest);
          console.log(
            id,
            locale,
            "first render ms",
            firstMs,
            "workers",
            workers,
            "font files",
            fonts.size
          );
          assert.equal(workers, 1, "same document and settings share one layout");
          if (id === "sample-two-column") {
            assert.ok(
              fonts.size > 0 && [...fonts].every((url) => url.includes("SpaceGrotesk")),
              "Basic needs only Space Grotesk"
            );
          }
          for (const selector of [live, preview]) {
            assert.equal(
              await page.frameLocator(selector).locator(".cv-paper").count(),
              doc.numPages
            );
          }
          for (let n = 0; n < doc.numPages; n++) {
            const ref = await doc.getPage(n + 1);
            const viewport = ref.getViewport({ scale: 1.6 });
            const { canvas, context } = doc.canvasFactory.create(
              Math.round(viewport.width),
              Math.round(viewport.height)
            );
            await ref.render({ canvasContext: context, viewport }).promise;
            const expected = canvas.toBuffer("image/png");
            const screen = await capture(page, live, n);
            const dialog = await capture(page, preview, n);
            const key = [id, locale, n + 1].join("-");
            const diff = await imageError(page, screen, expected);
            const previewDiff = await imageError(page, dialog, screen);
            console.log(key, "PDF error", diff.toFixed(2), "preview error", previewDiff.toFixed(2));
            for (const [name, image] of Object.entries({ expected, screen, dialog })) {
              await writeFile(path.join(output, key + "-" + name + ".png"), image);
            }
            assert.ok(diff < 2.5 && previewDiff < 1, key);
            if (count === 1) {
              // Catch simultaneous regressions in both surfaces, even if they agree.
              const baseline = path.resolve("tests/fixtures/cv-reference", id + ".png");
              const small = doc.canvasFactory.create(300, 424);
              small.context.drawImage(canvas, 0, 0, 300, 424);
              const image = small.canvas.toBuffer("image/png");
              if (process.env.UPDATE_CV_REFERENCES === "1" && !process.env.CI)
                await writeFile(baseline, image);
              const drift = await imageError(page, image, await readFile(baseline));
              assert.ok(drift < 0.6, key + " reference drift " + drift);
            }
          }
          if (id === "sample-two-column" && count === 1) await checkLateStyles(page);
          await doc.loadingTask.destroy();
          await page.setViewportSize({ width: 390, height: 844 });
          await page.locator("#preview .cv-phone-preview").waitFor();
          assert.equal(await page.locator("iframe").count(), 0);
          const badges = [];
          for (const root of [".public-cv-reflow", "#preview"]) {
            const cols = await page
              .locator(root + " .layout")
              .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
            assert.equal(cols, 1, id);
            const qr = page.locator(root + " .qr-card svg");
            assert.ok(await qr.evaluate(svg => {
              const frame = svg.closest("figure").getBoundingClientRect();
              const rect = svg.getBoundingClientRect();
              return rect.width > 0 && Math.abs(rect.width - rect.height) < 1 &&
                rect.left >= frame.left && rect.right <= frame.right && rect.right <= innerWidth;
            }), id + " QR must fit");
            badges.push(
              await page.locator(root + " .logo-circle").evaluate((el) => {
                const css = getComputedStyle(el);
                return [
                  el.offsetWidth,
                  el.offsetHeight,
                  css.color,
                  css.backgroundColor,
                  css.fontFamily
                ];
              })
            );
          }
          assert.equal(badges[0][0], badges[0][1]);
          assert.deepEqual(badges[0], badges[1]);
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            id
          );
          if (count === 1 && id === "sample-two-column") {
            // Both sheets left the desktop. Reopening must use a fresh job, shared even
            // when the second surface mounts while the first is still laying out.
            await page.setViewportSize({ width: 768, height: 900 });
            await page.frameLocator(live).locator(".cv-paper").first().waitFor();
            await page.frameLocator(preview).locator(".cv-paper").first().waitFor();
            assert.equal(workers, 2, "dispose unused layouts and share concurrent requests");
          }
          if (count > 1) {
            await page.evaluate(input => window.renderCV(input, true), {
              ...input, style: { ...input.style, liveLinkQr: false }
            });
            await page.locator("#preview .resume[data-cv-live-qr=off]").waitFor();
            assert.equal(await page.locator(".qr-card").count(), 0, "hidden QR links leave the DOM");
          }
          page.off("worker", onWorker);
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.close(resolve));
    }
  }
);
