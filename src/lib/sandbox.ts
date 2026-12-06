import "server-only";
import { getQuickJS, shouldInterruptAfterDeadline } from "quickjs-emscripten";

export interface TestRun {
  passed: number;
  total: number;
  error?: string;
}

/**
 * Runs untrusted student code inside a QuickJS WebAssembly VM: no filesystem, network, process or Node APIs,
 * with a CPU deadline and a memory cap. Never use node:vm for this; it is not a security boundary.
 */
export async function runTests(code: string, tests: { input: unknown[]; expected: unknown }[]): Promise<TestRun> {
  if (code.length > 20_000) return { passed: 0, total: tests.length, error: "Code is longer than 20,000 characters" };
  const QuickJS = await getQuickJS();
  const harness = `
${code}
;(function(){
  var tests = ${JSON.stringify(tests)};
  var ok = 0;
  for (var i = 0; i < tests.length; i++) {
    try { if (JSON.stringify(solve.apply(null, JSON.parse(JSON.stringify(tests[i].input)))) === JSON.stringify(tests[i].expected)) ok++; } catch (e) {}
  }
  return ok;
})()`;
  try {
    const passed = QuickJS.evalCode(harness, {
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 1500),
      memoryLimitBytes: 32 * 1024 * 1024,
    });
    return { passed: Number(passed) || 0, total: tests.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
    return { passed: 0, total: tests.length, error: /interrupted/i.test(msg) ? "Timed out after 1.5s (infinite loop?)" : msg.slice(0, 200) };
  }
}
