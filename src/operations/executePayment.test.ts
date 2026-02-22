import { expect, it, jest } from "@jest/globals";
import { createPayment } from "./createPayment";
import { executePayment } from "./executePayment";
import { PaymentDoc } from "types";

jest.mock("scaffolding/vendor/sendVendorPayment", () => {
  const actual =
    jest.requireActual<typeof import("scaffolding/vendor/sendVendorPayment")>(
      "scaffolding/vendor/sendVendorPayment"
    );
  return {
    __esModule: true,
    sendVendorPayment: jest.fn(
      (recipient: string, amount: number) =>
        actual.sendVendorPayment(recipient, amount)
    ),
  };
});

it("executes payment through vendor interface", async () => {
  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 500,
  });
  const executed = await executePayment(payment._id);
  expect(executed.status).toBe("succeeded");
});

it("allows failed payments to be re-executed", async () => {
  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 650,
  });
  const first = await executePayment(payment._id);
  expect(first.status).toBe("failed");
  const second = await executePayment(payment._id);
  expect(second.status).toBe("failed");
});

it("prevents successful payments from being executed again", async () => {
  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 500,
  });
  await executePayment(payment._id);
  await expect(executePayment(payment._id)).rejects.toThrow(
    "already executed or in progress"
  );
});

it("prevents concurrent executions of payment", async () => {
  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 500,
  });
  const [first, second] = await Promise.allSettled([
    executePayment(payment._id),
    executePayment(payment._id),
  ]);
  const fulfilled = [first, second].filter((r) => r.status === "fulfilled");
  const rejected = [first, second].filter((r) => r.status === "rejected");
  expect(fulfilled).toHaveLength(1);
  expect(rejected).toHaveLength(1);
  if (rejected[0].status === "rejected") {
    expect(rejected[0].reason.message).toBe(
      "already executed or in progress"
    );
  }
});

it("throws when payment not found", async () => {
  await expect(executePayment("non-existent-id")).rejects.toThrow("not found");
});

it("throws when id is empty", async () => {
  await expect(executePayment("")).rejects.toThrow("invalid id");
});

it("throws when id is whitespace only", async () => {
  await expect(executePayment("   ")).rejects.toThrow("invalid id");
});

it("resets to failed when vendor throws so payment can be re-executed", async () => {
  const { sendVendorPayment } = await import(
    "scaffolding/vendor/sendVendorPayment"
  );
  (sendVendorPayment as unknown as { mockRejectedValueOnce: (err: Error) => void }).mockRejectedValueOnce(
    new Error("Vendor unavailable")
  );

  const payment = await createPayment({
    recipient: "advisor@example.com",
    amount: 500,
  });

  await expect(executePayment(payment._id)).rejects.toThrow(
    "Vendor unavailable"
  );

  const { collections } = await import("scaffolding/mongo");
  const afterFail = await collections.payments.findOne({ _id: payment._id });
  expect(afterFail?.status).toBe("failed");

  const reExecuted = await executePayment(payment._id);
  expect(reExecuted.status).toBe("succeeded");
});

it("executes legacy payment document without status field", async () => {
  const { collections } = await import("scaffolding/mongo");
  const { v4 } = await import("uuid");
  const _id = v4();
  await collections.payments.insertOne({
    _id,
    amount: 500,
    recipient: "legacy@example.com",
  } as PaymentDoc);

  const executed = await executePayment(_id);
  expect(executed.status).toBe("succeeded");
  expect(executed.recipient).toBe("legacy@example.com");
});
