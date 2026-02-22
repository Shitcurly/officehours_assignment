export type PaymentStatus =
  | "pending"
  | "executing"
  | "succeeded"
  | "failed";

export type PaymentDoc = {
  _id: string;
  amount: number;
  recipient: string;
  status: PaymentStatus;
};
