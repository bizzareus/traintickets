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

    await page.goto("/");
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

    const exitOffer = page.getByRole("dialog");
    await expect(exitOffer).toBeVisible();
    await expect(exitOffer).toContainText("20% off");
    await expect(exitOffer).toContainText("Pay now or lose this offer");
    await exitOffer
      .getByRole("button", { name: /No thanks, lose this 20% off offer/i })
      .click();
    await expect(exitOffer).toBeHidden();

    // Reopening and closing the paywall after forfeiting the offer must not re-show it.
    await page.getByRole("button", { name: "Find Tickets" }).click();
    await expect(dialog).toBeVisible();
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
    const exitOffer = page.getByRole("dialog");
    await expect(exitOffer).toContainText("20% off");
    await exitOffer
      .getByRole("button", { name: /No thanks, lose this 20% off offer/i })
      .click();
    await expect(exitOffer).toBeHidden();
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

  test("closing paywall after viewing triggers 20% off exit offer checkout that unlocks scan", async ({
    page,
  }) => {
    let unlocked = false;
    let purchaseBody: Record<string, unknown> | null = null;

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
          sub: "sms|rider-exit",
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
          paidBalance: unlocked ? 20 : 0,
          totalPurchased: unlocked ? 20 : 0,
          enforced: true,
          adminBypass: false,
          user: {
            id: "u-exit",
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
    await page.route("**/api/search-credits/purchases", (route) => {
      purchaseBody = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-EXIT-E2E",
          payUrl: "https://muzobox.test/pay/exit-e2e",
          amount: 79,
          credits: 20,
          currency: "INR",
        }),
      });
    });
    await page.route("**/api/search-credits/purchases/SC-EXIT-E2E", (route) => {
      unlocked = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-EXIT-E2E",
          status: "PAID",
          amount: 79,
          credits: 20,
          balance: 20,
        }),
      });
    });

    await page.goto("/");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const paywall = page.getByRole("dialog");
    await expect(paywall).toBeVisible();
    await paywall.getByRole("button", { name: "Close payment modal" }).click();

    const exitOffer = page.getByRole("dialog");
    await expect(exitOffer).toBeVisible();
    await expect(exitOffer).toContainText("Wait — get 20% off before you go");
    await expect(exitOffer).toContainText("₹99");
    await expect(exitOffer).toContainText("₹79");
    await expect(exitOffer).toContainText("Pay now or lose this offer");

    await exitOffer
      .getByRole("button", { name: /Pay ₹79 now & save 20%/i })
      .click();

    await expect(page.getByText(/Found 2 confirmed ticket/i)).toBeVisible();
    expect(purchaseBody).toMatchObject({ exitDiscount: true });
  });

  test("resumed exit checkout shows the stored pack amount and credits", async ({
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
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sub: "sms|rider-resume",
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
          paidBalance: 0,
          totalPurchased: 0,
          enforced: true,
          adminBypass: false,
          user: {
            id: "u-resume",
            phone: "+919876543210",
            email: null,
            name: "Rider",
          },
        }),
      }),
    );
    await page.route("**/api/search-credits/purchases", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-RESUME-PACK",
          payUrl: "https://muzobox.test/pay/resume-pack",
          amount: 160,
          credits: 50,
          currency: "INR",
        }),
      }),
    );
    await page.route(
      "**/api/search-credits/purchases/SC-RESUME-PACK",
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            purchaseRef: "SC-RESUME-PACK",
            status: "PENDING",
            amount: 160,
            credits: 50,
            balance: 0,
          }),
        }),
    );

    await page.goto("/");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const paywall = page.getByRole("dialog");
    await expect(paywall).toBeVisible();
    await paywall.getByRole("button", { name: "Close payment modal" }).click();

    const exitOffer = page.getByRole("dialog");
    await expect(exitOffer).toContainText("₹79");
    await exitOffer
      .getByRole("button", { name: /Pay ₹79 now & save 20%/i })
      .click();

    await expect(
      exitOffer.getByRole("heading", {
        name: "Pay ₹160 for 50 credits (20% off)",
      }),
    ).toBeAttached();
    await expect(
      exitOffer.locator('iframe[title="Complete payment via Muzobox"]'),
    ).toBeVisible();
  });

  test("pressing Escape on paywall triggers 20% off exit offer and Escape closes it", async ({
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

    await page.goto("/");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    await expect(page.getByRole("dialog")).toContainText(
      "Your 3 free searches are used",
    );
    await page.keyboard.press("Escape");

    const exitOffer = page.getByRole("dialog");
    await expect(exitOffer).toBeVisible();
    await expect(exitOffer).toContainText("Wait — get 20% off before you go");
    await page.keyboard.press("Escape");
    await expect(exitOffer).toBeHidden();
  });

  test("closing paywall while Muzobox checkout is open does not open 20% off popup", async ({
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
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sub: "sms|rider-verifying",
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
          paidBalance: 0,
          user: {
            id: "u-verifying",
            phone: "+919876543210",
            email: null,
            name: "Rider",
          },
        }),
      }),
    );
    await page.route("**/api/search-credits/purchases", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-VERIFYING",
          payUrl: "https://muzobox.test/pay/verifying",
          amount: 99,
          credits: 20,
          currency: "INR",
        }),
      }),
    );
    await page.route("**/api/search-credits/purchases/SC-VERIFYING", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          purchaseRef: "SC-VERIFYING",
          status: "PENDING",
          amount: 99,
          credits: 20,
          balance: 0,
        }),
      }),
    );

    await page.goto("/");
    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const paywall = page.getByRole("dialog");
    await paywall
      .getByRole("button", { name: /Pay ₹\d+ for \d+ credits/i })
      .click();
    await expect(
      paywall.locator('iframe[title="Complete payment via Muzobox"]'),
    ).toBeVisible();

    await paywall.getByRole("button", { name: "Close payment modal" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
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

    await page.goto("/");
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

    await page.goto("/");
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

    await page.goto("/");
    await expect(page.getByRole("link", { name: "0 credits" })).toBeVisible();

    await searchDefaultRoute(page);
    await page.getByRole("button", { name: "Find Tickets" }).click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /Pay ₹\d+ for \d+ credits/i }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: /Pay ₹\d+ for \d+ credits/i })
      .click();

    // After poll completes PAID, paywall closes without triggering the exit offer and scan retries automatically.
    await expect(page.getByText(/Found 2 confirmed ticket/i)).toBeVisible();
    await expect(page.getByRole("dialog", { name: /20% off/i })).toHaveCount(0);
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
