import { prisma } from '../db/prismaClient';
import { signGuestTripToken, verifyGuestTripToken } from '../middleware/auth';
import { buildPlacePool, buildDayTemplates } from '../services/planner/candidatePool';
import { validateAndRepair } from '../services/planner/repairEngine';
import { ExtractedIntent, LLMResponse } from '../services/planner/types';
import { Request } from 'express';

async function runTests() {
  console.log('====================================================');
  console.log('🧪 TESTING ISSUE 2: CANDIDATE POOL SCALING (7 & 14 DAYS)');
  console.log('====================================================');

  const intent7: ExtractedIntent = {
    city: 'Đà Lạt',
    days: 7,
    people: 2,
    budget: "medium",
    interests: [],
    dietaryRestrictions: [],
    spatialConstraints: {},
    vibe: "chill",
    mealPreferences: { breakfast: [], lunch: [], dinner: [], general: [] },
    activityPreferences: { morning: [], afternoon: [], evening: [], general: [] },
    mustVisitPlaces: [],
    negativePreferences: [],
  };

  const pool7 = await buildPlacePool(intent7);
  console.log(`Pool for 7 days in Đà Lạt:`);
  console.log(` - Main restaurants: ${pool7.mainDining.length} (target: 2*7+4 = 18)`);
  console.log(` - Cafes: ${pool7.cafeAndSnacks.length} (target: ceil(1.5*7)+3 = 14)`);
  console.log(` - Attractions: ${pool7.attractions.length} (target: ceil(2.5*7)+4 = 22)`);

  if (pool7.mainDining.length < 14) {
    throw new Error(`Failed: 7 days needs at least 14 main restaurants, but got ${pool7.mainDining.length}`);
  }
  console.log('✅ Pool for 7 days exceeds required 14 unique restaurants!');

  const intent14: ExtractedIntent = {
    ...intent7,
    days: 14,
  };
  const pool14 = await buildPlacePool(intent14);
  console.log(`Pool for 14 days in Đà Lạt:`);
  console.log(` - Main restaurants: ${pool14.mainDining.length} (target: 2*14+4 = 32)`);
  console.log(` - Cafes: ${pool14.cafeAndSnacks.length} (target: ceil(1.5*14)+3 = 24)`);
  console.log(` - Attractions: ${pool14.attractions.length} (target: ceil(2.5*14)+4 = 39)`);

  console.log('\n--- Testing repairEngine fallback Level 3 on 7-day trip ---');
  const templates7 = buildDayTemplates(intent7);
  // Empty draft: LLM returns nothing, Backend fallback has to fill everything
  const emptyDraft7: LLMResponse = {
    title: 'Chuyến đi 7 ngày',
    days: Array.from({ length: 7 }, (_, i) => ({
      dayIndex: i + 1,
      theme: `Ngày ${i + 1}`,
      assignments: [],
    })),
  };

  const repaired7 = validateAndRepair(emptyDraft7, pool7, templates7, intent7, []);

  console.log(`Repaired 7 days:`);
  let emptyRequiredSlots7 = 0;
  for (const day of repaired7.days) {
    const mainMeals = day.activities.filter(a => a.slot === 'lunch' || a.slot === 'dinner');
    if (mainMeals.length < 2) emptyRequiredSlots7++;
  }
  console.log(`Days missing main meals in 7-day trip: ${emptyRequiredSlots7}`);
  if (emptyRequiredSlots7 > 0) {
    throw new Error(`Failed: 7-day itinerary had ${emptyRequiredSlots7} days missing required meals!`);
  }
  console.log('✅ 7-day itinerary has 100% required lunch & dinner slots filled!');

  console.log('\n--- Testing repairEngine fallback Level 3 on 14-day trip ---');
  const templates14 = buildDayTemplates(intent14);
  const emptyDraft14: LLMResponse = {
    title: 'Chuyến đi 14 ngày',
    days: Array.from({ length: 14 }, (_, i) => ({
      dayIndex: i + 1,
      theme: `Ngày ${i + 1}`,
      assignments: [],
    })),
  };

  const repaired14 = validateAndRepair(emptyDraft14, pool14, templates14, intent14, []);
  let emptyRequiredSlots14 = 0;
  for (const day of repaired14.days) {
    const mainMeals = day.activities.filter(a => a.slot === 'lunch' || a.slot === 'dinner');
    if (mainMeals.length < 2) emptyRequiredSlots14++;
  }
  console.log(`Days missing main meals in 14-day trip: ${emptyRequiredSlots14}`);
  if (emptyRequiredSlots14 > 0) {
    throw new Error(`Failed: 14-day itinerary had ${emptyRequiredSlots14} days missing required meals!`);
  }
  console.log('✅ 14-day itinerary has 100% required lunch & dinner slots filled!');

  console.log('\n====================================================');
  console.log('🧪 TESTING ISSUE 1: GUEST TOKEN OWNERSHIP & AUTH');
  console.log('====================================================');

  const testTripId = 'test-guest-trip-123';
  const otherTripId = 'other-guest-trip-456';

  const validToken = signGuestTripToken(testTripId);
  const wrongToken = signGuestTripToken(otherTripId);

  // 1. Request with correct token in header
  const reqWithCorrectHeader = {
    headers: { 'x-guest-token': validToken },
    body: {},
    query: {},
  } as unknown as Request;

  const authSuccess = verifyGuestTripToken(reqWithCorrectHeader, testTripId);
  console.log(`Verify with correct x-guest-token: ${authSuccess ? 'PASS ✅' : 'FAIL ❌'}`);
  if (!authSuccess) throw new Error('Valid token failed verification');

  // 2. Request with wrong trip token
  const reqWithWrongToken = {
    headers: { 'x-guest-token': wrongToken },
    body: {},
    query: {},
  } as unknown as Request;

  const authWrongFail = verifyGuestTripToken(reqWithWrongToken, testTripId);
  console.log(`Verify with wrong x-guest-token: ${!authWrongFail ? 'BLOCKED ✅ (correct)' : 'FAIL ❌'}`);
  if (authWrongFail) throw new Error('Wrong trip token should have been rejected');

  // 3. Request without token
  const reqNoToken = {
    headers: {},
    body: {},
    query: {},
  } as unknown as Request;

  const authNoTokenFail = verifyGuestTripToken(reqNoToken, testTripId);
  console.log(`Verify with no token: ${!authNoTokenFail ? 'BLOCKED ✅ (correct)' : 'FAIL ❌'}`);
  if (authNoTokenFail) throw new Error('Missing token should have been rejected');

  console.log('\n🎉 ALL CHECKS PASSED SUCCESSFULLY!');
}

runTests()
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
