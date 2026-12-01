import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { finalMessage } from "../../src/agent/transcript.ts";
import { tempDir } from "../helpers.ts";

test("the final message is the run's result, even across a U+2028", async (t) => {
  const events = [
    { type: "assistant", message: { content: [{ type: "text", text: "thinking out loud" }] } },
    { type: "result", subtype: "success", result: "line one still the same record" },
  ];
  const transcript = join(tempDir(t), "transcript.jsonl");
  writeFileSync(transcript, events.map((event) => JSON.stringify(event) + "\n").join(""));

  assert.equal(await finalMessage(transcript), "line one still the same record");
});

test("a run that never reports a result has no final message", async (t) => {
  const transcript = join(tempDir(t), "transcript.jsonl");
  writeFileSync(transcript, JSON.stringify({ type: "system", subtype: "init" }) + "\n");

  assert.equal(await finalMessage(transcript), "");
});
