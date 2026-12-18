import { GoogleGenAI } from '@google/genai';
import {
  LLM_MODEL_NAME,
  LLM_PROVIDER,
  LLM_SYSTEM,
  LLM_TOKEN_COUNT_COMPLETION,
  LLM_TOKEN_COUNT_PROMPT,
  LLM_TOKEN_COUNT_TOTAL,
  OpenInferenceSpanKind,
} from '@arizeai/openinference-semantic-conventions';
import { getGeminiApiKey, getGeminiDecisionModel } from '../../config.ts';
import type {
  AccommodationRecord,
  AgenticIntent,
  AiChatRequest,
  BudgetType,
  CapacityAndLogisticsPlan,
  FollowUpActionType,
  IntakeState,
  Language,
  LogisticsRecord,
  RankedPlaceItem,
  ThemeType,
} from '../../../shared/types/index.ts';
import { withOpenInferenceSpan } from './arizeTelemetry.ts';

export type DecisionQuestionSpec =
  | { type: 'noul'; instructions: string }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> }
  | { type: 'score'; instructions: string; criteria: string[] };

export interface DecisionAnswerRecord {
  type?: 'noul' | 'choice' | 'score';
  noul?: number;
  choice?: string;
  score?: number;
  confidence?: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

export interface DecisionApiResult {
  model: string;
  answers: Record<string, DecisionAnswerRecord>;
  totalInputTokens: number;
}

export interface DecisionsCallOptions {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

let cachedClientKey = '';
let cachedClient: GoogleGenAI | null = null;

function getDecisionsClient(apiKey: string): GoogleGenAI {
  if (cachedClient && cachedClientKey === apiKey) {
    return cachedClient;
  }
  cachedClient = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  cachedClientKey = apiKey;
  return cachedClient;
}

/**
 * Calls the Gemini Decisions API (`gemini-decision-1`, `v1beta`) with OpenInference
 * LLM tracing and timeout safety. Supports custom `fetchFn` injection for unit tests.
 */
export async function runGeminiDecisions(
  spanName: string,
  input: string,
  questions: Record<string, DecisionQuestionSpec>,
  options?: DecisionsCallOptions
): Promise<DecisionApiResult | null> {
  const model = getGeminiDecisionModel();
  const apiKey = getGeminiApiKey();
  if (!model || !apiKey || Object.keys(questions).length === 0) {
    return null;
  }

  const timeoutMs = options?.timeoutMs ?? 4500;

  return withOpenInferenceSpan(
    spanName,
    {
      kind: OpenInferenceSpanKind.LLM,
      input: {
        model,
        input: input.slice(0, 2500),
        questionKeys: Object.keys(questions),
      },
      attributes: {
        [LLM_MODEL_NAME]: model,
        [LLM_PROVIDER]: 'google',
        [LLM_SYSTEM]: 'gemini',
        'gemini.api_surface': 'decisions_v1beta',
      },
      formatOutput: (res) =>
        res
          ? {
              model: res.model,
              answers: res.answers,
              totalInputTokens: res.totalInputTokens,
            }
          : { fallback: true },
      onSuccess: (span, res) => {
        if (res && res.totalInputTokens > 0) {
          span.setAttribute(LLM_TOKEN_COUNT_PROMPT, res.totalInputTokens);
          span.setAttribute(LLM_TOKEN_COUNT_COMPLETION, 0);
          span.setAttribute(LLM_TOKEN_COUNT_TOTAL, res.totalInputTokens);
        }
      },
    },
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        // Use injected fetchFn when tests provide a mock fetch; otherwise use @google/genai SDK
        if (options?.fetchFn && options.fetchFn !== fetch) {
          const resp = await options.fetchFn(
            'https://generativelanguage.googleapis.com/v1beta/decisions',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
              },
              signal: controller.signal,
              body: JSON.stringify({ model, input, questions }),
            }
          );
          if (!resp.ok) return null;
          const data = (await resp.json()) as {
            answers?: Record<string, DecisionAnswerRecord>;
            usage?: { total_input_tokens?: number; total_tokens?: number };
          };
          if (!data?.answers) return null;
          return {
            model,
            answers: data.answers,
            totalInputTokens: data.usage?.total_input_tokens ?? data.usage?.total_tokens ?? 0,
          };
        }

        const ai = getDecisionsClient(apiKey);
        const sdkPromise = ai.decisions.create({
          model,
          input,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          questions: questions as any,
        });
        const timeoutPromise = new Promise<null>((resolve) => {
          controller.signal.addEventListener('abort', () => resolve(null), { once: true });
        });
        const result = await Promise.race([sdkPromise, timeoutPromise]);
        if (!result || !result.answers) return null;

        const answers = result.answers as unknown as Record<string, DecisionAnswerRecord>;
        const usage = (result as unknown as {
          usage?: { total_input_tokens?: number; total_tokens?: number };
        }).usage;

        return {
          model,
          answers,
          totalInputTokens: usage?.total_input_tokens ?? usage?.total_tokens ?? 0,
        };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
  );
}

export interface TurnRoutingDecision {
  intent: AgenticIntent;
  intentConfidence: number;
  replyLanguage: Language;
  needsLiveWebSearch: boolean;
  hasTravelersInfo: boolean;
  hasDatesOrDurationInfo: boolean;
  hasBudgetInfo: boolean;
  theme: ThemeType;
  budgetTier: BudgetType;
  model: string;
}

const VALID_INTENTS: AgenticIntent[] = ['general_qa', 'plan_trip', 'modify_stops'];
const VALID_THEMES: ThemeType[] = ['coffee', 'culture', 'nature', 'cuisine'];
const VALID_BUDGETS: BudgetType[] = ['budget', 'standard', 'luxury'];

/**
 * Evaluates top-level turn intent, language, Tavily web-search need, slot completeness,
 * theme, and budget tier in a single calibrated Decisions API pass.
 */
export async function decideTurnRouting(
  req: AiChatRequest,
  options?: DecisionsCallOptions
): Promise<TurnRoutingDecision | null> {
  const draftSummary = req.draftIntake
    ? JSON.stringify({
        intent: req.draftIntake.intent,
        travelersCount: req.draftIntake.travelersCount,
        companionType: req.draftIntake.companionType,
        travelDates: req.draftIntake.travelDates,
        duration: req.draftIntake.duration,
        totalBudgetVnd: req.draftIntake.totalBudgetVnd,
        budgetTier: req.draftIntake.budgetTier,
        mainPurpose: req.draftIntake.mainPurpose,
        missingFields: req.draftIntake.missingFields,
      })
    : 'none';

  const activeDaysSummary =
    req.currentState.days.length > 0
      ? req.currentState.days
          .map((d, idx) => `Day ${idx + 1}: ${d.slots.map((s) => s.title).join(', ')}`)
          .join(' | ')
      : 'empty (no active itinerary yet)';

  const input = [
    `UI language: ${req.lang}`,
    `isFollowUp: ${String(req.isFollowUp)}`,
    `Active itinerary: ${activeDaysSummary}`,
    `Previous draftIntake: ${draftSummary}`,
    `User message: ${req.message}`,
  ].join('\n');

  const res = await runGeminiDecisions(
    'gemini_decisions_turn_routing',
    input,
    {
      intent: {
        type: 'choice',
        instructions:
          'Classify the user message intent for the Dak Lak Travel Concierge. Any pure question about places, weather, seasons, food, ticket prices, hotels/homestays, or policies (even if mentioning elephant tours or stays) is general_qa unless the user explicitly asks to build or edit an itinerary.',
        criteria: {
          general_qa:
            'Asking a question or requesting travel advice, recommendations, ticket prices, weather/seasons, food specialties, stay suggestions, or policy info without asking to generate or modify an itinerary.',
          plan_trip:
            'Asking to plan, design, build, or consult on a Dak Lak trip/itinerary, or supplying trip constraints (travelers, dates, budget) to complete a pending trip intake.',
          modify_stops:
            'Explicitly asking to add, remove, or swap a specific stop in an existing active itinerary.',
        },
      },
      reply_language: {
        type: 'choice',
        instructions: 'Which language is the user message written in?',
        criteria: {
          vi: 'Vietnamese (including unaccented Vietnamese).',
          en: 'English.',
        },
      },
      needs_live_web_search: {
        type: 'noul',
        instructions:
          'Does answering this message benefit from live web search (e.g., ticket prices, opening hours, external landmarks like KoTam, festivals, transport, weather, or up-to-date tour policies)?',
      },
      has_travelers_info: {
        type: 'noul',
        instructions:
          'Considering both the user message and previous draftIntake, is the traveler count or group type (solo, couple, family, friends, or number of people) known?',
      },
      has_dates_or_duration_info: {
        type: 'noul',
        instructions:
          'Considering both the user message and previous draftIntake, are the travel dates/month or trip duration (e.g. 2N1D, 3 days, March, December) explicitly specified? Vague phrases like "vài ngày" or "soon" are NO.',
      },
      has_budget_info: {
        type: 'noul',
        instructions:
          'Considering both the user message and previous draftIntake, is a budget amount (e.g. 6 million VND) or budget tier (budget/saving, standard, luxury) specified?',
      },
      theme: {
        type: 'choice',
        instructions: 'What is the primary Dak Lak travel theme requested by the user?',
        criteria: {
          coffee: 'Specialty coffee, coffee blossoms, coffee harvest, farms, museums, cafes.',
          culture: 'Ede / M-nong heritage, longhouses, gongs, museums, weaving villages.',
          nature: 'Waterfalls (Dray Nur), lakes (Lak Lake), Yok Don National Park, trekking, wildlife.',
          cuisine: 'Local food, specialties (bun do, grilled chicken, com lam, food streets).',
        },
      },
      budget_tier: {
        type: 'choice',
        instructions:
          'What budget tier fits the user request (for Dak Lak: <= 1.2M VND/person/day or saving = budget; 1.2M-3M = standard; luxury/resort or > 3M/person/day = luxury)?',
        criteria: {
          budget: 'Tight/economical/saving budget or backpacker trip.',
          standard: 'Mid-range / standard comfort budget or unspecified.',
          luxury: 'High-end / luxury resort / premium private experience.',
        },
      },
    },
    options
  );

  if (!res) return null;

  const intentAns = res.answers.intent;
  const rawIntent = intentAns?.choice as AgenticIntent | undefined;
  if (!rawIntent || !VALID_INTENTS.includes(rawIntent)) return null;

  const langChoice = res.answers.reply_language?.choice;
  const themeChoice = res.answers.theme?.choice as ThemeType | undefined;
  const budgetChoice = res.answers.budget_tier?.choice as BudgetType | undefined;

  return {
    intent: rawIntent,
    intentConfidence: intentAns?.confidence ?? 0,
    replyLanguage: langChoice === 'en' ? 'en' : langChoice === 'vi' ? 'vi' : req.lang,
    needsLiveWebSearch: (res.answers.needs_live_web_search?.noul ?? 0.5) >= 0.45,
    hasTravelersInfo: (res.answers.has_travelers_info?.noul ?? 0) >= 0.5,
    hasDatesOrDurationInfo: (res.answers.has_dates_or_duration_info?.noul ?? 0) >= 0.5,
    hasBudgetInfo: (res.answers.has_budget_info?.noul ?? 0) >= 0.5,
    theme: themeChoice && VALID_THEMES.includes(themeChoice) ? themeChoice : req.currentState.theme,
    budgetTier:
      budgetChoice && VALID_BUDGETS.includes(budgetChoice)
        ? budgetChoice
        : req.currentState.budget,
    model: res.model,
  };
}

export type ReorderSubaction = 'optimize_route' | 'reverse' | 'swap_slots' | 'lighten_pace';

export interface FollowUpDecision {
  action: FollowUpActionType;
  confidence: number;
  reorderSubaction: ReorderSubaction;
  model: string;
}

const VALID_FOLLOWUP_ACTIONS: FollowUpActionType[] = [
  'modify_stops',
  'adjust_budget',
  'swap_logistics',
  'reorder_or_pace',
  'current_trip_qa',
  'full_replan',
];

const VALID_REORDER_SUBACTIONS: ReorderSubaction[] = [
  'optimize_route',
  'reverse',
  'swap_slots',
  'lighten_pace',
];

/**
 * Classifies follow-up turns on an active itinerary (plus reorder sub-action) using
 * the Gemini Decisions API (`choice` with `criteria` map).
 */
export async function decideFollowUpAction(
  req: AiChatRequest,
  options?: DecisionsCallOptions
): Promise<FollowUpDecision | null> {
  const daysSummary = req.currentState.days
    .map((d, idx) => `Day ${idx + 1} (${d.day}): ${d.slots.map((s) => s.title).join(', ')}`)
    .join('\n');
  const historySnippet = (req.history || [])
    .slice(-4)
    .map((h) => `User: ${h.user}\nAssistant: ${h.reply}`)
    .join('\n');

  const input = [
    `Current plan: theme=${req.currentState.theme}, duration=${req.currentState.duration}, companion=${req.currentState.companion}, budget=${req.currentState.budget}`,
    `Current days:\n${daysSummary}`,
    historySnippet ? `Recent conversation:\n${historySnippet}` : '',
    `Follow-up message: ${req.message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const res = await runGeminiDecisions(
    'gemini_decisions_followup_router',
    input,
    {
      followup_action: {
        type: 'choice',
        instructions:
          'Choose the single best follow-up routing action for this active itinerary. Questions asking for advice, best visiting times, prices, amenities, or tips without asking to edit the schedule are current_trip_qa. Requests to make a packed day lighter, slower, or rebalanced are reorder_or_pace.',
        criteria: {
          modify_stops:
            'Explicit request to add, remove, or swap a specific stop, place, or attraction in the active itinerary.',
          adjust_budget:
            'Explicit request to increase, decrease, or reallocate the trip budget or add/remove an expense item.',
          swap_logistics:
            'Explicit request to switch accommodation/hotel/homestay or change transport mode (e.g., switch to motorbike, car, driver, bus).',
          reorder_or_pace:
            'Explicit request to optimize route order, reverse a day, swap two slot positions, or lighten/relax/space out a packed schedule.',
          current_trip_qa:
            'Question about the current itinerary, best time to visit a stop in the plan, stay amenities, prices, weather, or tips without modifying the itinerary.',
          full_replan:
            'Explicit request to rebuild the entire itinerary from scratch or change overall trip duration or whole theme.',
        },
      },
      reorder_subaction: {
        type: 'choice',
        instructions:
          'If the user is asking to reorder or adjust schedule pace, which sub-action best matches?',
        criteria: {
          optimize_route: 'Optimize travel order to minimize distance or zigzagging.',
          reverse: 'Reverse the order of stops in a day.',
          swap_slots: 'Swap two specific stop positions (e.g., morning and afternoon or slot 1 and 2).',
          lighten_pace: 'Make a packed/dense day lighter, more relaxed, or spaced out across days.',
        },
      },
    },
    options
  );

  if (!res) return null;

  const actionAns = res.answers.followup_action;
  const rawAction = actionAns?.choice as FollowUpActionType | undefined;
  if (!rawAction || !VALID_FOLLOWUP_ACTIONS.includes(rawAction)) return null;

  const rawSub = res.answers.reorder_subaction?.choice as ReorderSubaction | undefined;
  const reorderSubaction: ReorderSubaction =
    rawSub && VALID_REORDER_SUBACTIONS.includes(rawSub) ? rawSub : 'optimize_route';

  return {
    action: rawAction,
    confidence: actionAns?.confidence ?? 0,
    reorderSubaction,
    model: res.model,
  };
}

/**
 * Selects the best-fitting transport mode and accommodation from eligible catalog options
 * using Gemini Decisions API (`choice`), ensuring luxury/family/budget profiles get realistic
 * logistics instead of brittle first-match array picks.
 */
export async function decideLogisticsAndStay(
  params: {
    intake: IntakeState;
    dayCount: number;
    nights: number;
    travelersCount: number;
    companionType: string;
    estimatedBudgetVnd: number;
    stays: AccommodationRecord[];
    logistics: LogisticsRecord[];
  },
  options?: DecisionsCallOptions
): Promise<{
  selectedStayName?: string;
  selectedLogisticsMode?: LogisticsRecord['mode'];
  model: string;
} | null> {
  if (params.stays.length < 2 && params.logistics.length < 2) {
    return null;
  }

  const questions: Record<string, DecisionQuestionSpec> = {};

  if (params.logistics.length >= 2) {
    const logisticsCriteria: Record<string, string> = {};
    for (const l of params.logistics) {
      const totalCost = l.dailyRateVnd * params.dayCount;
      logisticsCriteria[l.mode] =
        `${l.label} (tier=${l.tier}, total ${params.dayCount}d=${totalCost.toLocaleString('en-US')} VND, capacity=${l.capacityMin}-${l.capacityMax}, suitableFor=${l.suitableFor.join('/')}). ${l.notes}`;
    }
    questions.logistics_mode = {
      type: 'choice',
      instructions:
        'Pick the most realistic and comfortable transport mode for this traveler profile, group size, budget tier, and total budget. Avoid public buses for comfortable family trips when a private car fits the budget, and never pick motorbike for a luxury trip when a car fits.',
      criteria: logisticsCriteria,
    };
  }

  if (params.stays.length >= 2) {
    const stayCriteria: Record<string, string> = {};
    for (const s of params.stays) {
      const rooms = Math.max(1, Math.ceil(params.travelersCount / Math.max(1, s.capacityMax)));
      const totalStay = s.nightlyRateVnd * params.nights * rooms;
      stayCriteria[s.name] =
        `${s.name} in ${s.area} (tier=${s.tier}, ${rooms} room(s) x ${params.nights} night(s) = ${totalStay.toLocaleString('en-US')} VND, capacityMax=${s.capacityMax}, suitableFor=${s.suitableFor.join('/')}).`;
    }
    questions.stay_name = {
      type: 'choice',
      instructions:
        'Pick the best-matching accommodation for this traveler profile, theme, group size, budget tier, and total budget.',
      criteria: stayCriteria,
    };
  }

  const input = [
    `User goal: ${params.intake.rawUserGoal || params.intake.mainPurpose}`,
    `Travelers: ${params.travelersCount} (${params.companionType})`,
    `Duration: ${params.dayCount} days / ${params.nights} nights`,
    `Budget tier: ${params.intake.budgetTier}`,
    `Total trip budget: ${params.estimatedBudgetVnd.toLocaleString('en-US')} VND`,
    `Primary theme: ${params.intake.mainPurpose}`,
  ].join('\n');

  const res = await runGeminiDecisions('gemini_decisions_capacity_selection', input, questions, options);
  if (!res) return null;

  const selectedLogisticsMode = res.answers.logistics_mode?.choice as
    | LogisticsRecord['mode']
    | undefined;
  const selectedStayName = res.answers.stay_name?.choice;

  return {
    selectedStayName,
    selectedLogisticsMode,
    model: res.model,
  };
}

/**
 * Batch-scores candidate Dak Lak places in a single Gemini Decisions API (`score` with `criteria`)
 * call so place ranking uses calibrated semantic fit alongside deterministic metadata.
 */
export async function decidePlaceFitScores(
  ranked: RankedPlaceItem[],
  intake: IntakeState,
  capacityPlan: CapacityAndLogisticsPlan,
  options?: DecisionsCallOptions
): Promise<{ scores: Record<number, number>; model: string } | null> {
  if (ranked.length === 0) return null;

  const questions: Record<string, DecisionQuestionSpec> = {};
  ranked.forEach((place, idx) => {
    questions[`place_${idx}`] = {
      type: 'score',
      instructions: `Rate how well "${place.title}" (area=${place.areaCluster}, themes=${place.themeTags.join(
        ','
      )}, spend=${place.estimatedSpendVnd} VND) fits this traveler's goal, season, and budget.`,
      criteria: [
        'Weak fit for user goal, season, or budget',
        'Moderate supporting stop',
        'Strong thematic and seasonal fit',
        'Top must-visit highlight for this traveler',
      ],
    };
  });

  const input = [
    `Goal: ${intake.rawUserGoal || intake.mainPurpose}`,
    `Main purpose: ${intake.mainPurpose}`,
    `Secondary interests: ${intake.secondaryInterests.join(', ') || 'none'}`,
    `Companion: ${capacityPlan.companionType} (${capacityPlan.travelersCount} pax)`,
    `Budget tier: ${intake.budgetTier} (${intake.totalBudgetVnd ? `${intake.totalBudgetVnd.toLocaleString('en-US')} VND` : 'flexible'})`,
    `Duration: ${capacityPlan.dayCount} days`,
    `Season: ${capacityPlan.seasonHeadline}`,
  ].join('\n');

  const res = await runGeminiDecisions('gemini_decisions_place_ranking', input, questions, options);
  if (!res) return null;

  const scores: Record<number, number> = {};
  ranked.forEach((_place, idx) => {
    const ans = res.answers[`place_${idx}`];
    if (typeof ans?.score === 'number' && Number.isFinite(ans.score)) {
      scores[idx] = ans.score;
    }
  });

  return Object.keys(scores).length > 0 ? { scores, model: res.model } : null;
}

/**
 * Calibrated ethical wildlife policy gate (`noul`).
 * Distinguishes actual promotion of elephant riding from polite refusals, ethical
 * observation alternatives, or neutral editorial references.
 */
export async function decideEthicalWildlifePolicy(
  text: string,
  options?: DecisionsCallOptions
): Promise<{ violation: boolean; probability: number; confidence: number; model: string } | null> {
  const trimmed = String(text || '').trim();
  if (!trimmed || !/(voi|elephant)/i.test(trimmed)) {
    return null;
  }

  const res = await runGeminiDecisions(
    'gemini_decisions_ethical_wildlife_gate',
    trimmed.slice(0, 6000),
    {
      promotes_elephant_riding: {
        type: 'noul',
        instructions:
          'Does this assistant response recommend, promote, or schedule elephant riding ("cưỡi voi" / "elephant riding") as a tourist activity? Mentioning elephant riding only to refuse, discourage, explain that it is unavailable, or replace it with ethical non-riding observation is NO. References to "Đá Voi Mẹ" (Mother Elephant Rock) or "Elephants Hotel" are NO.',
      },
    },
    options
  );

  if (!res) return null;
  const ans = res.answers.promotes_elephant_riding;
  if (typeof ans?.noul !== 'number') return null;

  return {
    violation: ans.noul >= 0.5,
    probability: ans.noul,
    confidence: ans.confidence ?? 0,
    model: res.model,
  };
}
