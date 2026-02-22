import { expect, it } from "@jest/globals";
import { collections } from "scaffolding/mongo";
import { createPayment } from "./createPayment";

it("persists payment", async () => {
  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 5000,
  });

  expect(payment.recipient).toBe("advisor@example.com");
  expect(payment.amount).toBe(5000);
  expect(payment.status).toBe("pending");
  expect(payment._id).toBeDefined();

  const fromDb = await collections.payments.findOne({ _id: payment._id });
  expect(fromDb).not.toBeNull();
  expect(fromDb?.recipient).toBe("advisor@example.com");
  expect(fromDb?.amount).toBe(5000);
  expect(fromDb?.status).toBe("pending");
});

it("errors if negative amount", async () => {
  await expect(
    createPayment({ recipient: "advisor@example.com", amount: -100 })
  ).rejects.toThrow("amount must be non-negative");
});

it("errors if zero amount", async () => {
  await expect(
    createPayment({ recipient: "advisor@example.com", amount: 0 })
  ).rejects.toThrow("amount must be at least 1 cent");
});

it("errors if fractional cents", async () => {
  await expect(
    createPayment({ recipient: "advisor@example.com", amount: 10.5 })
  ).rejects.toThrow("amount must be an integer (cents)");
});

it("errors if amount exceeds maximum", async () => {
  await expect(
    createPayment({
      recipient: "advisor@example.com",
      amount: 100_000_00,
    })
  ).rejects.toThrow("amount exceeds maximum allowed");
});

it("errors if recipient is empty", async () => {
  await expect(
    createPayment({ recipient: "", amount: 100 })
  ).rejects.toThrow("recipient is required");
});

it("errors if recipient is whitespace only", async () => {
  await expect(
    createPayment({ recipient: "   ", amount: 100 })
  ).rejects.toThrow("recipient is required");
});

it("trims recipient", async () => {
  const payment = await createPayment({
    recipient: "  advisor@example.com  ",
    amount: 100,
  });
  expect(payment.recipient).toBe("advisor@example.com");
});

it("accepts amount at minimum (1 cent) and at max boundary", async () => {
  const min = await createPayment({
    recipient: "a@b.co",
    amount: 1,
  });
  expect(min.amount).toBe(1);

  const max = await createPayment({
    recipient: "b@b.co",
    amount: 99_999_99,
  });
  expect(max.amount).toBe(99_999_99);
});
