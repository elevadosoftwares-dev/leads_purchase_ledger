// OpenAI access for the AI features. Server-only: holds the API key from .env.
import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, Output, generateText } from "ai";
import type { z } from "zod";

const DEFAULT_MODEL = "gpt-4.1-mini";

/** Runs one prompt and returns an answer matching `schema`. Errors are safe to show the user. */
export async function aiObject<T>(
  instructions: string,
  prompt: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const apiKey = process.env["OPENAI_API_KEY"];
  if (!apiKey)
    throw new Error("AI is not configured. Set OPENAI_API_KEY in .env to use AI features.");
  const baseURL = process.env["OPENAI_BASE_URL"];
  const provider = createOpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  try {
    const { output } = await generateText({
      model: provider.responses(process.env["OPENAI_MODEL"] || DEFAULT_MODEL),
      instructions,
      prompt,
      maxRetries: 1,
      output: Output.object({ schema }),
      providerOptions: { openai: { store: false } },
    });
    return output;
  } catch (error) {
    throw friendly(error);
  }
}

function friendly(error: unknown): Error {
  console.error("[ai]", error);
  if (APICallError.isInstance(error)) {
    if (error.statusCode === 401)
      return new Error("The OpenAI API key was rejected. Check OPENAI_API_KEY in .env.");
    if (error.statusCode === 429)
      return new Error("AI is busy or out of credit right now. Please try again in a minute.");
  }
  return new Error("The AI request failed. Please try again.");
}
