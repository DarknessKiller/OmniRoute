import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { CODEX_CHAT_DEFAULT_INSTRUCTIONS } from "../../open-sse/config/codexInstructions.ts";

// Request transformation only, never a real upstream/account. Close transitive DB imports.
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "codex-instructions-cache-"));
process.env.DATA_DIR = directory;
process.env.DISABLE_SQLITE_AUTO_BACKUP = "true";
const { CodexExecutor } = await import("../../open-sse/executors/codex.ts");
const { resetDbInstance } = await import("../../src/lib/db/core.ts");

type JsonRecord = Record<string, unknown>;

const model = "gpt-6.2-sol";
const executor = new CodexExecutor();

test.after(() => {
  resetDbInstance();
  fs.rmSync(directory, { recursive: true, force: true });
});

function transform(body: JsonRecord, endpoint = "/responses"): JsonRecord {
  // Verify JSON value types, not only an in-memory helper result.
  return JSON.parse(
    JSON.stringify(
      executor.transformRequest(model, { model, ...body }, true, {
        requestEndpointPath: endpoint,
        providerSpecificData: {},
      })
    )
  ) as JsonRecord;
}

function headText(body: JsonRecord, index = 0): string {
  const item = (body.input as JsonRecord[])[index];
  assert.equal(item?.role, "developer", "leading item must be the developer system prompt");
  const content = item.content as Array<{ text?: string }>;
  return content.map((part) => part.text ?? "").join("");
}

function userTurn(text = "hi"): JsonRecord[] {
  return [{ type: "message", role: "user", content: [{ type: "input_text", text }] }];
}

// GPT-6.x never caches top-level `instructions` (#20846). The Codex provider is the
// primary gpt-6.x-sol destination, and every translated request used to carry the
// prompt there — invisible to the automatic prompt cache on every turn.
test("#20846 codex translated request moves the default instructions into input", () => {
  const result = transform({ input: userTurn() });

  assert.equal("instructions" in result, false);
  assert.equal(headText(result), CODEX_CHAT_DEFAULT_INSTRUCTIONS);
  assert.equal((result.input as JsonRecord[])[1].role, "user");
});

test("#20846 codex passthrough moves the client's instructions into input", () => {
  const result = transform({
    _nativeCodexPassthrough: true,
    instructions: "You are Codex.",
    input: userTurn(),
  });

  assert.equal("instructions" in result, false);
  assert.equal(headText(result), "You are Codex.");
});

test("#20846 codex continuation keeps instructions when previous_response_id is set", () => {
  const result = transform({
    _nativeCodexPassthrough: true,
    instructions: "Keep me",
    previous_response_id: "resp_1",
    input: userTurn(),
  });

  assert.equal(result.instructions, "Keep me");
  assert.equal((result.input as JsonRecord[])[0].role, "user");
});

test("#20846 codex compact request keeps instructions", () => {
  const result = transform(
    { _nativeCodexPassthrough: true, instructions: "Keep me", input: userTurn() },
    "/responses/compact"
  );

  assert.equal(result.instructions, "Keep me");
});

test("#20846 developer message lands after Responses Lite additional_tools items", () => {
  const result = transform({
    instructions: "System prompt",
    input: [{ type: "additional_tools", tools: [] }, ...userTurn()],
  });

  const input = result.input as JsonRecord[];
  assert.equal(input[0].type, "additional_tools");
  assert.equal(headText(result, 1), "System prompt");
  assert.equal(input[2].role, "user");
});
