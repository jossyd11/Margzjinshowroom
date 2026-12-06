import { test, expect } from "@playwright/test";

const UA = {
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.12.109 (iPhone14,5)",
  tiktok: "Mozilla/5.0 (Linux; Android 13; SM-A137F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6",
  androidChrome: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
};
const base = "http://localhost:3301";

test.describe("Google sign-in button (Firebase mode)", () => {
  for (const [name, ua] of [["Instagram", UA.instagram], ["TikTok", UA.tiktok]] as const) {
    test(`${name} in-app browser: no Google button, clear guidance, email sign-in still works`, async ({ browser }) => {
      const ctx = await browser.newContext({ userAgent: ua, baseURL: base }); const page = await ctx.newPage();
      await page.goto("/account/login");
      await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
      await expect(page.getByText("Google sign-in doesn't work inside this app")).toBeVisible();
      await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
      await expect(page.locator("main").getByLabel("Email")).toBeVisible(); await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
      await ctx.close();
    });
  }
  for (const [name, ua] of [["Android Chrome", UA.androidChrome], ["desktop Chrome", UA.desktop]] as const) {
    test(`${name}: Google button is offered`, async ({ browser }) => {
      const ctx = await browser.newContext({ userAgent: ua, baseURL: base }); const page = await ctx.newPage();
      await page.goto("/account/signup");
      await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
      await expect(page.getByText("Google sign-in doesn't work inside this app")).toHaveCount(0);
      await ctx.close();
    });
  }
});
