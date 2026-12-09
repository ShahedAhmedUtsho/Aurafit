import { expect, test, type Locator, type Page } from "@playwright/test";

// Test 2 builds on the history test 1 creates (its weight is prefilled from it).
// Both share one page and one login: sign-in is rate limited (5 a minute), so
// logging in once per run keeps repeated runs from being locked out.
test.describe.configure({ mode: "serial" });

let page: Page;

test.beforeAll(async ({ browser }) => {
  // A page made here does not get the config's `use` options, so repeat them.
  page = await browser.newPage({
    baseURL: "http://localhost:3000",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await logIn(page);
});

test.afterAll(async () => {
  await page.close();
});

async function logIn(page: Page) {
  // Through the real login form, as a user would.
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.E2E_EMAIL!);
  await page.getByRole("textbox", { name: "Password" }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** Logged set rows of one exercise card, e.g. "Set 1: 40 kg × 10. Done…". */
const doneSets = (card: Locator) => card.getByRole("button", { name: /^Set \d+: .*\. Done/ });

test("log a workout from a routine, survive a reload, finish", async () => {
  // Start the routine from the routines page.
  await page.goto("/routines");
  await page.getByRole("button", { name: "Start" }).first().click();
  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByRole("heading", { name: "E2E Push", level: 1 })).toBeVisible();

  const bench = page.getByRole("article", { name: "Barbell Bench Press" });
  await expect(bench).toBeVisible();

  // First time: no suggested weight, so type one. Reps come prefilled; set them anyway.
  await bench.getByRole("textbox", { name: /^Weight/ }).fill("40");
  await bench.getByRole("textbox", { name: /^Reps/ }).fill("10");
  await bench.getByRole("textbox", { name: /^Reps/ }).blur();

  for (let i = 1; i <= 3; i++) {
    await bench.getByRole("button", { name: "Complete set" }).click();
    await expect(doneSets(bench)).toHaveCount(i);
    // The rest timer starts after each set; skip it.
    await page
      .getByRole("timer", { name: "Rest timer" })
      .getByRole("button", { name: "Skip" })
      .click();
  }
  await expect(doneSets(bench).first()).toContainText("40 kg × 10");

  // Every logged set is already on the server: a reload loses nothing.
  await page.reload();
  const benchAfter = page.getByRole("article", { name: "Barbell Bench Press" });
  await expect(doneSets(benchAfter)).toHaveCount(3);

  // Finish -> confirm -> summary.
  await page.getByRole("button", { name: "Finish" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Finish workout?");
  await dialog.getByRole("button", { name: "Finish" }).click();

  await expect(page).toHaveURL(/\/workout\/summary\//);
  await expect(page.getByRole("heading", { name: "Workout saved" })).toBeVisible();
  const sets = page.getByRole("term").filter({ hasText: "Sets" }).locator("xpath=..");
  await expect(sets).toContainText("3");
  // Set 1 as typed; sets 2–3 took its weight and kept their prefilled 8 reps.
  await expect(page.getByText("40 kg × 10, 40 kg × 8, 40 kg × 8")).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "1,040 kg" })).toBeVisible();
});

test("edit and delete sets, add and reorder exercises, discard", async () => {
  await page.goto("/workout");
  await page.getByRole("button", { name: "Start E2E Push" }).click();
  await expect(page.getByRole("heading", { name: "E2E Push", level: 1 })).toBeVisible();

  const bench = page.getByRole("article", { name: "Barbell Bench Press" });
  // Second session: the engine prefilled the weight from last time.
  await expect(bench.getByRole("textbox", { name: /^Weight/ })).not.toHaveValue("");
  await bench.getByRole("button", { name: "Complete set" }).click();
  await expect(doneSets(bench)).toHaveCount(1);
  await page.getByRole("timer").getByRole("button", { name: "Skip" }).click();

  // Edit the logged set: open it, add a rep with the + button, save.
  await doneSets(bench).first().click();
  const repsBefore = Number(await bench.getByRole("textbox", { name: /^Reps/ }).inputValue());
  await bench.getByRole("button", { name: "Increase reps by 1" }).click();
  await bench.getByRole("button", { name: "Save changes" }).click();
  await expect(doneSets(bench).first()).toContainText(`× ${repsBefore + 1}`);

  // Delete it again.
  await doneSets(bench).first().click();
  await bench.getByRole("button", { name: "Delete this set" }).click();
  await expect(doneSets(bench)).toHaveCount(0);

  // Add an exercise from the picker.
  await page.getByRole("button", { name: "Add exercise" }).click();
  const picker = page.getByRole("dialog", { name: "Add exercises" });
  await picker.getByRole("searchbox", { name: "Search exercises" }).fill("Triceps Pushdown");
  await picker.getByRole("button", { name: /^Add Triceps Pushdown/ }).click();
  await picker.getByRole("button", { name: /^Done/ }).click();
  const titles = page.getByRole("article").getByRole("heading", { level: 2 });
  await expect(titles).toHaveText(["Barbell Bench Press", "Overhead Press", "Triceps Pushdown"]);

  // Move it up one place.
  await page.getByRole("button", { name: "Options for Triceps Pushdown" }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect(titles).toHaveText(["Barbell Bench Press", "Triceps Pushdown", "Overhead Press"]);
  await page.reload();
  await expect(titles).toHaveText(["Barbell Bench Press", "Triceps Pushdown", "Overhead Press"]);

  // Discard, with confirmation.
  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("heading", { name: "Start from a routine" })).toBeVisible();
});
