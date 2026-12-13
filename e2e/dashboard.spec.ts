import { expect, test } from "@playwright/test";

test("menyimpan timer, tugas, dan statistik saat offline, lalu mereset lintas tab", async ({ page, context }) => {
  const stateRequests: string[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/state") stateRequests.push(request.method());
  });

  await page.clock.install({ time: new Date("2026-01-10T04:00:00Z") });
  await page.goto("/");
  await expect(page).toHaveTitle("Pomodoro for You");
  await expect.poll(() => page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  })).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await page.getByRole("button", { name: "Tambah tugas" }).click();
  await page.getByLabel("Nama tugas").fill("Tugas sintetis");
  await page.getByRole("button", { name: "Simpan" }).click();
  await page.getByRole("button", { name: "Sematkan tugas: Tugas sintetis" }).click();
  await page.getByRole("button", { name: "Mulai", exact: true }).click();
  await expect(page.getByRole("button", { name: "Jeda" })).toBeVisible();
  await page.clock.fastForward(25 * 60 * 1_000);
  await expect(page.getByText("Sesi fokus", { exact: true }).locator("..").locator(".metric-value")).toHaveText("1");

  const other = await context.newPage();
  await other.clock.setFixedTime(new Date("2026-01-10T04:25:00Z"));
  await other.goto("/");
  await expect(other.getByRole("checkbox", { name: "Tugas sintetis" })).toHaveCount(1);
  await expect(other.getByRole("timer")).toHaveText("05:00");
  await expect(other.getByText("Sesi fokus", { exact: true }).locator("..").locator(".metric-value")).toHaveText("1");

  await other.getByRole("button", { name: "Reset data", exact: true }).click();
  await other.getByRole("button", { name: "Reset semua data" }).click();
  await expect(other.getByText("Data di browser ini berhasil direset.")).toBeVisible();
  await expect(page.getByText("Belum ada tugas.")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await page.reload();
  await expect(page.getByText("Belum ada tugas.")).toBeVisible();
  expect(stateRequests).toEqual([]);
});
