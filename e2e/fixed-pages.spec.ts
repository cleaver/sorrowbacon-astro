import { expect, test } from "@playwright/test";

test("header navigation exposes the existing primary destinations", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Archive" })).toHaveAttribute("href", "/archive/1");
  await expect(page.getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
  await expect(page.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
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
