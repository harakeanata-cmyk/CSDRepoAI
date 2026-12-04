import { test, expect } from "@playwright/test";

// These tests sign in for real, so they need:
//  - VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env (when testing locally)
//  - test accounts, also in .env (never put passwords in this file):
//      E2E_STUDENT_EMAIL / E2E_STUDENT_PASSWORD
//      E2E_FACULTY_EMAIL / E2E_FACULTY_PASSWORD
//      E2E_ADMIN_EMAIL   / E2E_ADMIN_PASSWORD
// A test is skipped when what it needs is not set.

const supabaseReady = Boolean(process.env.E2E_BASE_URL || (
  process.env.VITE_SUPABASE_URL?.startsWith("https://") && process.env.VITE_SUPABASE_ANON_KEY
));

async function signIn(page, email, password) {
  await page.goto("/login");
  await page.getByPlaceholder("you@ndmu.edu.ph").fill(email);
  await page.getByPlaceholder("Password").fill(password);
  await page.getByRole("button", { name: "Log In" }).click();
}

test("a wrong password shows an error and stays on the login page", async ({ page }) => {
  test.skip(!supabaseReady, "Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to run this test.");

  await signIn(page, "e2e-nobody@ndmu.edu.ph", "Wrong-Password-123!");
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

for (const role of ["student", "faculty", "admin"]) {
  const prefix = `E2E_${role.toUpperCase()}`;
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];

  test(`a ${role} signs in, lands on the ${role} dashboard, and can sign out`, async ({ page }) => {
    test.skip(!supabaseReady || !email || !password, `Set ${prefix}_EMAIL and ${prefix}_PASSWORD in .env to run this test.`);

    await signIn(page, email, password);
    await expect(page).toHaveURL(new RegExp(`/${role}$`), { timeout: 15_000 });
    await expect(page.getByText("Checking your session...")).toBeHidden();

    // Other roles' dashboards send the user back to their own.
    const otherRole = role === "student" ? "faculty" : "student";
    await page.goto(`/${otherRole}`);
    await expect(page).toHaveURL(new RegExp(`/${role}$`));

    // Signing out returns to the login page, and the dashboard is locked again.
    await page.getByRole("button", { name: /log ?out|sign ?out/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(`/${role}`);
    await expect(page).toHaveURL(/\/login$/);
  });
}
