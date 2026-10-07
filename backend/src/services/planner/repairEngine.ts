/**
 * Backend Repair Engine & Hard Validator
 *
 * Xử lý deterministic:
 * 1. Nhận Critic issues → loại bỏ assignments bị flag.
 * 2. Hard Validator: duplicate, hallucination, semantic rules, slot-specific pref.
 * 3. Fallback: tìm candidate thay thế hoặc UNMET.
 *
 * avgPriceVnd = Estimated Price Per Person. Total = price * people.
 */

import { Place } from "@prisma/client";
import { sortByProximity } from "./routeOptimizer";
import {
  ExtractedIntent,
  PlacePool,
  DayTemplate,
  LLMResponse,
  LLMSlotAssignment,
  CriticIssue,
  SlotType,
  FinalActivity,
  FinalDay,
  PipelineStats,
  textOf,
} from "./types";

// ============================================================
// Semantic Safety Rules (Hard)
// ============================================================

function checkSemanticSafe(place: Place, slot: SlotType): boolean {
  const tags = place.tags.map((t) => t.toLowerCase());
  const name = place.name.toLowerCase();

  if (slot === "breakfast") {
    const blocked = ["nhậu", "bar", "pub", "beer", "nightlife", "bbq", "nướng", "hải sản", "lẩu"];
    if (blocked.some((b) => tags.includes(b) || name.includes(b))) return false;
  }

  if (slot === "lunch" || slot === "dinner") {
    if (tags.includes("breakfast") || tags.includes("ăn sáng")) return false;
  }

  return true;
}

function getSlotSpecificPrefs(intent: ExtractedIntent, slot: SlotType): string[] {
  if (slot === "breakfast") return intent.mealPreferences.breakfast;
  if (slot === "lunch") return intent.mealPreferences.lunch;
  if (slot === "dinner") return intent.mealPreferences.dinner;
  return [];
}

function candidateMatchesAnyPreference(place: Place, preferences: string[]): boolean {
  const normalized = preferences.map((p) => p.toLowerCase());
  return normalized.some((pref) => textOf(place).includes(pref));
}

// ============================================================
// Sanitize Draft (Pre-filter trước khi validate chính)
// ============================================================

function sanitizeDraftPlan(
  draft: LLMResponse,
  pool: PlacePool,
  intent: ExtractedIntent
): LLMResponse {
  const allPool = [...pool.hotels, ...pool.mainDining, ...pool.cafeAndSnacks, ...pool.attractions];
  const lookup = new Map<string, Place>();
  for (const p of allPool) lookup.set(p.id, p);

  const usedIds = new Set<string>();
  const sanitizedDays = (draft.days || []).map((day) => {
    const validAssignments: LLMSlotAssignment[] = [];
    for (const assignment of day.assignments || []) {
      const slot = assignment.slot as SlotType;
      const place = lookup.get(assignment.placeId);
      if (!place) continue;
      if (usedIds.has(place.id)) continue;
      if (!checkSemanticSafe(place, slot)) continue;
      const slotPrefs = getSlotSpecificPrefs(intent, slot);
      if (slotPrefs.length > 0 && !candidateMatchesAnyPreference(place, slotPrefs)) {
        continue;
      }
      usedIds.add(place.id);
      validAssignments.push(assignment);
    }
    return { ...day, assignments: validAssignments };
  });

  return { ...draft, days: sanitizedDays };
}

// ============================================================
// Main: Validate & Repair
// ============================================================

export interface RepairResult {
  days: FinalDay[];
  errors: string[];
  unmetRequirements: string[];
  stats: PipelineStats;
}

export function validateAndRepair(
  draft: LLMResponse,
  pool: PlacePool,
  templates: DayTemplate[],
  intent: ExtractedIntent,
  criticIssues: CriticIssue[]
): RepairResult {
  const sanitizedDraft = sanitizeDraftPlan(draft, pool, intent);
  draft = sanitizedDraft;

  const allPool = [
    ...pool.hotels,
    ...pool.mainDining,
    ...pool.cafeAndSnacks,
    ...pool.attractions,
  ];
  const lookup = new Map<string, Place>();
  for (const p of allPool) lookup.set(p.id, p);

  const usedIds = new Set<string>();
  const errors: string[] = [];

  let plannerTotal = 0;
  let plannerValid = 0;
  let plannerDuplicate = 0;
  let plannerHallucinated = 0;
  let plannerSemanticHard = 0;
  let criticCaught = 0;
  let backendFilled = 0;
  let skippedSlots = 0;

  const finalDays: FinalDay[] = [];
  const unmetRequirements = new Set<string>();

  for (const template of templates) {
    const rawDay = (draft.days || []).find((d) => d.dayIndex === template.dayIndex);
    const activities: FinalActivity[] = [];

    for (const slotDef of template.slots) {
      const assignment = rawDay?.assignments?.find((a) => a.slot === slotDef.slot);
      let place: Place | undefined;
      let filledBy: "llm" | "backend_fallback" = "llm";
      let note = "";

      // Critic check (chỉ severity "high")
      const criticFlag = criticIssues.find(
        (i) =>
          i.dayIndex === template.dayIndex &&
          i.slot === slotDef.slot &&
          i.severity === "high"
      );

      // === Phase 1: Validate LLM Selection ===
      if (assignment?.placeId) {
        plannerTotal++;
        if (criticFlag) {
          errors.push(
            `Critic [${criticFlag.type}] loại Ngày ${template.dayIndex}/${slotDef.slot}: ${criticFlag.reason}`
          );
          criticCaught++;
          place = undefined;
        } else {
          place = lookup.get(assignment.placeId);

          if (!place) {
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Hallucination (ID không có trong pool)`
            );
            plannerHallucinated++;
            place = undefined;
          } else if (usedIds.has(place.id)) {
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Trùng lặp ID`
            );
            plannerDuplicate++;
            place = undefined;
          } else if (!checkSemanticSafe(place, slotDef.slot)) {
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Sai ngữ nghĩa cứng (${place.name})`
            );
            plannerSemanticHard++;
            place = undefined;
          } else {
            const slotSpecificPrefs = getSlotSpecificPrefs(intent, slotDef.slot);
            const hasSpecificRequirement = slotSpecificPrefs.length > 0;
            const requirementMatches = hasSpecificRequirement
              ? candidateMatchesAnyPreference(place, slotSpecificPrefs)
              : true;
            if (!requirementMatches) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Không khớp yêu cầu slot (${place.name})`
              );
              plannerSemanticHard++;
              place = undefined;
            } else {
              // PASS!
              usedIds.add(place.id);
              note = assignment.note || "";
              plannerValid++;
            }
          }
        }
      }

      // === Phase 2: Backend Fallback (Strict Semantic) ===
      if (!place && slotDef.required) {
        filledBy = "backend_fallback";

        const sourcePlaces =
          slotDef.source === "mainDining"
            ? pool.mainDining
            : slotDef.source === "cafeAndSnacks"
              ? pool.cafeAndSnacks
              : pool.attractions;

        const available = sourcePlaces.filter(
          (c) => !usedIds.has(c.id) && checkSemanticSafe(c, slotDef.slot)
        );

        // Xác định slot-specific preferences (CHỈ cho đúng slot này)
        const slotSpecificPrefs = getSlotSpecificPrefs(intent, slotDef.slot);
        const hasSlotSpecificPref = slotSpecificPrefs.length > 0;
        const prefsLower = slotSpecificPrefs.map((p) => p.toLowerCase());

        // Distance-aware: lấy tọa độ của activity trước đó làm tham chiếu
        const lastActivity = activities.length > 0 ? activities[activities.length - 1] : null;
        const refLat = lastActivity?.place.latitude ?? null;
        const refLng = lastActivity?.place.longitude ?? null;

        let fallback: Place | undefined;

        if (hasSlotSpecificPref) {
          // Level 1: Exact match với slot-specific requirement, ưu tiên gần nhất
          let exact = available.filter((c) =>
            prefsLower.some((pref) => textOf(c).includes(pref))
          );
          exact = sortByProximity(exact, refLat, refLng);
          if (exact.length > 0) {
            fallback = exact[0];
            note = "Backend sửa (Khớp món ưu tiên)";
          }
          // NẾU user yêu cầu cụ thể cho slot này mà không tìm thấy → UNMET
        } else {
          // Level 2: Generic safe fallback, ưu tiên gần nhất
          const sorted = sortByProximity(available, refLat, refLng);
          if (sorted.length > 0) {
            fallback = sorted[0];
            note = "Backend sửa (An toàn)";
          }
        }

        if (fallback) {
          place = fallback;
          usedIds.add(place.id);
          backendFilled++;
        } else {
          skippedSlots++;
          const reason = hasSlotSpecificPref
            ? `Không có ${slotSpecificPrefs.join("/")} phù hợp.`
            : `Hết candidate trong ${slotDef.source}.`;
          unmetRequirements.add(
            `Slot [${slotDef.slot}] ngày ${template.dayIndex}: ${reason}`
          );
        }
      } else if (!place) {
        // Optional slot bỏ qua
        skippedSlots++;
      }

      if (place) {
        activities.push({
          time: slotDef.time,
          slot: slotDef.slot,
          placeId: place.id,
          note,
          filledBy,
          place: {
            id: place.id,
            name: place.name,
            category: place.category,
            tags: place.tags,
            address: place.address,
            avgPriceVnd: place.avgPriceVnd,
            latitude: place.latitude,
            longitude: place.longitude,
          },
        });
      }
    }

    finalDays.push({
      dayIndex: template.dayIndex,
      theme: rawDay?.theme || `Ngày ${template.dayIndex}`,
      activities,
      estimatedCost: activities.reduce(
        (sum, a) => sum + (a.place.avgPriceVnd || 0) * intent.people,
        0
      ),
    });
  }

  return {
    days: finalDays,
    errors,
    unmetRequirements: Array.from(unmetRequirements),
    stats: {
      plannerTotal,
      plannerValid,
      plannerHallucinated,
      plannerDuplicate,
      plannerSemanticHard,
      criticCaught,
      backendFilled,
      skippedSlots,
    },
  };
}
