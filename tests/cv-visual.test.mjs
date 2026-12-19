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

async function checkContinuousLive(page, input) {
  const live = page.locator(".public-resume-route");
  await live.locator(".resume").first().waitFor({ state: "attached" });
  assert.equal(await live.locator("iframe, .cv-pages, .cv-paper, .cv-layout-error").count(), 0);
  await live.locator(".resume").waitFor();
  assert.equal(await live.locator(".resume-toolbar").count(), 1);
  const jobs = live.locator(".resume-section--experience .timeline-item");
  assert.deepEqual(await jobs.locator("h3").allTextContents(), input.resume.experience.map(job => job.company));
  assert.ok(await jobs.evaluateAll(entries => entries.every((entry, i) => {
    const gap = i ? entry.getBoundingClientRect().top - entries[i - 1].getBoundingClientRect().bottom : 0;
    return gap >= -1 && gap < 80;
  })), input.style.template + " continuous experience section");
  assert.equal(await live.locator(".contact-list a").getAttribute("href"), "mailto:zoe@example.org");
  assert.ok(await live.locator(".resume").evaluate(el => el.scrollWidth <= el.clientWidth + 1), input.style.template + " overflow");
}

test("single-column LiveCV places contacts three per row with values beneath their labels", {
  skip: process.env.CV_VISUAL_TEST !== "1"
}, async () => {
  register("./helpers/ts-extension-resolve.mjs", import.meta.url);
  const { chromium } = await import("playwright");
  const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
  const { RESUME_TEMPLATES } = await import("../app/lib/resume-style.ts");
  const { server, base } = await browserFixture("cv-visual");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(base);
    const resume = sample(defaultResumeDocument, 1);
    resume.contact = [
      { label: "Lokalizacja", value: "Warszawa" },
      { label: "Telefon", value: "+48 000 000 000" },
      { label: "Email", value: "zoe.longaddress@example.org", link: "mailto:zoe.longaddress@example.org" },
      { label: "Strona internetowa", value: "example.org" },
      { label: "GitHub", value: "zoe" }
    ];
    const failures = [];
    for (const width of [1365, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const { id } of RESUME_TEMPLATES) {
        await page.evaluate(input => window.renderCV(input, false), { resume, locale: "pl", style: { template: id, columns: 1 } });
        const list = page.locator(`.public-resume-route [data-cv-template="${id}"] .contact-list`);
        const valid = await list.evaluate(el => {
          const cells = [...el.children].map(item => item.getBoundingClientRect());
          return cells.length === 5 && cells.every((cell, i) => {
            const label = el.children[i].querySelector("dt");
            const value = el.children[i].querySelector("dd");
            const top = label.getBoundingClientRect();
            const bottom = value.getBoundingClientRect();
            return Math.abs(cell.left - cells[i % 3].left) < 1 &&
              Math.abs(cell.top - cells[i < 3 ? 0 : 3].top) < 1 &&
              (i < 3 || cell.top > cells[i - 3].bottom) &&
              (i % 3 === 0 || cell.left > cells[i - 1].right) &&
              Math.abs(top.left - cell.left) < 1 && Math.abs(bottom.left - cell.left) < 1 &&
              bottom.top >= top.bottom && label.scrollWidth <= cell.width + 1 && value.scrollWidth <= cell.width + 1;
          });
        });
        if (!valid) failures.push([width, id]);
      }
    }
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test("public LiveCV stays continuous while the same CV preview keeps A4 pages at every width", {
  skip: process.env.CV_VISUAL_TEST !== "1"
}, async () => {
  register("./helpers/ts-extension-resolve.mjs", import.meta.url);
  const { chromium } = await import("playwright");
  const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
  const { server, base } = await browserFixture("cv-visual");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(base);
    const input = { resume: sample(defaultResumeDocument, 14), locale: "pl", style: { template: "riso", columns: 2 } };
    let workers = 0;
    page.on("worker", () => workers++);
    await page.evaluate(input => window.renderCV(input, false), input);
    await checkContinuousLive(page, input);
    assert.equal(workers, 0);
    await page.evaluate(input => window.renderCV(input, true), input);
    const sheets = page.frameLocator("#preview iframe").locator(".cv-paper");
    await sheets.nth(1).waitFor();
    const count = await sheets.count();
    for (const width of [1365, 768, 767, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await checkContinuousLive(page, input);
      assert.equal(await sheets.count(), count);
    }
    assert.equal(workers, 1);
  } finally {
    await browser.close();
    server.close();
  }
});

async function checkBlockedWorker(page, base, input) {
  await page.goto(base);
  await page.evaluate(input => {
    window.Worker = class {
      constructor() { throw new DOMException("Worker blocked", "SecurityError"); }
    };
    window.renderCV(input, true);
  }, input);
  const frame = page.frameLocator("#preview iframe");
  await frame.getByRole("status").filter({ hasText: "A4" }).waitFor();
  await frame.locator(".resume").waitFor();
  await checkContinuousLive(page, input);
}

async function checkLateStyles(page) {
  const expectStyle = async value => {
    await page.waitForFunction(value => {
      const frames = Array.from(document.querySelectorAll("iframe"));
      return frames.length === 1 && frames.every(frame => {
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

async function checkSheetEdges(page, resume) {
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.evaluate(input => window.renderCV(input, true), {
    resume: { ...resume, tech_stack: ["Microsoft SQL Server"] },
    locale: "en", style: { template: "riso", columns: 1 }
  });
  const paper = page.frameLocator("#preview iframe").locator(".cv-paper").first();
  await paper.waitFor();
  await page.locator("#preview").evaluate(el => el.scrollIntoView());
  const box = await page.locator("#preview .a4-sheet__page").boundingBox();
  const edge = await page.screenshot({ clip: {
    x: Math.round(box.x + box.width) - 5, y: Math.round(box.y) + 35, width: 5, height: 1
  } });
  const pixels = await page.evaluate(async data => {
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(0, 0, 5, 1).data].filter((_, i) => i % 4 === 0);
  }, edge.toString("base64"));
  assert.ok(Math.max(...pixels) - Math.min(...pixels) < 5, "no white seam at the right edge of a full-width header");
  const pill = await paper.getByText("Microsoft SQL Server", { exact: true }).evaluate(text => {
    const rect = text.previousElementSibling;
    return [rect.rx.baseVal.value, rect.height.baseVal.value / 2];
  });
  assert.equal(pill[0], pill[1], "the ends of a long pill are semicircles");
}

test("HTML column choice in the editor, print and phone layouts", {
  skip: process.env.CV_VISUAL_TEST !== "1"
}, async () => {
  register("./helpers/ts-extension-resolve.mjs", import.meta.url);
  const { chromium } = await import("playwright");
  const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
  const { RESUME_TEMPLATES } = await import("../app/lib/resume-style.ts");
  const { server, base } = await browserFixture("cv-visual");
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(base);
    const resume = sample(defaultResumeDocument, 1);
    await checkSheetEdges(page, resume);
    resume.qr_codes.push({ label: "Blog", value: "https://example.com", size: 130 });
    for (const [width, media] of [[1200, "screen"], [900, "print"], [390, "screen"]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ media });
      for (const { id } of RESUME_TEMPLATES) {
        for (const columns of [1, 2]) {
          await page.evaluate(input => window.renderHtml(input), { resume, locale: "pl", style: { template: id, columns } });
          const layout = await page.locator(`[data-cv-template="${id}"][data-cv-columns="${columns}"] .layout`).evaluate(el => {
            const rect = selector => el.querySelector(selector).getBoundingClientRect();
            const main = rect(".resume-section--summary");
            const contact = rect(".resume-section--personal");
            const list = rect(".qr-list");
            const [first, second] = [...el.querySelectorAll(".qr-card")].map(card => card.getBoundingClientRect());
            return {
              centered: Math.abs((first.left - list.left) - (list.right - second.right)) < 1,
              qrRow: first.top === second.top && first.right < second.left && first.width < 150,
              stacked: contact.bottom <= main.top && Math.abs(main.width - contact.width) < 1,
              split: main.right <= contact.left || contact.right <= main.left,
            };
          });
          assert.ok(width === 390 || columns === 1 ? layout.stacked : layout.split, [id, columns, width, media].join(" "));
          if (columns === 1) {
            assert.ok(layout.qrRow, [id, width, media].join(" "));
            assert.ok(layout.centered, [id, width, media, "centered QR row"].join(" "));
          }
        }
      }
    }
  } finally {
    await browser?.close();
    server.close();
  }
});

test(
  "CV templates in Chromium match the generated PDF on every page",
  {
    skip: process.env.CV_VISUAL_TEST !== "1",
    timeout: 480000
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
        for (const [locale, count, columns] of [
          ["en", 1, 2],
          ["pl", 10, 2],
          ["en", 1, 1],
          ["pl", 10, 1]
        ]) {
          const input = {
            resume: sample(defaultResumeDocument, count),
            locale,
            style: { template: id, columns }
          };
          const theme = applyResumeStyleToTheme(cvBasicDotTheme, input.style);
          const pdf = await renderToBuffer(
            createElement(CvPdfDocument, { resume: input.resume, locale, theme })
          );
          const doc = await getDocument({
            data: new Uint8Array(pdf),
            standardFontDataUrl: path.resolve("node_modules/pdfjs-dist/standard_fonts") + "/"
          }).promise;
          if (count > 1) assert.ok(doc.numPages > 1);
          else if (columns === 2) assert.equal(doc.numPages, 1, id);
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
          const preview = "#preview iframe";
          await checkContinuousLive(page, input);
          assert.equal(workers, 0, "public LiveCV needs no PDF worker");
          await page.evaluate((input) => window.renderCV(input, true), input);
          const papers = page.frameLocator(preview).locator(".cv-paper");
          await papers.first().waitFor();
          const firstMs = Date.now() - start;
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
          assert.equal(workers, 1, "only the preview lays out pages");
          if (id === "sample-two-column") {
            assert.ok(
              fonts.size > 0 && [...fonts].every((url) => url.includes("SpaceGrotesk")),
              "Basic needs only Space Grotesk"
            );
          }
          assert.equal(await papers.count(), doc.numPages);
          for (let n = 0; n < doc.numPages; n++) {
            const ref = await doc.getPage(n + 1);
            const viewport = ref.getViewport({ scale: 1.6 });
            const { canvas, context } = doc.canvasFactory.create(
              Math.round(viewport.width),
              Math.round(viewport.height)
            );
            await ref.render({ canvasContext: context, viewport }).promise;
            const expected = canvas.toBuffer("image/png");
            const dialog = await capture(page, preview, n);
            const key = [id, columns, locale, n + 1].join("-");
            const diff = await imageError(page, dialog, expected);
            console.log(key, "PDF error", diff.toFixed(2));
            for (const [name, image] of Object.entries({ expected, dialog })) {
              await writeFile(path.join(output, key + "-" + name + ".png"), image);
            }
            assert.ok(diff < 2.5, key);
            if (count === 1 && columns === 2) {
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
          await checkContinuousLive(page, input);
          const live = page.locator(".public-resume-route");
          const cols = await live.locator(".layout").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
          assert.equal(cols, 1, id);
          assert.ok(await live.locator(".qr-card svg").evaluate(svg => {
            const frame = svg.closest("figure").getBoundingClientRect();
            const rect = svg.getBoundingClientRect();
            return rect.width > 0 && Math.abs(rect.width - rect.height) < 1 &&
              rect.left >= frame.left && rect.right <= frame.right && rect.right <= innerWidth;
          }), id + " QR must fit");
          assert.ok(await live.locator(".logo-circle").evaluate(el => el.offsetWidth === el.offsetHeight), id);
          assert.equal(await papers.count(), doc.numPages);
          assert.equal(workers, 1, "resizing preserves the preview layout");
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
          if (count > 1) {
            await page.evaluate(input => window.renderCV(input, true), {
              ...input, style: { ...input.style, liveLinkQr: false }
            });
            await live.locator(".resume[data-cv-live-qr=off]").waitFor();
            assert.equal(await live.locator(".qr-card").count(), 0, "hidden QR links leave the DOM");
            await page.frameLocator(preview).locator(".cv-pages[data-cv-live-qr=off]").waitFor();
            assert.equal(await papers.locator("svg[aria-label]").count(), 0);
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
