import type { ToolId } from './types';

/**
 * A write-only channel for the "What helps" log.
 *
 * Locked screens may report that a tool was used or that the person feels
 * better, but they never read anything back: nothing here returns stored data.
 * The store registers the sink once it has loaded.
 */

export interface ActivitySink {
  use(tool: ToolId): void;
  feelBetter(): void;
}

let sink: ActivitySink | null = null;

export function setActivitySink(next: ActivitySink | null): void {
  sink = next;
}

export function noteUse(tool: ToolId): void {
  sink?.use(tool);
}

export function noteFeelBetter(): void {
  sink?.feelBetter();
}
