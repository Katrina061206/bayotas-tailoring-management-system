import { HttpError } from "./errors.js";

export async function createPreparationChecklist({ garmentType, dueDate }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new HttpError(
      503,
      "AI preparation notes are not configured. Set OPENAI_API_KEY on the server.",
    );
  }

  const apiUrl = process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";
  let endpoint;
  try {
    endpoint = new URL(apiUrl);
  } catch {
    throw new HttpError(500, "OPENAI_API_URL must be a valid HTTPS URL.");
  }
  if (endpoint.protocol !== "https:") {
    throw new HttpError(500, "OPENAI_API_URL must use HTTPS.");
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.2,
        max_tokens: 350,
        messages: [
          {
            role: "system",
            content:
              "You assist a small tailoring workshop. Return exactly 4 concise, practical work-preparation checklist steps, one per line, without numbering or a heading. Use only the garment type and due date provided. Do not invent measurements, fabric details, people, or customer information.",
          },
          {
            role: "user",
            content: `Garment type: ${garmentType}\nDue date: ${dueDate}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    console.error("AI provider request failed", { name: error.name });
    throw new HttpError(502, "The AI provider could not be reached. Check the server configuration.");
  }

  if (!response.ok) {
    console.error("AI provider returned a non-success status", response.status);
    throw new HttpError(502, "The AI provider could not generate a preparation checklist.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new HttpError(502, "The AI provider returned invalid JSON.");
  }
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new HttpError(502, "The AI provider returned an unsupported response.");
  }

  const checklist = content
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);

  if (checklist.length !== 4 || checklist.some((step) => step.length > 240)) {
    throw new HttpError(502, "The AI provider returned an invalid checklist.");
  }

  return checklist;
}
