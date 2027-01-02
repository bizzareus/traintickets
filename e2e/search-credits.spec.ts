import { expect, test } from "@playwright/test";
import {
  DEFAULT_TRAIN,
  alternatePathTwoConfirmed,
  installBookingV2Mocks,
} from "./fixtures/booking-v2-mocks";

const WAITLISTED_TRAIN = {
  ...DEFAULT_TRAIN,
  availabilityCache: {
    SL: {
      availabilityDisplayName: "WL 15",
      railDataStatus: "WL 15",
      fare: "1200",
    },
  },
};

async function selectStation(
  page: import("@playwright/test").Page,
  label: string,
  searchText: string,
  optionPattern: RegExp,
) {
  const input = page.getByLabel(label, { exact: true });
  await input.click();
  await input.fill(searchText);
  const option = page.getByRole("option", { name: optionPattern });
  await expect(option).toBeVisible({ timeout: 10_000 });
  await option.click();
}

async function searchDefaultRoute(page: import("@playwright/test").Page) {
  await selectStation(page, "From", "Or", /ORIG/);
  await selectStation(page, "To", "De", /DEST/);
  await page.getByRole("button", { name: "Search trains" }).click();
  await expect(
    page.getByRole("heading", { name: new RegExp(DEFAULT_TRAIN.trainNumber) }),
  ).toBeVisible();
}

test.describe("Search Credits & Paywall (mocked API)", () => {
  test("anonymous visitor hitting 402 sees native paywall dialog preserving route returnTo", async ({
    page,
  }) => {
    await installBookingV2Mocks(page, {
      trains: [WAITLISTED_TRAIN],
      alternatePathsError: {
        status: 402,
        body: {
          code: "SEARCH_CREDITS_EXHAUSTED",
          freeRemaining: 0,
          paidBalance: 0,
        },
      },
    });

    await page.route("**/auth/profile", (route) =>
      route.fulfill({
        status: 204,
        headers: { "Cache-Control": "no-store" },
      }),
    );

    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: false,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );

    await page.goto("/?paywall=control");
    await searchDefaultRoute(page);

    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Your 3 free searches are used");
    await expect(
      dialog.getByRole("button", {
        name: /Already paid\? Sign in with mobile or email/i,
      }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: /Sign in with Mobile \/ Google/i }),
    ).toHaveCount(0);

    await dialog
      .getByRole("button", {
        name: /Already paid\? Sign in with mobile or email/i,
      })
      .click();
    const signIn = page.getByRole("dialog", { name: /Sign in/i });
    await expect(signIn).toBeVisible();
    await expect(signIn.getByLabel("Mobile or email")).toBeVisible();
    await expect(signIn.getByLabel("Mobile number")).toHaveCount(0);
    await expect(signIn.getByLabel("Email", { exact: true })).toHaveCount(0);

    await signIn.getByRole("button", { name: "Close sign in" }).click();
    await expect(signIn).toBeHidden();

    await dialog.getByRole("button", { name: "Not now" }).click();
    await expect(dialog).toBeHidden();
  });

  test("simple paywall override keeps price, mobile, and pay without the guarantee", async ({
    page,
  }) => {
    await installBookingV2Mocks(page, {
      trains: [WAITLISTED_TRAIN],
      alternatePathsError: {
        status: 402,
        body: {
          code: "SEARCH_CREDITS_EXHAUSTED",
          freeRemaining: 0,
          paidBalance: 0,
        },
      },
    });
    await page.route("**/auth/profile", (route) =>
      route.fulfill({ status: 204, headers: { "Cache-Control": "no-store" } }),
    );
    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: false,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );

    await page.goto("/?paywall=simple");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Keep searching for a confirmed seat");
    await expect(dialog.getByLabel("Mobile number")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^Pay ₹/ })).toBeVisible();
    await expect(dialog).not.toContainText("100% refund");
    await dialog.getByRole("button", { name: "Not now" }).click();
    await expect(dialog).toBeHidden();
  });

  test("guarantee paywall override shows the 24 hour refund and opens the refund page", async ({
    page,
  }) => {
    await installBookingV2Mocks(page, {
      trains: [WAITLISTED_TRAIN],
      alternatePathsError: {
        status: 402,
        body: {
          code: "SEARCH_CREDITS_EXHAUSTED",
          freeRemaining: 0,
          paidBalance: 0,
        },
      },
    });
    await page.route("**/auth/profile", (route) =>
      route.fulfill({ status: 204, headers: { "Cache-Control": "no-store" } }),
    );
    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: false,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );

    await page.goto("/?paywall=guarantee");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(
      "Not happy? 100% refund if you ask within 24 hours.",
    );
    await dialog.getByRole("link", { name: "Request a refund" }).click();
    await expect(page).toHaveURL(/\/refund\?type=credits/);
    await expect(page.getByLabel("Email or phone number")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Request a Refund" }),
    ).toBeVisible();
  });

  test("paywall contact sign-in works without Auth0", async ({ page }) => {
    await installBookingV2Mocks(page, {
      trains: [WAITLISTED_TRAIN],
      alternatePathsError: {
        status: 402,
        body: {
          code: "SEARCH_CREDITS_EXHAUSTED",
          freeRemaining: 0,
          paidBalance: 0,
        },
      },
    });

    await page.route("**/auth/profile", (route) =>
      route.fulfill({
        status: 204,
        headers: {
          "Cache-Control": "no-store",
          "X-Auth0-Configured": "false",
        },
      }),
    );

    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: false,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );

    await page.route("**/api/search-credits/session", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sessionToken: "test-session-token",
          user: {
            id: "u-contact",
            email: "rider@example.com",
            phone: "+919876543210",
          },
        }),
      });
    });

    await page.goto("/?paywall=control");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("button", {
        name: /Already paid\? Sign in with mobile or email/i,
      })
      .click();

    const signIn = page.getByRole("dialog", { name: /Sign in/i });
    await signIn.getByLabel("Mobile or email").fill("9876543210");
    await signIn.getByRole("button", { name: "Continue" }).click();
    await expect(signIn).toBeHidden();
  });

  test("cached waitlisted card gates modal via /api/search-credits/admit", async ({
    page,
  }) => {
    const cachedTrain = {
      ...WAITLISTED_TRAIN,
      cachedAlternatePath: alternatePathTwoConfirmed(
        WAITLISTED_TRAIN.trainNumber,
      ),
    };
    await installBookingV2Mocks(page, {
      trains: [cachedTrain],
    });

    await page.route("**/api/search-credits/admit", (route) =>
      route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({
          code: "SEARCH_CREDITS_EXHAUSTED",
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );
    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: false,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: 0,
        }),
      }),
    );

    await page.goto("/?paywall=control");
    await searchDefaultRoute(page);

    await page.getByRole("button", { name: "Select →" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "Your 3 free searches are used",
    );
  });

  test("authenticated user buys 100 credits and resumes blocked scan", async ({
    page,
  }) => {
    let unlocked = false;
    await installBookingV2Mocks(page, {
      trains: [WAITLISTED_TRAIN],
      alternatePaths: (body) =>
        alternatePathTwoConfirmed(String(body.trainNumber ?? "")),
    });

    await page.route("**/auth/profile", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sub: "sms|rider-1",
          phone_number: "+919876543210",
        }),
      }),
    );
    await page.route("**/auth/access-token", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "mock-jwt-token" }),
      }),
    );
    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: unlocked ? 100 : 0,
          totalPurchased: unlocked ? 100 : 0,
          enforced: true,
          adminBypass: false,
          user: {
            id: "u1",
            phone: "+919876543210",
            email: null,
            name: "Rider",
          },
        }),
      }),
    );
    await page.route("**/api/booking-v2/alternate-paths/stream", (route) => {
      if (!unlocked) {
        return route.fulfill({
          status: 402,
          contentType: "application/json",
          body: JSON.stringify({
            code: "SEARCH_CREDITS_EXHAUSTED",
            freeRemaining: 0,
            paidBalance: 0,
          }),
        });
      }
      const ndjson =
        JSON.stringify({
          type: "result",
          data: alternatePathTwoConfirmed(DEFAULT_TRAIN.trainNumber),
        }) + "\n";
      return route.fulfill({
        status: 200,
        contentType: "application/x-ndjson",
        body: ndjson,
      });
    });
    await page.route("**/api/search-credits/purchases", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-E2E",
          payUrl: "https://muzobox.test/pay/e2e",
          amount: 100,
          credits: 100,
          currency: "INR",
        }),
      }),
    );
    await page.route("**/api/search-credits/purchases/SC-E2E", (route) => {
      unlocked = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-E2E",
          status: "PAID",
          amount: 100,
          credits: 100,
          balance: 100,
        }),
      });
    });

    await page.goto("/?paywall=control");
    await expect(page.getByRole("link", { name: "0 credits" })).toBeVisible();

    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /Pay ₹99 for \d+ credits/i }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: /Pay ₹99 for \d+ credits/i })
      .click();

    // After poll completes PAID, paywall closes and scan retries automatically.
    await expect(page.getByText(/Found 2 confirmed ticket/i)).toBeVisible();
  });

  test("wallet dashboard displays balance, purchases, and manual verify", async ({
    page,
  }) => {
    let status: "PENDING" | "PAID" = "PENDING";
    await installBookingV2Mocks(page);

    await page.route("**/auth/profile", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sub: "sms|rider-1",
          phone_number: "+919876543210",
        }),
      }),
    );
    await page.route("**/auth/access-token", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "mock-jwt" }),
      }),
    );
    await page.route("**/api/search-credits/balance", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          freeUsed: 3,
          freeRemaining: 0,
          paidBalance: status === "PAID" ? 100 : 0,
          totalPurchased: status === "PAID" ? 100 : 0,
          enforced: true,
          adminBypass: false,
          user: { id: "u1", phone: "+919876543210", email: null, name: null },
        }),
      }),
    );
    await page.route("**/api/search-credits/history", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          balance: status === "PAID" ? 100 : 0,
          totalPurchased: status === "PAID" ? 100 : 0,
          user: { phone: "+919876543210", email: null },
          purchases: [
            {
              purchaseRef: "SC-WAIT",
              amount: 100,
              creditQuantity: 100,
              currency: "INR",
              status,
              paidAt: null,
              createdAt: "2026-11-26T12:00:00.000Z",
            },
          ],
          searches: [
            {
              requestId: "req-1",
              trainNumber: "12952",
              fromStation: "NDLS",
              toStation: "MMCT",
              journeyDate: "2026-12-01",
              source: "PAID",
              outcome: "SUCCESS",
              debitStatus: "SETTLED",
              createdAt: "2026-11-26T12:05:00.000Z",
            },
          ],
        }),
      }),
    );
    await page.route(
      "**/api/search-credits/purchases/SC-WAIT/verify",
      (route) => {
        status = "PAID";
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            purchaseRef: "SC-WAIT",
            status: "PAID",
            amount: 100,
            credits: 100,
            balance: 100,
          }),
        });
      },
    );

    await page.goto("/search-credits");
    await expect(
      page.getByRole("heading", { name: "Credits Wallet" }),
    ).toBeVisible();
    await expect(page.getByText("12952 · NDLS→MMCT")).toBeVisible();
    await page.getByRole("button", { name: "Verify payment" }).click();
    await expect(page.getByText("PAID", { exact: true })).toBeVisible();
  });
});
