import { collections } from "scaffolding/mongo";
import { sendVendorPayment } from "scaffolding/vendor/sendVendorPayment";
import { PaymentDoc } from "types";

const EXECUTABLE_STATUSES = ["pending", "failed"] as const;

const EXECUTABLE_FILTER = {
  $or: [
    { status: { $in: EXECUTABLE_STATUSES } },
    { status: { $exists: false } },
  ],
};

export async function executePayment(id: string): Promise<PaymentDoc> {
  const idTrimmed = typeof id === "string" ? id.trim() : "";
  if (!idTrimmed) {
    throw new Error("invalid id");
  }

  const doc = await collections.payments.findOneAndUpdate(
    { _id: idTrimmed, ...EXECUTABLE_FILTER },
    { $set: { status: "executing" as const } },
    { returnDocument: "after" }
  );

  if (!doc) {
    const existing = await collections.payments.findOne({ _id: idTrimmed });
    if (!existing) {
      throw new Error("not found");
    }
    throw new Error("already executed or in progress");
  }

  try {
    const response = await sendVendorPayment(doc.recipient, doc.amount);
    const newStatus = response.type === "SUCCEEDED" ? "succeeded" : "failed";

    const updated = await collections.payments.findOneAndUpdate(
      { _id: idTrimmed, status: "executing" },
      { $set: { status: newStatus } },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new Error("execution state lost");
    }

    return updated;
  } catch (vendorError) {
    await collections.payments.updateOne(
      { _id: idTrimmed, status: "executing" },
      { $set: { status: "failed" as const } }
    );
    throw vendorError;
  }
}
