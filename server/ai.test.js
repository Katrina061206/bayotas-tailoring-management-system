import test from "node:test";
import assert from "node:assert/strict";
import { createPreparationChecklist } from "./ai.js";

test("AI preparation notes report missing server credentials explicitly", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    await assert.rejects(
      createPreparationChecklist({ garmentType: "Dress", dueDate: "2027-01-15" }),
      (error) => error.status === 503 && /OPENAI_API_KEY/.test(error.message),
    );
  } finally {
    if (previousKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousKey;
    }
  }
});

test("AI provider endpoint must use HTTPS", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousUrl = process.env.OPENAI_API_URL;
  process.env.OPENAI_API_KEY = "test-key-not-used";
  process.env.OPENAI_API_URL = "http://example.test/api";

  try {
    await assert.rejects(
      createPreparationChecklist({ garmentType: "Dress", dueDate: "2027-01-15" }),
      (error) => error.status === 500 && /HTTPS/.test(error.message),
    );
  } finally {
    if (previousKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousKey;
    }
    if (previousUrl === undefined) {
      delete process.env.OPENAI_API_URL;
    } else {
      process.env.OPENAI_API_URL = previousUrl;
    }
  }
});
