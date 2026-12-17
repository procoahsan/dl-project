import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

function watch(page: Page) {
  const errors: string[] = [];
  const failed: string[] = [];
  const external: string[] = [];
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost" && u.protocol !== "data:") external.push(r.url());
  });
  return { errors, failed, external };
}

test("loads cleanly: no console errors, no failed or external requests, no overflow", async ({ page }, info) => {
  const w = watch(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ViT scored higher on overlap. VM-UNet used 69% fewer parameters.");
  await expect(page.getByText("90.05").first()).toBeVisible();
  await expect(page.getByText("91.70").first()).toBeVisible();
  await expect(page.getByText("Research demonstration only. No clinical use.").first()).toBeVisible();
  // First screen: both Dice scores and a genuine figure are above the fold.
  const vh = page.viewportSize()!.height;
  for (const loc of [page.getByText("90.05").first(), page.getByRole("img", { name: /ISIC_0014347: dermoscopy image/ }).first()]) {
    const box = await loc.boundingBox();
    expect(box, "element rendered").not.toBeNull();
    if (info.project.name !== "phone-390") expect(box!.y).toBeLessThan(vh);
  }
  await page.waitForTimeout(1500); // let the intro animation finish before the record shot
  await page.screenshot({ path: `reports/screenshots/${info.project.name}-top.png` });
  // Load every lazy image by scrolling through the page.
  const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 700) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(40);
  }
  await page.waitForLoadState("networkidle");
  const broken = await page.evaluate(() =>
    Array.from(document.images)
      .filter((i) => i.closest("details:not([open])") === null && i.complete && i.naturalWidth === 0)
      .map((i) => i.src),
  );
  expect(broken).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `reports/screenshots/${info.project.name}-full.png`, fullPage: true });
  expect(w.errors).toEqual([]);
  expect(w.failed).toEqual([]);
  expect(w.external).toEqual([]);
});

test("presentation mode: one chapter, arrows, progress, Escape, deep link", async ({ page }) => {
  const w = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Present" }).click();
  const visible = () => page.locator("[data-chapter]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== "none").map((e) => e.id));
  await expect.poll(visible).toEqual(["finding"]);
  await expect(page.getByRole("progressbar", { name: "Chapter progress" })).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("ArrowRight");
  await expect.poll(visible).toEqual(["cases"]);
  await expect(page).toHaveURL(/present=2/);
  await page.getByRole("button", { name: /Next/ }).click();
  await expect.poll(visible).toEqual(["architecture"]);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(visible).toEqual(["cases"]);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await visible()).length).toBe(7);
  await page.goto("/?present=5");
  await expect.poll(visible).toEqual(["results"]);
  expect(w.errors).toEqual([]);
});

test("case explorer: deep link, linked zoom, search, scores-only case", async ({ page }) => {
  const w = watch(page);
  await page.goto("/?case=ISIC_0014238#cases");
  await expect(page.getByRole("tab", { name: "ISIC_0014238" })).toHaveAttribute("aria-selected", "true");
  const cases = page.locator("#cases");
  await cases.getByRole("button", { name: "Zoom in" }).click();
  await expect(cases.getByText("1.50× · linked zoom")).toBeVisible();
  const transforms = await cases.locator("img[alt^='ISIC_0014238']").evaluateAll((imgs) => imgs.map((i) => (i as HTMLElement).style.transform));
  expect(transforms).toHaveLength(2);
  expect(transforms[0]).toBe(transforms[1]);
  expect(transforms[0]).toContain("scale(1.5)");
  await cases.getByRole("button", { name: "Reset zoom" }).click();
  await cases.getByRole("searchbox").fill("0000000");
  await expect(cases.getByRole("button", { name: /Open ISIC_0000000/ })).toBeVisible();
  await cases.getByRole("button", { name: /Open ISIC_0000000/ }).click();
  await expect(cases.getByText("No figure was exported for this test image")).toBeVisible();
  await expect(page).toHaveURL(/case=ISIC_0000000/);
  // Sorting by VM-UNet descending puts the best VM-UNet image first.
  await cases.getByRole("searchbox").fill("");
  await cases.locator("thead").getByRole("button", { name: /VM-UNet/ }).click();
  const first = await cases.locator("tbody tr").first().locator("td").nth(1).innerText();
  expect(Number(first)).toBeGreaterThan(98);
  expect(w.errors).toEqual([]);
});

test("charts: scatter selection opens the case explorer; axis toggle; CSV download", async ({ page }) => {
  const w = watch(page);
  await page.goto("/#results");
  const results = page.locator("#results");
  await expect(results.getByRole("img", { name: /Scatter plot/ })).toBeVisible();
  await expect(results.getByRole("img", { name: /Global Dice: VM-UNet 90.05, ViT 91.70/ })).toBeVisible();
  await results.getByRole("radio", { name: "Axis 0–100" }).click();
  await results.getByRole("radio", { name: "Zoom 60–100" }).click();
  await results.getByRole("combobox").selectOption("ISIC_0014347");
  await results.getByRole("button", { name: "Open in case explorer" }).click();
  await expect(page.getByRole("tab", { name: "ISIC_0014347" })).toHaveAttribute("aria-selected", "true");
  const csv = await page.request.get("/data/paired_dice.csv");
  expect(csv.ok()).toBe(true);
  expect((await csv.text()).trim().split(/\r?\n/)).toHaveLength(779);
  expect(w.errors).toEqual([]);
});

test("keyboard: skip link, architecture controls and block details", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium");
  const w = watch(page);
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const arch = page.locator("#architecture");
  await arch.scrollIntoViewIfNeeded();
  await arch.getByRole("button", { name: "Next step" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(arch.getByText("step 3/12")).toBeVisible();
  const block = arch.getByRole("button", { name: /^Patches 16×16 \+ CLS/ });
  await block.focus();
  await page.keyboard.press("Enter");
  await expect(arch.getByText("tensor 257×768").first()).toBeVisible();
  expect(w.errors).toEqual([]);
});

test("animation pauses off screen", async ({ page }) => {
  await page.goto("/#architecture");
  const arch = page.locator("#architecture");
  await arch.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  const before = await arch.getByRole("slider", { name: "Animation step" }).inputValue();
  await page.waitForTimeout(3200);
  const after = await arch.getByRole("slider", { name: "Animation step" }).inputValue();
  expect(after).toBe(before);
});

test("reduced motion is respected", async ({ page }) => {
  const w = watch(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#results");
  const t = await page.locator("#results svg circle").first().evaluate((c) => getComputedStyle(c).transitionDuration);
  expect(["0s", "1e-05s"]).toContain(t);
  await page.locator("#architecture").getByRole("button", { name: "Next step" }).click();
  expect(await page.locator("#architecture circle[fill='#ffffff']").count()).toBe(0);
  expect(w.errors).toEqual([]);
});

test("print layout hides controls and shows every chapter", async ({ page }, info) => {
  await page.goto("/");
  await page.emulateMedia({ media: "print" });
  expect(await page.locator("nav").first().evaluate((n) => getComputedStyle(n).display)).toBe("none");
  const shown = await page.locator("[data-chapter]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== "none").length);
  expect(shown).toBe(7);
  expect(await page.locator(".no-print").first().evaluate((n) => getComputedStyle(n).display)).toBe("none");
  if (info.project.name === "desktop-1440") await page.pdf({ path: "reports/print-summary.pdf", format: "A4", printBackground: false });
});

test("dark mode: follows the system, toggles, and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe("rgb(14, 18, 21)");
});
