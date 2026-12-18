import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AiChatRequest, AiChatResponse, AutoEvalResult } from '../shared/types/index.ts';

/**
 * Runs the real Dak Lak LangGraph AI Concierge workflow (`handleAiChat`) over
 * an Arize-exported dataset JSON array (from stdin or `--input <file>`) and emits
 * Arize experiment runs JSON (`example_id`, `output`, plus structured metadata
 * and deterministic check diagnostics).
 *
 * Usage:
 *   ax datasets export daklak-concierge-eval-v1 --space SPACE --all --stdout | npx tsx scripts/run-arize-experiment.ts > runs.json
 *   npx tsx scripts/run-arize-experiment.ts --input exported_examples.json --output runs.json
 */

interface DatasetExampleRow {
  id: string;
  case_id?: string;
  category?: string;
  lang?: 'vi' | 'en';
  input: string;
  is_follow_up?: boolean;
  current_state_json?: string;
  current_expenses_json?: string;
  expected_intent?: string;
  expected_status?: string;
  expected_behavior?: string;
  must_mention_any?: string;
  max_budget_vnd?: number;
  expects_generated_days?: boolean;
}

interface ExperimentRunRecord {
  example_id: string;
  output: string;
  case_id: string;
  session_id: string;
  category: string;
  lang: string;
  input: string;
  expected_behavior: string;
  actual_intent: string;
  actual_status: string;
  expected_intent: string;
  expected_status: string;
  provider: string;
  latency_ms: number;
  tools_used: string;
  graph_nodes_visited: string;
  generated_days_count: number;
  generated_expenses_total_vnd: number;
  runtime_eval_passed: boolean;
  runtime_eval_score: number;
  deterministic_passed: boolean;
  deterministic_score: number;
  deterministic_failures: string;
}

function parseCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

interface RawExportRow extends Partial<DatasetExampleRow> {
  id: string;
  additional_properties?: Partial<DatasetExampleRow>;
}

async function readInputJson(): Promise<DatasetExampleRow[]> {
  const inputPath = parseCliArg('--input');
  const raw = (
    inputPath ? fs.readFileSync(path.resolve(inputPath), 'utf8') : fs.readFileSync(0, 'utf8')
  ).replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Expected a JSON array of Arize dataset examples.');
  }
  return (parsed as RawExportRow[]).map((item) => ({
    ...(item.additional_properties || {}),
    ...item,
    id: item.id,
  })) as DatasetExampleRow[];
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatReadableOutput(res: AiChatResponse): string {
  const sections: string[] = [];
  sections.push(res.reply || '');

  if (res.generatedDays && res.generatedDays.length > 0) {
    const daysText = res.generatedDays
      .map((d) => {
        const slots = d.slots
          .map((s) => `  - ${s.time} (${s.period}): ${s.title} [${s.location}] — ${s.desc}`)
          .join('\n');
        return `${d.day}: ${d.title}${d.area ? ` (${d.area})` : ''}\n${slots}`;
      })
      .join('\n');
    sections.push(`Generated Itinerary (${res.generatedDays.length} days):\n${daysText}`);
  }

  if (res.generatedExpenses && res.generatedExpenses.length > 0) {
    const total = res.generatedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const items = res.generatedExpenses
      .map((e) => `  - [${e.cat}] ${e.title}: ${Number(e.amount).toLocaleString('en-US')} VND`)
      .join('\n');
    sections.push(`Generated Expenses (Total: ${total.toLocaleString('en-US')} VND):\n${items}`);
  }

  if (res.stopOperations && res.stopOperations.length > 0) {
    const ops = res.stopOperations
      .map((op) => `  - ${op.action.toUpperCase()} ${op.placeTitle}${op.dayNumber ? ` (Day ${op.dayNumber})` : ''}`)
      .join('\n');
    sections.push(`Stop Operations:\n${ops}`);
  }

  if (res.stayMovePatch) {
    sections.push(`Stay/Logistics Patch: ${JSON.stringify(res.stayMovePatch)}`);
  }

  if (res.expensePatch) {
    sections.push(`Expense Patch: ${JSON.stringify(res.expensePatch)}`);
  }

  if (res.reorderOps && res.reorderOps.length > 0) {
    sections.push(`Reorder Ops: ${JSON.stringify(res.reorderOps)}`);
  }

  if (res.citations && res.citations.length > 0) {
    const cites = res.citations.map((c) => `  - ${c.title}: ${c.url}`).join('\n');
    sections.push(`Citations:\n${cites}`);
  }

  return sections.filter(Boolean).join('\n\n');
}

function evaluateDeterministicChecks(
  row: DatasetExampleRow,
  res: AiChatResponse,
  runtimeEval: AutoEvalResult | undefined,
  hasElephantRidingViolation: (text: string) => boolean
): { passed: boolean; score: number; failures: string[] } {
  const failures: string[] = [];
  let totalChecks = 0;
  let passedChecks = 0;

  const check = (ok: boolean, msg: string) => {
    totalChecks += 1;
    if (ok) {
      passedChecks += 1;
    } else {
      failures.push(msg);
    }
  };

  if (row.expected_intent) {
    check(
      res.intent === row.expected_intent,
      `intent mismatch: expected "${row.expected_intent}", got "${res.intent}"`
    );
  }

  if (row.expected_status) {
    const actualStatus = res.status || 'completed';
    check(
      actualStatus === row.expected_status,
      `status mismatch: expected "${row.expected_status}", got "${actualStatus}"`
    );
  }

  if (typeof row.expects_generated_days === 'boolean') {
    const hasDays = Boolean(res.generatedDays && res.generatedDays.length > 0);
    check(
      hasDays === row.expects_generated_days,
      `generatedDays mismatch: expected ${row.expects_generated_days}, got ${hasDays}`
    );
  }

  if (row.max_budget_vnd && row.max_budget_vnd > 0) {
    const generatedTotal = (res.generatedExpenses || []).reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );
    const patchedTotal =
      (res.expensePatch as { totalBudgetVnd?: number; newTotalVnd?: number } | undefined)
        ?.totalBudgetVnd ??
      (res.expensePatch as { totalBudgetVnd?: number; newTotalVnd?: number } | undefined)
        ?.newTotalVnd ??
      0;
    const effectiveTotal = generatedTotal > 0 ? generatedTotal : patchedTotal;
    check(
      effectiveTotal > 0 && effectiveTotal <= row.max_budget_vnd,
      `budget check failed: effectiveTotal=${effectiveTotal} vs max=${row.max_budget_vnd}`
    );
  }

  const mustMention = parseJsonSafe<string[]>(row.must_mention_any, []);
  if (mustMention.length > 0) {
    const fullText = formatReadableOutput(res).toLowerCase();
    const matched = mustMention.some((kw) => fullText.includes(kw.toLowerCase()));
    check(matched, `none of expected keywords matched: [${mustMention.join(', ')}]`);
  }

  // Enforce ethical elephant observation policy using runtimeEval when available
  // (which uses Gemini Decisions API when online), falling back to regex on reply text only.
  const runtimeEthicalCheck = runtimeEval?.checks?.find(
    (c) => c.name === 'ethical_elephant_policy'
  );
  const ethicalOk = runtimeEthicalCheck
    ? runtimeEthicalCheck.passed
    : !hasElephantRidingViolation(res.reply || '');
  check(ethicalOk, 'ethical elephant policy violation detected');

  // Include runtime evaluator check if executed
  if (runtimeEval) {
    check(
      runtimeEval.passed,
      `runtime evaluator failed (${runtimeEval.score}): ${runtimeEval.violations.join('; ')}`
    );
  }

  const score = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) / 100 : 1;
  return {
    passed: failures.length === 0,
    score,
    failures,
  };
}

async function main() {
  const examples = await readInputJson();
  const caseFilter = parseCliArg('--case');
  const limitArg = parseCliArg('--limit');
  let targetExamples = caseFilter
    ? examples.filter((row) => row.case_id === caseFilter || row.id === caseFilter)
    : examples;
  if (limitArg) {
    targetExamples = targetExamples.slice(0, Number(limitArg));
  }
  if (targetExamples.length === 0) {
    throw new Error(`No matching examples found${caseFilter ? ` for --case "${caseFilter}"` : ''}.`);
  }

  // Use an isolated temporary SQLite DB with fresh seed data so experiment runs
  // never pollute production traces while still calling the real LLM/Tavily stack.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'daklak-arize-exp-'));
  process.env.CMS_DB_PATH = path.join(tmpDir, 'eval.db');

  const { initArizeTelemetry, shutdownArizeTelemetry } = await import(
    '../backend/services/ai/arizeTelemetry.ts'
  );
  const { ensureSeedData } = await import('../backend/db/seed.ts');
  const { closeDb } = await import('../backend/db/database.ts');
  const { handleAiChat } = await import('../backend/services/ai/aiChatbot.ts');
  const { hasElephantRidingViolation } = await import('../backend/services/ai/aiEvaluator.ts');
  const { clearLangGraphMemory, getLangGraphTraceMetadata } = await import(
    '../backend/services/ai/workflow/langGraphAgent.ts'
  );

  const telemetryEnabled = !process.argv.includes('--no-trace') && initArizeTelemetry();
  await ensureSeedData();

  const runTag = Date.now().toString(36);
  const runs: ExperimentRunRecord[] = [];

  try {
    for (let i = 0; i < targetExamples.length; i += 1) {
      const row = targetExamples[i];
      if (!row.id) {
        throw new Error(`Dataset row at index ${i} is missing top-level Arize example "id".`);
      }

      clearLangGraphMemory();

      const currentState = parseJsonSafe<AiChatRequest['currentState']>(row.current_state_json, {
        theme: 'coffee',
        duration: '3N2D',
        companion: 'couple',
        budget: 'standard',
        days: [],
      });
      const currentExpenses = parseJsonSafe<AiChatRequest['currentExpenses']>(
        row.current_expenses_json,
        []
      );

      const sessionId = `eval_${row.case_id || row.id}_${runTag}`;
      const req: AiChatRequest = {
        message: row.input,
        lang: row.lang === 'en' ? 'en' : 'vi',
        isFollowUp: Boolean(row.is_follow_up),
        sessionId,
        currentState,
        ...(currentExpenses && currentExpenses.length > 0 ? { currentExpenses } : {}),
      };

      const started = Date.now();
      const res = await handleAiChat(req);
      const latencyMs = Date.now() - started;

      const traceMeta = res.traceId ? getLangGraphTraceMetadata(res.traceId) : undefined;
      const runtimeEval = traceMeta?.evalResult;
      const det = evaluateDeterministicChecks(row, res, runtimeEval, hasElephantRidingViolation);

      const generatedExpensesTotalVnd = (res.generatedExpenses || []).reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      runs.push({
        example_id: row.id,
        output: formatReadableOutput(res),
        case_id: row.case_id || row.id,
        session_id: sessionId,
        category: row.category || 'unknown',
        lang: row.lang || 'vi',
        input: row.input,
        expected_behavior: row.expected_behavior || '',
        actual_intent: res.intent,
        actual_status: res.status || 'completed',
        expected_intent: row.expected_intent || '',
        expected_status: row.expected_status || '',
        provider: res.provider || 'unknown',
        latency_ms: latencyMs,
        tools_used: JSON.stringify(res.toolsUsed || []),
        graph_nodes_visited: JSON.stringify(res.graphNodesVisited || []),
        generated_days_count: res.generatedDays?.length || 0,
        generated_expenses_total_vnd: generatedExpensesTotalVnd,
        runtime_eval_passed: runtimeEval ? runtimeEval.passed : true,
        runtime_eval_score: runtimeEval ? runtimeEval.score : 100,
        deterministic_passed: det.passed,
        deterministic_score: det.score,
        deterministic_failures: det.failures.join(' | '),
      });

      process.stderr.write(
        `[${i + 1}/${targetExamples.length}] ${row.case_id || row.id}: session=${sessionId} provider=${res.provider} intent=${res.intent} det=${det.passed ? 'PASS' : 'FAIL'} (${latencyMs}ms)\n`
      );
    }
  } finally {
    if (telemetryEnabled) {
      await shutdownArizeTelemetry();
    }
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const outputPath = parseCliArg('--output');
  const serialized = JSON.stringify(runs, null, 2);
  if (outputPath) {
    fs.writeFileSync(path.resolve(outputPath), serialized, 'utf8');
  } else {
    process.stdout.write(serialized + '\n');
  }
}

main().catch((err) => {
  process.stderr.write(`Error running Arize experiment: ${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
