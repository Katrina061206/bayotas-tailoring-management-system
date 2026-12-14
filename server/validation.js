import { z } from "zod";

export const orderStatuses = ["received", "in_progress", "ready", "collected"];

const garmentTypes = [
  "Alteration",
  "Dress",
  "Shirt",
  "Suit",
  "Trousers",
  "Uniform",
];

function isValidDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const orderInputSchema = z.object({
  customerCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^CLIENT-\d{3,8}$/, "Use a synthetic code such as CLIENT-001."),
  garmentType: z.enum(garmentTypes),
  quantity: z.coerce.number().int().min(1).max(100),
  unitPrice: z
    .string()
    .regex(/^\d{1,7}(?:\.\d{1,2})?$/, "Enter a price with at most two decimal places.")
    .transform(Number),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDate, "Enter a valid calendar date."),
});

export const orderStatusSchema = z.object({
  status: z.enum(orderStatuses),
});

export const searchSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[A-Za-z0-9 -]*$/);

export const uuidSchema = z.string().uuid();

export function escapeLikeQuery(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}
