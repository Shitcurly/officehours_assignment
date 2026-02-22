import { getOnePayment } from "scaffolding/getOnePayment";
import { collections } from "scaffolding/mongo";
import { PaymentDoc } from "types";
import { v4 } from "uuid";

const MIN_AMOUNT_CENTS = 1;
const MAX_AMOUNT_CENTS = 99_999_99; // $999,999.99

type Params = {
  amount: number;
  recipient: string;
};

function validateCreateParams(params: Params): void {
  if (params.amount < 0) {
    throw new Error("amount must be non-negative");
  }
  if (params.amount < MIN_AMOUNT_CENTS) {
    throw new Error("amount must be at least 1 cent");
  }
  if (!Number.isInteger(params.amount)) {
    throw new Error("amount must be an integer (cents)");
  }
  if (params.amount > MAX_AMOUNT_CENTS) {
    throw new Error("amount exceeds maximum allowed");
  }
  const recipient = typeof params.recipient === "string" ? params.recipient.trim() : "";
  if (!recipient) {
    throw new Error("recipient is required");
  }
}

export async function createPayment(params: Params): Promise<PaymentDoc> {
  validateCreateParams(params);
  const recipient = params.recipient.trim();

  const _id = v4();
  const inserted = await tryInsertPayment(_id, recipient, params.amount);
  if (!inserted) {
    const retryId = v4();
    await collections.payments.insertOne({
      _id: retryId,
      amount: params.amount,
      recipient,
      status: "pending",
    });
    return await getOnePayment(retryId);
  }
  return await getOnePayment(_id);
}

async function tryInsertPayment(
  _id: string,
  recipient: string,
  amount: number
): Promise<boolean> {
  try {
    await collections.payments.insertOne({
      _id,
      amount,
      recipient,
      status: "pending",
    });
    return true;
  } catch (err: unknown) {
    const isDuplicateKey =
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: number }).code === 11000;
    if (isDuplicateKey) {
      return false;
    }
    throw err;
  }
}
