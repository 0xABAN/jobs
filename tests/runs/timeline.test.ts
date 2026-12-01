import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { readTurns, timeline } from "../../src/runs/timeline.ts";
import { tempDir } from "../helpers.ts";

function event(t: number, type: string, fields: object = {}): string {
  return JSON.stringify({ t, type, ...fields });
}

function stream(t: number, inner: object): string {
  return event(t, "stream_event", { event: inner });
}

function toolUse(id: string, name: string): object {
  return { type: "tool_use", id, name };
}

function toolResult(id: string): object {
  return { type: "tool_result", tool_use_id: id };
}

const TRANSCRIPT = [
  event(0.5, "system", { subtype: "init" }),
  stream(2.0, { type: "message_start" }),
  stream(3.0, { type: "content_block_start", content_block: { type: "thinking" } }),
  stream(5.0, { type: "content_block_stop" }),
  stream(5.5, { type: "content_block_start", content_block: { type: "tool_use" } }),
  event(5.8, "assistant", {
    message: { content: [toolUse("a", "mcp__playwright__browser_snapshot"), toolUse("b", "mcp__playwright__browser_click")] },
  }),
  stream(5.9, { type: "content_block_stop" }),
  stream(6.0, { type: "message_delta", usage: { output_tokens: 100 } }),
  stream(6.0, { type: "message_stop" }),
  event(8.0, "user", { message: { content: [toolResult("a")] } }),
  event(9.0, "user", { message: { content: [toolResult("b")] } }),
  stream(10.0, { type: "message_start" }),
  stream(12.0, { type: "content_block_start", content_block: { type: "text" } }),
].join("\n") + "\n";

test("splits each turn into model and tool time", async (t) => {
  const transcript = join(tempDir(t), "transcript.jsonl");
  writeFileSync(transcript, TRANSCRIPT);

  const [[first, second], elapsed] = await readTurns(transcript);

  assert.deepEqual([first.start, first.firstToken, first.thinking, first.modelEnd, first.end], [0.5, 3.0, 2.0, 6.0, 9.0]);
  assert.deepEqual(first.calls.map((call) => [call.name, call.seconds]), [["browser_snapshot", 2.0], ["browser_click", 3.0]]);
  assert.deepEqual([second.start, second.firstToken, second.modelEnd], [9.0, 12.0, null]);
  assert.equal(elapsed, 12.0);
});

test("the timeline of a running run", async (t) => {
  const runDir = tempDir(t);
  writeFileSync(join(runDir, "transcript.jsonl"), TRANSCRIPT);

  const report = await timeline(runDir);

  assert.ok(report.includes("Result: still running"));
  assert.ok(report.includes("   1    0.5     5.5 (   2.5    2.0    1.0)    100     3.0  browser_snapshot 2.0 · browser_click 3.0"));
  assert.ok(report.includes("  model   5.5s (46%): waiting 2.5s, thinking 2.0s, writing 1.0s"));
  assert.ok(report.includes("browser_click".padEnd(26) + "      1     3.0     3.0     3.0"));
});
