import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const legacyRoutes = ["tests/fixtures/legacy-routes.txt", "tests/fixtures/live-legacy-routes.txt"]
  .flatMap((file) => readFileSync(file, "utf8").trim().split("\n"));

test("header navigation exposes the existing primary destinations", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Archive" })).toHaveAttribute("href", "/archive/1");
  await expect(page.getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
  await expect(page.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("data-astro-prefetch", "");
});

test("hovering an internal comic link prefetches its static page", async ({ page }) => {
  await page.goto("/archive/1");
  const comicLink = page.getByRole("link", { name: "Dollars Store" });
  await expect(comicLink).toHaveAttribute("data-astro-prefetch", "");

  const prefetchRequest = page.waitForRequest(
    (request) => request.url().endsWith("/comic/dollars-store") && !request.isNavigationRequest(),
  );
  await comicLink.hover();
  await prefetchRequest;

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Read Kitten Reason" }))
    .toHaveAttribute("data-astro-prefetch", "");
});

test("header navigation fits a 320px viewport with 44px tap targets", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/contact");

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const links = nav.getByRole("link");
  await expect(links).toHaveCount(4);

  const measurements = await nav.locator("ul").evaluate((list) => ({
    clientWidth: list.clientWidth,
    scrollWidth: list.scrollWidth,
    linkRects: Array.from(list.querySelectorAll("a"), (link) => {
      const { left, right, height } = link.getBoundingClientRect();
      return { left, right, height };
    }),
  }));

  expect(measurements.scrollWidth).toBeLessThanOrEqual(measurements.clientWidth);
  for (const rect of measurements.linkRects) {
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.right).toBeLessThanOrEqual(320);
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }
});

test("mobile header gives the wordmark prominence and space above the social links", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/contact");

  const wordmark = await page.getByRole("img", { name: "Sorrowbacon wordmark" }).evaluate((image) => {
    const { y, width, height } = image.getBoundingClientRect();
    const { naturalWidth, naturalHeight } = image as HTMLImageElement;
    return { y, width, height, naturalWidth, naturalHeight };
  });
  expect(wordmark).not.toBeNull();
  expect(wordmark.width / wordmark.height).toBeCloseTo(wordmark.naturalWidth / wordmark.naturalHeight, 1);

  const headerWidths = await page.locator("header").evaluate((header) => ({
    clientWidth: header.clientWidth,
    scrollWidth: header.scrollWidth,
  }));
  const socials = await page.locator("#socials").boundingBox();
  expect(wordmark.width).toBeGreaterThanOrEqual(headerWidths.clientWidth * 0.85);
  expect(wordmark.y).toBeGreaterThanOrEqual(24);
  expect(socials).not.toBeNull();
  expect(socials!.y - (wordmark.y + wordmark.height)).toBeGreaterThanOrEqual(12);
  expect(headerWidths.scrollWidth).toBeLessThanOrEqual(headerWidths.clientWidth);
});

test("contact page content renders", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
  await expect(page.getByText(/hellosorrowbacon/)).toBeVisible();
});

test("missing pages show the site search fallback", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Not found! Maybe try searching...")).toBeVisible();
  await expect(page.locator("form#ddgSearch")).toHaveAttribute("action", "https://duckduckgo.com/");
});

test("every path recorded in the old build and live site remains available", async ({ request }) => {
  for (const route of legacyRoutes) {
    const response = await request.get(route);
    expect(response.status(), `${route} should return a page`).toBe(200);
  }
});

test("the old archive and trailing-slash URLs redirect to their canonical paths", async ({ request }) => {
  const archiveResponse = await request.get("/archive", { maxRedirects: 0 });
  expect(archiveResponse.status()).toBe(308);
  expect(archiveResponse.headers().location).toBe("/archive/1");

  const contactResponse = await request.get("/contact/", { maxRedirects: 0 });
  expect(contactResponse.status()).toBe(307);
  expect(contactResponse.headers().location).toBe("/contact");
});

test("comic reading keeps previous, tag, share, and markdown behavior", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dollars Store" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Previous comic" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Next comic" })).not.toBeVisible();
  await expect(page.getByRole("img", { name: "Dollars Store sorrowbacon comic" })).toBeVisible();
  await expect(page.getByText("fixture", { exact: true })).toBeVisible();
  await expect(page.locator("main article script")).toHaveCount(0);
  await page.getByRole("button", { name: "Share link" }).click();
  await expect(page.getByRole("textbox", { name: "Share link" })).toHaveValue(/\/comic\/dollars-store$/);
  await page.getByRole("link", { name: "Food Bringer" }).click();
  await expect(page.getByRole("heading", { name: /Food Bringer/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dollars Store" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Love Me" })).toBeVisible();
});

test("comic navigation arrows are smaller and closer to the menu on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/comic/kitten-reason");

  const mainMenu = await page.getByRole("navigation", { name: "Main navigation" }).locator("ul").boundingBox();
  const comicNav = page.getByRole("navigation", { name: "Comic navigation" });
  const arrowList = comicNav.locator("ul");
  const arrowListBox = await arrowList.boundingBox();
  const arrowHeights = await arrowList.locator("img").evaluateAll((images) =>
    images.map((image) => image.getBoundingClientRect().height),
  );

  expect(mainMenu).not.toBeNull();
  expect(arrowListBox).not.toBeNull();
  expect(arrowHeights).toHaveLength(2);
  for (const height of arrowHeights) expect(height).toBeCloseTo(28, 0);
  expect(arrowListBox!.y - (mainMenu!.y + mainMenu!.height)).toBeLessThanOrEqual(20);
});

test("comic images offer responsive WebP sources with an original fallback", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("img", { name: "Dollars Store sorrowbacon comic" }))
    .toHaveAttribute("src", "/media/cms-fixture.png");
  const webpSource = page.locator("main picture > source[type='image/webp']");
  await expect(webpSource).toHaveAttribute("srcset", /cms-fixture-\d+\.webp \d+w/);
  await expect(webpSource).toHaveAttribute(
    "sizes",
    "(max-width: 60rem) calc(100vw - 1.5rem), 58.5rem",
  );
});

test("hovering a comic arrow prefetches its responsive image", async ({ page }) => {
  await page.goto("/");
  const previousComic = page.getByRole("link", { name: "Previous comic" });
  await expect(previousComic).toHaveAttribute("href", "/comic/kitten-reason");
  await expect(previousComic).toHaveAttribute("data-image-src", "/media/cms-fixture-adjacent.png");
  const imageSrcSet = await previousComic.getAttribute("data-image-srcset");
  expect(imageSrcSet).toMatch(/cms-fixture-adjacent-\d+\.webp \d+w/);
  const responsiveImageUrl = imageSrcSet?.split(" ")[0];

  const imageRequest = page.waitForRequest((request) =>
    request.url().endsWith(responsiveImageUrl ?? ""),
  );
  await previousComic.hover();
  await imageRequest;
});

test("archive pagination keeps the original twenty-item pages and selector", async ({ page }) => {
  await page.goto("/archive/1");
  await expect(page.getByRole("heading", { name: "Archive" })).toBeVisible();
  await expect(page.locator("main > article > section > ul li")).toHaveCount(20);
  await expect(page.getByRole("link", { name: "Older" })).toBeVisible();
  await page.getByRole("combobox", { name: "Page:" }).selectOption("2");
  await expect(page).toHaveURL(/\/archive\/2$/);
  await expect(page.getByRole("link", { name: "Newer" })).toBeVisible();
  await expect(page.locator("#page option")).toHaveCount(14);
  await page.getByRole("combobox", { name: "Page:" }).selectOption("14");
  await expect(page).toHaveURL(/\/archive\/14$/);
  await expect(page.getByRole("link", { name: "Newer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Older" })).not.toBeVisible();
});

test("newsletter continues to subscribe through Substack", async ({ page }) => {
  await page.goto("/newsletter");
  await expect(page.getByRole("heading", { name: "Get Updates!" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Subscribe on Substack" })).toHaveAttribute(
    "href",
    "https://millieho.substack.com/subscribe",
  );
  await expect(page.getByRole("link", { name: "Subscribe on Substack" })).toHaveAttribute("target", "_self");
});

test("links page retains the existing external profiles", async ({ page }) => {
  await page.goto("/links");
  for (const [name, url] of [
    ["Patreon", "https://www.patreon.com/sorrowbacon"],
    ["Facebook", "https://www.facebook.com/sorrowbacon"],
    ["Twitter", "https://twitter.com/sorrowbacon"],
    ["Instagram", "https://www.instagram.com/sorrowbacon/"],
  ]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", url);
  }
});
