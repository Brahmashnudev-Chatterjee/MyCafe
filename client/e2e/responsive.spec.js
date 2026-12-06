import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const createdAt = "2026-12-01T09:00:00.000Z";
const customer = {
  _id: "customer", name: "Café Test Customer With a Long Account Name", role: "user",
  email: "cafe-layout-test-with-a-long-email@example.test", phone: "9876500000",
  isActive: true, visitCount: 3, totalSpent: 945
};
const menuItem = {
  _id: "coffee", categoryId: "drinks", name: "Cold coffee with a long seasonal description",
  description: "Chilled coffee served with milk.", price: 180, taxRate: 5, rewardPoints: 5, isActive: true
};
const offer = {
  _id: "combo", title: "Coffee and Wi-Fi", description: "Coffee and a snack.",
  price: 250, taxRate: 5, rewardPoints: 10, wifiHours: 1, deviceMultiplier: 2,
  tierType: "custom", isActive: true
};
const category = { _id: "drinks", name: "Drinks", description: "Coffee and tea.", isActive: true, displayOrder: 1 };
const item = { refId: "coffee", itemType: "menu", name: menuItem.name, qty: 2, unitPrice: 180 };
const order = {
  _id: "order", orderCode: "CR-20261201-234", status: "Prepared", paymentStatus: "Pending",
  tableId: "T-04", userId: customer, items: [item], totalAmount: 378, createdAt
};
const bill = {
  _id: "bill", invoiceNumber: "CR-20261201-00000001", status: "Generated", userId: customer,
  subtotal: 360, taxTotal: 18, finalPayable: 378, discountApplied: 0, createdAt
};
const blog = {
  _id: "post", slug: "coffee-at-table", title: "Coffee at your table",
  summary: "How to order at Café Rasa.", content: "Use the table ID to start your order.", isPublished: true
};
const review = {
  _id: "review", userId: customer, rating: 5, title: "Café visit",
  content: "The coffee arrived warm.", createdAt, likes: [],
  comments: [{ _id: "comment", userId: customer, text: "I ordered the cold coffee." }]
};
const ingredient = { _id: "milk", name: "Milk", unit: "L", stockQty: 30, reorderThreshold: 2, costPerUnit: 60 };

const responses = {
  "/auth/csrf": { csrfToken: "test-csrf-token" },
  "/public/reviews": { reviews: [review] },
  "/public/blogs": { blogs: [blog] },
  "/menu/catalog": { categories: [category], items: [menuItem], offers: [offer] },
  "/notifications": { notifications: [{ _id: "notice", title: "Order prepared", message: "Your coffee is ready to serve.", createdAt, isRead: false }] },
  "/orders/mine": { orders: [order] },
  "/orders": { orders: [order] },
  "/bills/mine": { bills: [bill] },
  "/bills": { bills: [bill] },
  "/bills/bill/details": { bill, orders: [order] },
  "/bills/pending-customers": { customers: [{ ...customer, count: 1, total: 378 }] },
  "/bills/customers/customer/history": { orders: [order], bills: [bill] },
  "/bills/rewards": { wallet: { rewardPoints: 110, currentStreak: 2 }, transactions: [], program: { daysRequired: 7, pointsRequired: 105 } },
  "/reviews": { reviews: [review] },
  "/admin/analytics": {
    month: "2026-12",
    kpis: { totalMonthlySales: 120500, todayOrders: 3, registeredCustomers: 200, totalMonthlyExpenditure: 30000, netMargin: 90500 },
    trend: [{ month: "2026-11", sales: 80000, expenditure: 25000 }, { month: "2026-12", sales: 120500, expenditure: 30000 }],
    salesBreakdown: [{ name: "Custom Menu", value: 85000 }, { name: "Offers", value: 35500 }]
  },
  "/admin/users": { users: [customer] },
  "/menu/categories": { categories: [category] },
  "/menu/items": { items: [menuItem] },
  "/menu/ingredients": { ingredients: [ingredient] },
  "/menu/offers": { offers: [offer] },
  "/admin/expenses": { expenses: [{ _id: "cost", category: "Utilities", title: "Electricity", expenseDate: createdAt, amount: 750 }] },
  "/admin/blogs": { blogs: [blog] },
  "/admin/enquiries": { enquiries: [{ ...customer, _id: "enquiry", subject: "Group booking", message: "Is there a table for six?", status: "New", createdAt }] }
};

const routes = {
  guest: ["/", "/about", "/menu", "/services", "/journal/coffee-at-table", "/journal/missing", "/enquiry", "/login", "/register", "/missing"],
  user: ["/user/dashboard", "/user/menu", "/user/cart", "/user/orders", "/user/bills", "/user/reviews"],
  admin: ["/admin/dashboard", "/admin/analytics", "/admin/users", "/admin/menu", "/admin/kitchen", "/admin/billing", "/admin/expenses", "/admin/offers", "/admin/blogs", "/admin/enquiries"]
};

async function mockReadOnlyApi(page, role) {
  await page.route("**/socket.io/**", (route) => route.abort());
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const data = path === "/auth/me"
      ? role === "guest" ? { message: "Signed out" } : { user: { ...customer, id: customer._id, role } }
      : responses[path];
    await route.fulfill({
      status: path === "/auth/me" && role === "guest" ? 401 : data ? 200 : 404,
      json: data ?? { message: "Unmapped test request" },
      headers: {
        "access-control-allow-origin": "http://localhost:5173",
        "access-control-allow-credentials": "true",
        "access-control-allow-headers": "content-type, x-csrf-token"
      }
    });
  });
}

async function checkLayout(page, description) {
  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewport: window.innerWidth
  }));
  expect(dimensions.documentWidth, description).toBeLessThanOrEqual(dimensions.viewport);
}

async function checkAxe(page, label) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary }))
  })), label).toEqual([]);
}

test("heritage theme reaches public controls and both analytics charts", async ({ page }) => {
  const charcoal = "rgb(19, 20, 23)";
  const navbar = "rgb(23, 25, 29)";
  const gold = "rgb(212, 173, 112)";
  const teal = "rgb(8, 127, 128)";
  await mockReadOnlyApi(page, "guest");
  await page.goto("/");
  await expect(page.locator(".site-header")).toHaveCSS("background-color", navbar);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Café Rasa");
  await expect(page.getByRole("link", { name: "Browse the menu", exact: true })).toHaveCSS("background-color", gold);
  const secondary = page.getByRole("link", { name: "About Café Rasa", exact: true });
  await expect(secondary).toHaveCSS("background-color", charcoal);
  await expect(secondary).toHaveCSS("color", gold);
  await expect.poll(() => page.locator(".hero-portrait img").evaluate((photo) => photo.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: menuItem.name })).toBeVisible();
  await expect(page.getByRole("heading", { name: review.title })).toBeVisible();
  await expect(page.getByRole("link", { name: blog.title })).toHaveAttribute("href", "/journal/coffee-at-table");

  await mockReadOnlyApi(page, "admin");
  await page.goto("/admin/analytics");
  await expect(page.getByRole("heading", { name: "Analytics Dashboard" })).toBeVisible();
  const mobileMenu = page.getByRole("button", { name: "Open navigation menu" });
  if (await mobileMenu.isVisible()) await mobileMenu.click();
  await expect(page.locator(".portal-sidebar")).toHaveCSS("background-color", navbar);
  await expect(page.getByRole("link", { name: "Analytics", exact: true })).toHaveCSS("border-inline-start-color", gold);
  if (await page.getByRole("button", { name: "Close navigation" }).isVisible()) {
    await page.getByRole("button", { name: "Close navigation" }).click();
  }

  for (const chart of [".recharts-bar", ".recharts-pie"]) {
    const series = page.locator(chart);
    await expect(series.locator('path[fill="var(--color-primary)"]').first()).toHaveCSS("fill", gold);
    await expect(series.locator('path[fill="var(--color-accent-teal)"]').first()).toHaveCSS("fill", teal);
  }
  if (await mobileMenu.isVisible()) {
    await expect(mobileMenu).toHaveAttribute("aria-expanded", "false");
    await mobileMenu.hover();
    await expect(mobileMenu).toHaveCSS("background-color", gold);
    await expect(mobileMenu).toHaveCSS("color", charcoal);
  }
  await checkAxe(page, "heritage analytics page");
});

test("success notification survives public navigation and dismisses itself", async ({ page }) => {
  await mockReadOnlyApi(page, "guest");
  await page.route("**/api/v1/public/enquiries", (route) => route.fulfill({
    status: route.request().method() === "OPTIONS" ? 204 : 201,
    json: { message: "Your enquiry was sent." },
    headers: {
      "access-control-allow-origin": "http://localhost:5173",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type, x-csrf-token",
      "access-control-allow-methods": "POST, OPTIONS"
    }
  }));
  await page.goto("/enquiry");
  await page.getByLabel("Name").fill("Test Guest");
  await page.getByLabel("Email").fill("guest@example.test");
  await page.getByLabel("Phone").fill("9876500000");
  await page.getByLabel("Subject").fill("Group booking");
  await page.getByLabel("Message").fill("Could I book a table for six?");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  const toast = page.locator(".notification-toast");
  await expect(toast).toHaveText(/Your enquiry was sent/);
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(page.getByRole("heading", { name: "About Café Rasa" })).toBeVisible();
  await expect(toast).toBeVisible();
  await expect(toast).toHaveCount(0);
});

test("live notifications appear on public pages for signed-in guests and stay in the inbox", async ({ page }) => {
  await mockReadOnlyApi(page, "user");
  let waitForEvent;
  const event = new Promise((resolve) => { waitForEvent = resolve; });
  let connected = false;
  let pendingPoll = false;
  await page.route("**/socket.io/**", async (route) => {
    const url = new URL(route.request().url());
    const headers = {
      "access-control-allow-origin": "http://localhost:5173",
      "access-control-allow-credentials": "true"
    };
    const reply = (body) => route.fulfill({ body, headers, contentType: "text/plain" });
    if (route.request().method() === "POST") return reply("ok");
    if (!url.searchParams.has("sid")) {
      return reply('0{"sid":"engine-test","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    }
    if (!connected) {
      connected = true;
      return reply('40{"sid":"socket-test"}');
    }
    if (!pendingPoll) {
      pendingPoll = true;
      return reply(`42${JSON.stringify(["notification:new", await event])}`);
    }
    await new Promise((resolve) => page.once("close", resolve));
  });

  await page.goto("/about");
  await expect.poll(() => pendingPoll).toBe(true);
  const toast = page.locator(".notification-toast");
  await expect(toast).toHaveCount(0);
  waitForEvent({
    _id: "live-notice", title: "Order ready", message: "Your table order has been served.",
    createdAt, isRead: false
  });
  await expect(toast).toHaveText(/Your table order has been served/);
  await expect(toast).toHaveCount(0);

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(/\/user\/dashboard$/);
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("region", { name: "Notifications" }).getByText("Order ready")).toBeVisible();
});

for (const role of Object.keys(routes)) {
  test(`${role} routes fit the viewport with populated data`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await mockReadOnlyApi(page, role);
    const width = page.viewportSize().width;
    const widths = width === 390 ? [390, 360, 320] : width === 1366 ? [1366, 1024, 1440] : [width];

    for (const path of routes[role]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
      if (width === 390 || width === 1920) await checkAxe(page, path);
      for (const testWidth of widths) {
        await page.setViewportSize({ width: testWidth, height: page.viewportSize().height });
        await checkLayout(page, `${path} at ${testWidth}px`);
      }
      await page.setViewportSize({ width, height: page.viewportSize().height });
    }
  });
}

test("public content, navigation and portal dialogs work with the keyboard", async ({ page }) => {
  await mockReadOnlyApi(page, "guest");
  await page.goto("/");
  const navToggle = page.getByRole("button", { name: "Menu", exact: true });
  if (await navToggle.isVisible()) {
    await navToggle.press("Enter");
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(navToggle).toBeFocused();
  }
  await page.getByRole("link", { name: "View daily offers" }).click();
  await expect(page.getByRole("heading", { name: offer.title })).toBeVisible();
  await expect(page.getByText("1 hr Wi-Fi for 2 devices")).toBeVisible();
  await page.goto("/services");
  await page.getByRole("link", { name: blog.title }).click();
  await expect(page.getByText(blog.content)).toBeVisible();

  await mockReadOnlyApi(page, "user");
  await page.goto("/user/menu");
  await page.getByRole("button", { name: `Add one ${menuItem.name}` }).click();
  await page.getByRole("link", { name: /Your table order: 1 selected item/ }).click();
  await expect(page.getByRole("heading", { name: menuItem.name })).toBeVisible();
  await checkLayout(page, "cart with a selected item");

  await page.goto("/user/bills");
  const pay = page.getByRole("button", { name: "Pay now (Demo)", exact: true });
  await pay.press("Enter");
  const payment = page.getByRole("dialog", { name: "Confirm payment" });
  await expect(payment.getByText("Total payable")).toBeVisible();
  await checkAxe(page, "payment dialog");
  await page.keyboard.press("Escape");
  await expect(payment).toHaveCount(0);
  await expect(pay).toBeFocused();

  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
  await checkLayout(page, "notifications open");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Notifications/ })).toBeFocused();

  await mockReadOnlyApi(page, "admin");
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Order history" }).click();
  const history = page.getByRole("dialog", { name: /order history/ });
  await expect(history.getByText(order.orderCode)).toBeVisible();
  await checkAxe(page, "admin history dialog");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Order history" })).toBeFocused();
});

test("community review layout and controls work at desktop and phone widths", async ({ page }) => {
  await mockReadOnlyApi(page, "user");
  await page.goto("/user/reviews");
  const feed = page.getByRole("region", { name: "Guest reviews" });
  const editor = page.getByRole("form", { name: "Write a review" });
  const comments = feed.getByRole("button", { name: "Comments 1" });
  await expect(feed.getByRole("heading", { name: review.title })).toBeVisible();
  await expect(comments).toHaveAttribute("aria-expanded", "false");
  await comments.press("Enter");
  await expect(comments).toHaveAttribute("aria-expanded", "true");
  await expect(feed.getByText(review.comments[0].text)).toBeVisible();
  await expect(feed.getByRole("button", { name: "Post comment" })).toBeDisabled();
  await feed.getByLabel("Add a comment").fill("Thanks for the tip.");
  await expect(feed.getByRole("button", { name: "Post comment" })).toBeEnabled();

  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await checkLayout(page, `open review comments at ${width}px`);
    const feedBox = await feed.boundingBox();
    const editorBox = await editor.boundingBox();
    if (width <= 740) {
      expect(editorBox.y).toBeGreaterThanOrEqual(feedBox.y + feedBox.height);
    } else {
      expect(editorBox.x).toBeGreaterThanOrEqual(feedBox.x + feedBox.width);
    }
    if (width === 390 || width === 1920) await checkAxe(page, `review page at ${width}px`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await feed.getByRole("button", { name: "Edit your review" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Edit your review" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Your review", exact: true })).toHaveValue(review.content);
  await page.getByRole("button", { name: "Cancel edit" }).click();
  await expect(editor.getByRole("textbox", { name: "Your review", exact: true })).toBeEmpty();
});

test("admin menu item controls reveal, restore and delete items under their category", async ({ page }) => {
  await mockReadOnlyApi(page, "admin");
  const hiddenItem = { ...menuItem, _id: "hidden-coffee", name: "Spiced coffee", isActive: false };
  let items = [menuItem, hiddenItem];
  let rejectNextDelete = true;
  await page.route(/\/api\/v1\/menu\/items(?:\/[^?]+)?(?:\?.*)?$/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": "http://localhost:5173",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type, x-csrf-token",
      "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS"
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.method() === "GET") return route.fulfill({ json: { items }, headers });
    if (request.method() === "POST") {
      const item = { ...request.postDataJSON(), _id: "created-coffee" };
      items = [...items, item];
      return route.fulfill({ status: 201, json: { item }, headers });
    }
    const id = url.pathname.split("/").at(-1);
    if (request.method() === "PATCH") {
      const item = { ...items.find((entry) => entry._id === id), ...request.postDataJSON() };
      items = items.map((entry) => entry._id === id ? item : entry);
      return route.fulfill({ json: { item }, headers });
    }
    expect(url.searchParams.get("permanent")).toBe("true");
    if (rejectNextDelete) {
      rejectNextDelete = false;
      return route.fulfill({ status: 409, json: { message: "Could not delete this menu item." }, headers });
    }
    items = items.filter((entry) => entry._id !== id);
    return route.fulfill({ status: 204, headers });
  });

  await page.goto("/admin/menu");
  const categoryPanel = page.getByRole("region", { name: category.name, exact: true });
  const visibilityFilter = page.getByRole("button", { name: "Show hidden items (1)" });
  const createForm = page.getByRole("form", { name: "Create menu item" });
  const toast = (message) => page.locator(".notification-toast").filter({ hasText: message });
  await createForm.getByLabel("Category").selectOption(category._id);
  await createForm.getByLabel("Name", { exact: true }).fill("Roasted coffee");
  await createForm.getByLabel("Price").fill("130");
  await createForm.getByRole("button", { name: "Create item" }).click();
  await expect(toast("Roasted coffee added to the menu.")).toBeVisible();
  await expect(categoryPanel.getByRole("heading", { name: "Roasted coffee" })).toBeVisible();
  await expect(toast("Roasted coffee added to the menu.")).toHaveCount(0);

  await expect(categoryPanel.getByRole("heading", { name: menuItem.name })).toBeVisible();
  await expect(categoryPanel.getByText(hiddenItem.name, { exact: true })).toBeHidden();
  await visibilityFilter.click();
  const hiddenRow = categoryPanel.getByRole("listitem").filter({ hasText: hiddenItem.name });
  await expect(hiddenRow.getByRole("button", { name: "Unhide" })).toBeVisible();
  await hiddenRow.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit menu item" })).toBeFocused();
  const editForm = page.getByRole("form", { name: "Edit menu item" });
  await expect(editForm.getByLabel("Name", { exact: true })).toHaveValue(hiddenItem.name);
  await editForm.getByLabel("Price").fill("210");
  await editForm.getByRole("button", { name: "Save item" }).click();
  await expect(toast("Spiced coffee updated.")).toBeVisible();
  await expect(hiddenRow).toContainText("210");

  await hiddenRow.getByRole("button", { name: "Unhide" }).click();
  await expect(hiddenRow.getByRole("button", { name: "Hide", exact: true })).toBeVisible();
  await hiddenRow.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(hiddenRow.getByRole("button", { name: "Unhide" })).toBeVisible();

  await hiddenRow.getByRole("button", { name: "Delete", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: `Delete ${hiddenItem.name}?` });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(hiddenRow).toBeVisible();
  await hiddenRow.getByRole("button", { name: "Delete", exact: true }).click();
  await confirm.getByRole("button", { name: "Delete item" }).click();
  const failureToast = confirm.locator(".notification-toast-error").filter({ hasText: "Could not delete this menu item." });
  await expect(failureToast).toBeVisible();
  await expect.poll(() => failureToast.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);
  await expect(failureToast).toHaveCount(0);
  await confirm.getByRole("button", { name: "Delete item" }).click();
  await expect(toast("Spiced coffee deleted from the menu.")).toBeVisible();
  await expect(hiddenRow).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show hidden items (0)" })).toBeVisible();
  await checkLayout(page, "admin menu with hidden items filter open");
});
