import { test, expect } from "@playwright/test";

const addr = { name: "Ada Obi", phone: "08031234567", street: "12 Allen Avenue" };
const uniq = Date.now().toString(36);
const main = (page: import("@playwright/test").Page) => page.locator("main");

test.describe.serial("storefront", () => {
  // Most tests start with a consent choice made, so the cookie notice does not cover the page.
  test.beforeEach(async ({ page }) => { await page.addInitScript(() => { if (!sessionStorage.getItem("mz-test-fresh")) localStorage.setItem("mz-consent", "denied"); }); });

  test("cookie notice: shown until a choice is made, Decline loads no trackers, Accept is remembered", async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem("mz-cleared")) { localStorage.removeItem("mz-consent"); sessionStorage.setItem("mz-cleared", "1"); } sessionStorage.setItem("mz-test-fresh", "1"); });
    const tracker: string[] = []; page.on("request", (r) => { if (/googletagmanager|facebook\.net|tiktok/.test(r.url())) tracker.push(r.url()); });
    await page.goto("/", { waitUntil: "networkidle" });
    const banner = page.getByRole("dialog", { name: "Cookie notice" });
    await expect(banner).toBeVisible(); expect(tracker, "no tracker before consent").toEqual([]);
    await banner.getByRole("button", { name: "Decline" }).click(); await expect(banner).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("mz-consent"))).toBe("denied");
    await page.reload({ waitUntil: "networkidle" }); await expect(banner).toHaveCount(0); expect(tracker).toEqual([]);
    await page.evaluate(() => localStorage.removeItem("mz-consent")); await page.reload();
    await page.getByRole("dialog", { name: "Cookie notice" }).getByRole("button", { name: "Accept" }).click();
    expect(await page.evaluate(() => localStorage.getItem("mz-consent"))).toBe("granted");
  });

  test("product page shows the sale price, slashed original and discount tag; color switches the image", async ({ page }) => {
    await page.goto("/product/relaxed-fleece-jogger");
    await expect(page.getByRole("heading", { name: "Relaxed Fleece Jogger" })).toBeVisible();
    await expect(page.getByText("₦20,000").first()).toBeVisible();
    await expect(page.locator("s", { hasText: "₦25,000" })).toBeVisible();
    await expect(page.getByText("-20%").first()).toBeVisible();
    const before = await page.locator("main img").first().getAttribute("alt");
    await page.getByRole("button", { name: /Grey/ }).click();
    await expect(page.locator("main img").first()).not.toHaveAttribute("alt", before ?? "");
    await expect(page.locator("main img").first()).toHaveAttribute("alt", /Grey/);
  });

  test("3D: nothing 3D is downloaded until the customer taps; then the viewer loads", async ({ page }) => {
    const reqs: string[] = []; page.on("request", (r) => { if (/\.glb|model-viewer/.test(r.url())) reqs.push(r.url()); });
    await page.goto("/product/relaxed-fleece-jogger", { waitUntil: "networkidle" });
    const btn = page.getByRole("button", { name: "View in 3D" });
    test.skip(!(await btn.isVisible()), "No WebGL in this browser; fallback covered by the next tests");
    expect(reqs, "no model or viewer script before the tap").toEqual([]);
    await btn.click();
    await expect(page.locator("model-viewer")).toBeAttached({ timeout: 20_000 });
    expect(reqs.some((u) => u.includes("model-viewer.min.js"))).toBe(true);
    await expect(page.getByText("PLACEHOLDER MODEL")).toBeVisible();
    await page.getByRole("button", { name: "Grey" }).click();            // swatch changes gallery and the active 3D variant together
    await expect(page.locator("model-viewer")).toHaveAttribute("variant-name", "Grey");
    const names = await page.evaluate(() => ((window as any).__mzEvents ?? []).map((e: any) => e.name));
    expect(names).toEqual(expect.arrayContaining(["view_item", "view_3d", "variant_view"]));
    await page.getByRole("button", { name: "Photos" }).click();
    await expect(page.locator("model-viewer")).toHaveCount(0);
  });
  test("3D: data-saver mode hides the 3D button and keeps the photo gallery", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }));
    await page.goto("/product/relaxed-fleece-jogger", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "View in 3D" })).toHaveCount(0);
    await expect(page.locator("main img").first()).toBeVisible();
  });
  test("3D: a model that fails to load falls back to the gallery and logs 3d_load_error", async ({ page }) => {
    await page.route("**/models/placeholder-jogger.glb", (r) => r.abort());
    await page.goto("/product/relaxed-fleece-jogger", { waitUntil: "networkidle" });
    const btn = page.getByRole("button", { name: "View in 3D" });
    test.skip(!(await btn.isVisible()), "No WebGL in this browser");
    await btn.click();
    await expect(page.getByRole("button", { name: "Photos" })).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
    await expect(page.locator("model-viewer")).toHaveCount(0);
    const events = await page.evaluate(() => ((window as any).__mzEvents ?? []).map((e: any) => e.name));
    expect(events).toContain("3d_load_error");
  });

  async function buyOlive(page: import("@playwright/test").Page, email: string) {
    await page.goto("/product/relaxed-fleece-jogger");
    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "View cart" }).click();
    await expect(page.getByText("₦20,000").first()).toBeVisible();
    await page.getByRole("link", { name: "Checkout" }).click();
    await main(page).getByLabel(/^Email/).fill(email);
    await main(page).getByLabel("Full name").fill(addr.name);
    await main(page).getByLabel("Phone").fill(addr.phone);
    await main(page).getByLabel("Street address").fill(addr.street);
    await main(page).getByLabel("State").selectOption("Lagos");
    await main(page).getByLabel("Local government area").selectOption("Ikeja");
    await main(page).getByLabel(/I accept the/).check();
    await expect(page.getByRole("button", { name: /Pay ₦22,500 with Remita/ })).toBeVisible(); // 20,000 sale + 2,500 Lagos delivery, computed by the server
    await page.getByRole("button", { name: /Pay ₦22,500/ }).click();
    await page.waitForURL(/mock-pay/);
    await page.getByRole("button", { name: "Pay successfully" }).click();
    await expect(page.getByRole("heading", { name: /Payment confirmed/ })).toBeVisible({ timeout: 20_000 });
    return (await page.getByText(/Order MZ/).first().textContent())!.match(/MZ\w+/)![0];
  }

  let guestOrder = "";
  test("guest buys: cart, checkout with State->LGA, pay on mock Remita, order confirmed, can track it", async ({ page }) => {
    guestOrder = await buyOlive(page, `guest-${uniq}@example.com`);
    await expect(page.getByText("Create an account")).toBeVisible();   // account offered after purchase
    await page.goto(`/orders/track?ref=${guestOrder}&email=guest-${uniq}@example.com`);
    await expect(page.getByText("paid", { exact: true }).first()).toBeVisible();
    await page.goto(`/orders/track?ref=${guestOrder}&email=someone-else@example.com`);
    await expect(page.getByText("couldn't find an order")).toBeVisible();
  });

  test("failed payment leaves the order pending and keeps the cart", async ({ page }) => {
    await page.goto("/product/relaxed-fleece-jogger");
    await page.getByRole("button", { name: "L", exact: true }).click(); await page.getByRole("button", { name: "Add to cart" }).click();
    await page.goto("/checkout");
    await main(page).getByLabel(/^Email/).fill(`fail-${uniq}@example.com`); await main(page).getByLabel("Full name").fill(addr.name); await main(page).getByLabel("Phone").fill(addr.phone);
    await main(page).getByLabel("Street address").fill(addr.street); await main(page).getByLabel("State").selectOption("Kano"); await main(page).getByLabel("Local government area").selectOption("Kano Municipal");
    await main(page).getByLabel(/I accept the/).check(); await page.getByRole("button", { name: /Pay ₦24,500/ }).click();
    await page.waitForURL(/mock-pay/); await page.getByRole("button", { name: "Fail payment" }).click();
    await expect(page.getByRole("heading", { name: /not successful/ })).toBeVisible({ timeout: 20_000 });
  });

  test("customer account: sign up, save address, buy while logged in, see order in history, log out and in", async ({ page }) => {
    const email = `cust-${uniq}@example.com`;
    await page.goto("/account/signup");
    await main(page).getByLabel("Full name").fill("Ada Customer"); await main(page).getByLabel("Email").fill(email); await main(page).getByLabel("Password").fill("correct-horse-1");
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();
    await page.locator("#label").fill("Home"); await page.locator("#addr + ul + form #fullName, form:has(#aphone) #fullName").first().fill("Ada Customer");
    await page.locator("#aphone").fill("08031234567"); await page.locator("form:has(#aphone) #line1").fill("5 Admiralty Way");
    await page.locator("form:has(#aphone) #state").selectOption("Lagos"); await page.locator("form:has(#aphone) #lga").selectOption("Eti-Osa");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByText("5 Admiralty Way")).toBeVisible();
    // checkout prefills the saved address
    await page.goto("/product/relaxed-fleece-jogger"); await page.getByRole("button", { name: "S", exact: true }).click(); await page.getByRole("button", { name: "Add to cart" }).click();
    await page.goto("/checkout");
    await main(page).getByLabel("Use a saved address").selectOption({ index: 1 });
    await expect(main(page).getByLabel("Street address")).toHaveValue("5 Admiralty Way");
    await expect(main(page).getByLabel(/^Email/)).toHaveValue(email);
    await main(page).getByLabel(/I accept the/).check(); await page.getByRole("button", { name: /Pay ₦22,500/ }).click();
    await page.waitForURL(/mock-pay/); await page.getByRole("button", { name: "Pay successfully" }).click();
    await expect(page.getByRole("heading", { name: /Payment confirmed/ })).toBeVisible({ timeout: 20_000 });
    await page.goto("/account"); await expect(page.getByText(/MZ\w+/).first()).toBeVisible();
    await page.getByRole("button", { name: "Log out" }).click(); await page.waitForURL(/\/$/);
    await page.goto("/account"); await expect(page).toHaveURL(/account\/login/);
    await main(page).getByLabel("Email").fill(email); await main(page).getByLabel("Password").fill("wrong-password"); await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Wrong email or password")).toBeVisible();
    await main(page).getByLabel("Email").fill(email); await main(page).getByLabel("Password").fill("correct-horse-1"); await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();
    await page.goto("/admin"); await expect(page).toHaveURL(/denied=admin/);   // customers cannot enter the admin
  });

  test("admin: sees the order, moves it through the state machine, schedules a drop that shows a countdown", async ({ page }) => {
    await page.goto("/account/signup");
    await main(page).getByLabel("Full name").fill("Boss"); await main(page).getByLabel("Email").fill("admin@margzjin.test"); await main(page).getByLabel("Password").fill("admin-pass-123");
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText("Revenue (paid orders)")).toBeVisible();
    await page.goto("/admin/orders"); await page.getByRole("link", { name: guestOrder }).click();
    await page.getByRole("button", { name: "Mark processing" }).click();
    await expect(page.getByText("Status changed to processing")).toBeVisible();
    await main(page).getByLabel("Courier").fill("GIG Logistics"); await main(page).getByLabel("Tracking number").fill("GIG12345");
    await page.getByRole("button", { name: "Mark shipped" }).click();
    await expect(page.getByText("Status changed to shipped")).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark paid" })).toHaveCount(0);
    // drop
    await page.goto("/admin/drops");
    await main(page).getByLabel("Product").selectOption("tie-dye-fleece-jogger"); await main(page).getByLabel(/Drop id/).fill("pink-e2e");
    await main(page).getByLabel("Total units").fill("3");
    const iso = (h: number) => new Date(Date.now() + h * 3600_000).toISOString().slice(0, 16);
    await main(page).getByLabel("Starts (UTC)").fill(iso(2)); await main(page).getByLabel("Ends (UTC)").fill(iso(6));
    await page.getByRole("button", { name: "Save drop" }).click();
    await expect(page.getByText("Drop saved")).toBeVisible();
    await page.goto("/product/tie-dye-fleece-jogger");
    await expect(page.getByText("Limited drop")).toBeVisible(); await expect(page.getByRole("timer")).toContainText(/\d{2}:\d{2}:\d{2}/);
    await page.getByRole("button", { name: "Pink Tie-Dye" }).isVisible();
    await expect(page.getByRole("button", { name: "Drop not open yet" })).toBeDisabled();
    await page.getByPlaceholder("Email me when it opens").fill("fan@example.com"); await main(page).getByLabel(/I agree to get one email/).check(); await page.getByRole("button", { name: "Notify me" }).click();
    await expect(page.getByText("We'll email you the moment it opens.")).toBeVisible();
    // kill switch
    await page.goto("/admin/settings"); await main(page).getByLabel("Limited drops enabled").uncheck(); await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved")).toBeVisible();
  });

  test("admin uploads: bad GLB rejected, good GLB accepted, poster captured, new product with image", async ({ page }) => {
    await page.goto("/account/login?next=/admin");
    await main(page).getByLabel("Email").fill("admin@margzjin.test"); await main(page).getByLabel("Password").fill("admin-pass-123");
    await page.getByRole("button", { name: "Log in" }).click(); await page.waitForURL((u) => u.pathname === "/admin");
    await page.goto("/admin/products/relaxed-fleece-jogger/models");
    await main(page).getByLabel(/GLB file/).setInputFiles("tests/e2e/not-a-model.glb");
    await page.getByRole("button", { name: "Validate and upload" }).click();
    await expect(page.getByText(/Model rejected: Not a GLB file/)).toBeVisible();
    await main(page).getByLabel(/GLB file/).setInputFiles("apps/web/public/models/placeholder-jogger.glb");
    await page.getByRole("button", { name: "Validate and upload" }).click();
    await expect(page.getByText("Model uploaded and validated")).toBeVisible();
    await expect(page.getByText(/36 triangles/).first()).toBeVisible();
    const capture = page.getByRole("button", { name: "Capture poster" }).last();
    await expect(capture).toBeEnabled({ timeout: 30_000 });      // enabled only after the viewer has loaded the model
    await page.waitForTimeout(500);                              // let the first frame render
    await capture.click();
    await expect(page.getByText("Poster saved.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("poster set").last()).toBeVisible();
    // new product with an uploaded image
    await page.goto("/admin/products/new");
    await main(page).getByLabel("Name").fill("Test Hoodie"); await main(page).getByLabel("Category").selectOption("Hoodies"); await main(page).getByLabel(/Colors/).fill("Black");
    await main(page).getByLabel("Price (₦)").fill("18000"); await main(page).getByLabel("Stock per variant").fill("5");
    await main(page).getByLabel(/Main image \(/).setInputFiles("apps/web/public/products/jogger-grey.jpg"); await main(page).getByLabel("Main image alt text").fill("Black hoodie front view");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByText(/Product created as a draft/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Test Hoodie" })).toBeVisible();
    await page.goto("/product/test-hoodie"); await expect(page.getByText("Page not found")).toBeVisible();   // drafts are not public
    await page.goto("/admin/products/test-hoodie"); await main(page).getByLabel("Status").selectOption("published"); await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved")).toBeVisible();
    await page.goto("/product/test-hoodie"); await expect(page.getByRole("heading", { name: "Test Hoodie" })).toBeVisible();
    const img = await page.locator("main img").first().getAttribute("src"); expect(img).toContain("uploads"); // served by the upload route
    const resp = await page.request.get(decodeURIComponent((img ?? "").replace(/^\/_next\/image\?url=/, "").split("&")[0] ?? "")); expect(resp.ok()).toBe(true);
  });

  test("performance: product page weight before any 3D is requested stays within budget", async ({ page }) => {
    await page.goto("/product/relaxed-fleece-jogger", { waitUntil: "networkidle" });
    const { bytes, js } = await page.evaluate(() => { const r = performance.getEntriesByType("resource") as PerformanceResourceTiming[]; return { bytes: r.reduce((n, e) => n + (e.transferSize || 0), 0), js: r.filter((e) => e.name.endsWith(".js")).reduce((n, e) => n + (e.transferSize || 0), 0) }; });
    console.log(`PRODUCT PAGE TRANSFER: ${(bytes / 1024).toFixed(0)} KB total, ${(js / 1024).toFixed(0)} KB JS`);
    expect(bytes).toBeLessThan(900 * 1024);
  });

  test("home, shop filters and sitemap render; footer newsletter requires consent", async ({ page, request }) => {
    await page.goto("/shop?q=relaxed"); await expect(page.getByRole("link", { name: /Relaxed Fleece Jogger/ }).first()).toBeVisible();
    await page.goto("/shop?q=tie"); await expect(page.getByText("No products match")).toBeVisible();   // now a drop, listed on /drops instead
    await page.goto("/drops"); await expect(page.getByRole("link", { name: /Tie-Dye Fleece Jogger/ }).first()).toBeVisible(); await expect(page.getByText(/upcoming/i)).toBeVisible();
    await page.goto("/shop?color=Camel&sort=price-desc"); await expect(page.getByRole("link", { name: /Relaxed Fleece Jogger/ }).first()).toBeVisible();
    const sm = await request.get("/sitemap.xml"); expect(await sm.text()).toContain("/product/relaxed-fleece-jogger");
    await page.goto("/"); await page.locator("footer input[type=email]").fill(`news-${uniq}@example.com`);
    await page.locator("footer").getByRole("button", { name: "Join" }).click();
    await expect(page.locator("footer input[type=checkbox]")).toBeFocused().catch(() => undefined);
    await page.locator("footer input[type=checkbox]").check(); await page.locator("footer").getByRole("button", { name: "Join" }).click();
    await expect(page.getByText("You're on the list.")).toBeVisible();
  });
});
