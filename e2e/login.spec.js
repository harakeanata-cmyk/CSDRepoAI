import { test, expect } from "@playwright/test";

// These tests only use the login page itself, so they work even without
// a Supabase connection.

test.describe("Login page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
  });

  test("shows the sign-in form", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(page.getByPlaceholder("you@ndmu.edu.ph")).toBeVisible();
    await expect(page.getByPlaceholder("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Log In" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("the home page also shows the sign-in form", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("the eye button shows and hides the password", async ({ page }) => {
    const password = page.getByPlaceholder("Password");
    await password.fill("Secret123!");
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");

    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });

  test("forgot password switches to the reset form and back", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send Reset Link" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeHidden();

    await page.getByRole("button", { name: "Back to sign in" }).click();
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("asking for a reset link without an email shows an error", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByRole("button", { name: "Send Reset Link" }).click();
    await expect(page.getByText(/enter your email/i)).toBeVisible();
  });
});

test.describe("Sign-in notices", () => {
  test("a deactivated account sees the Account Deactivated pop-up", async ({ page }) => {
    await page.goto("/login?auth_error=account-deactivated");

    const dialog = page.getByRole("alertdialog", { name: "Account Deactivated" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("contact an administrator");
    await expect(page).not.toHaveURL(/auth_error/);

    await dialog.getByRole("button", { name: "OK" }).click();
    await expect(dialog).toBeHidden();
  });

  test("an unregistered Google account sees a notice", async ({ page }) => {
    await page.goto("/login?auth_error=google-unregistered");
    await expect(page.getByRole("alert").filter({ hasText: "not registered in CSDRepoAI" })).toBeVisible();
  });

  test("an expired Google sign-in shows a clear message", async ({ page }) => {
    await page.goto("/?error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+state+not+found+or+expired");

    const notice = page.getByRole("alert").filter({ hasText: "Google sign-in session expired" });
    await expect(notice).toBeVisible();
    await expect(page).not.toHaveURL(/error_code/);

    await notice.getByRole("button", { name: "Dismiss notification" }).click();
    await expect(notice).toBeHidden();
  });
});

test.describe("Protected pages", () => {
  for (const path of ["/student", "/faculty", "/admin", "/student/submit", "/faculty/analytics"]) {
    test(`${path} sends signed-out visitors to the login page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    });
  }
});
