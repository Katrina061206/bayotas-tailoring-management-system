import test from "node:test";
import assert from "node:assert/strict";
import {
  escapeLikeQuery,
  orderInputSchema,
  orderStatusSchema,
  searchSchema,
} from "./validation.js";

test("order input accepts a synthetic client code and complete order-item details", () => {
  const result = orderInputSchema.safeParse({
    customerCode: "client-001",
    garmentType: "Dress",
    quantity: "2",
    unitPrice: "850.00",
    dueDate: "2027-01-15",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.customerCode, "CLIENT-001");
  assert.equal(result.data.quantity, 2);
  assert.equal(result.data.unitPrice, 850);
});

test("order input rejects names and invalid dates", () => {
  assert.equal(
    orderInputSchema.safeParse({
      customerCode: "Maria Santos",
      garmentType: "Dress",
      quantity: "1",
      unitPrice: "850.00",
      dueDate: "2027-02-29",
    }).success,
    false,
  );
});

test("order item quantity and unit price are bounded and precisely formatted", () => {
  const valid = {
    customerCode: "CLIENT-001",
    garmentType: "Dress",
    quantity: "1",
    unitPrice: "850.00",
    dueDate: "2027-01-15",
  };

  assert.equal(orderInputSchema.safeParse({ ...valid, quantity: "0" }).success, false);
  assert.equal(orderInputSchema.safeParse({ ...valid, quantity: "1.5" }).success, false);
  assert.equal(orderInputSchema.safeParse({ ...valid, unitPrice: "850.999" }).success, false);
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
