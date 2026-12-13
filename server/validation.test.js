import test from "node:test";
import assert from "node:assert/strict";
import {
  escapeLikeQuery,
  orderInputSchema,
  orderStatusSchema,
  searchSchema,
} from "./validation.js";

test("order input accepts synthetic client codes and valid garment details", () => {
  const result = orderInputSchema.safeParse({
    customerCode: "client-001",
    garmentType: "Dress",
    dueDate: "2027-01-15",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.customerCode, "CLIENT-001");
});

test("order input rejects names and invalid dates", () => {
  assert.equal(
    orderInputSchema.safeParse({
      customerCode: "Maria Santos",
      garmentType: "Dress",
      dueDate: "2027-02-29",
    }).success,
    false,
  );
});

test("status and search inputs are bounded to supported values", () => {
  assert.equal(orderStatusSchema.safeParse({ status: "ready" }).success, true);
  assert.equal(orderStatusSchema.safeParse({ status: "cancelled" }).success, false);
  assert.equal(searchSchema.safeParse("CLIENT-001").success, true);
  assert.equal(searchSchema.safeParse("x".repeat(81)).success, false);
  assert.equal(searchSchema.safeParse("CLIENT-001,role.eq.admin").success, false);
});

test("search metacharacters are escaped before use in a LIKE pattern", () => {
  assert.equal(escapeLikeQuery("50%_off\\today"), "50\\%\\_off\\\\today");
});
