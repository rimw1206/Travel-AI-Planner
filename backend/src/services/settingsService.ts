import { prisma } from "../db/prismaClient";

export interface SystemSettings {
  defaultBudgetVnd: number;
  defaultDays: number;
  defaultPeople: number;
  maxDays: number;
  priceFreshnessDays: number;
  weights: {
    cost: number;
    food: number;
    shopping: number;
    entertainment: number;
  };
  budgetSplit: {
    hotel: number;
    restaurant: number;
    attraction: number;
    activity: number;
  };
}

export const DEFAULT_SETTINGS: SystemSettings = {
  defaultBudgetVnd: 5_000_000,
  defaultDays: 3,
  defaultPeople: 2,
  maxDays: 14,
  priceFreshnessDays: 30,
  weights: {
    cost: 0.25,
    food: 0.25,
    shopping: 0.25,
    entertainment: 0.25,
  },
  budgetSplit: {
    hotel: 40,
    restaurant: 30,
    attraction: 15,
    activity: 15,
  },
};

const SETTINGS_KEY = "system_config";

export async function getSystemSettings(): Promise<SystemSettings> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTINGS_KEY },
    });
    if (!row || !row.value || typeof row.value !== "object") {
      return { ...DEFAULT_SETTINGS };
    }
    const val = row.value as any;
    return {
      defaultBudgetVnd: Number(val.defaultBudgetVnd) || DEFAULT_SETTINGS.defaultBudgetVnd,
      defaultDays: Number(val.defaultDays) || DEFAULT_SETTINGS.defaultDays,
      defaultPeople: Number(val.defaultPeople) || DEFAULT_SETTINGS.defaultPeople,
      maxDays: Number(val.maxDays) || DEFAULT_SETTINGS.maxDays,
      priceFreshnessDays: Number(val.priceFreshnessDays) || DEFAULT_SETTINGS.priceFreshnessDays,
      weights: {
        cost: typeof val.weights?.cost === "number" ? val.weights.cost : DEFAULT_SETTINGS.weights.cost,
        food: typeof val.weights?.food === "number" ? val.weights.food : DEFAULT_SETTINGS.weights.food,
        shopping: typeof val.weights?.shopping === "number" ? val.weights.shopping : DEFAULT_SETTINGS.weights.shopping,
        entertainment: typeof val.weights?.entertainment === "number" ? val.weights.entertainment : DEFAULT_SETTINGS.weights.entertainment,
      },
      budgetSplit: {
        hotel: typeof val.budgetSplit?.hotel === "number" ? val.budgetSplit.hotel : DEFAULT_SETTINGS.budgetSplit.hotel,
        restaurant: typeof val.budgetSplit?.restaurant === "number" ? val.budgetSplit.restaurant : DEFAULT_SETTINGS.budgetSplit.restaurant,
        attraction: typeof val.budgetSplit?.attraction === "number" ? val.budgetSplit.attraction : DEFAULT_SETTINGS.budgetSplit.attraction,
        activity: typeof val.budgetSplit?.activity === "number" ? val.budgetSplit.activity : DEFAULT_SETTINGS.budgetSplit.activity,
      },
    };
  } catch (err) {
    console.warn("⚠️ Không thể tải SystemSettings từ DB, dùng DEFAULT_SETTINGS:", err);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSystemSettings(settings: Partial<SystemSettings>): Promise<SystemSettings> {
  const current = await getSystemSettings();
  const merged: SystemSettings = {
    defaultBudgetVnd:
      typeof settings.defaultBudgetVnd === "number" && settings.defaultBudgetVnd > 0
        ? settings.defaultBudgetVnd
        : current.defaultBudgetVnd,
    defaultDays:
      typeof settings.defaultDays === "number" && settings.defaultDays > 0
        ? settings.defaultDays
        : current.defaultDays,
    defaultPeople:
      typeof settings.defaultPeople === "number" && settings.defaultPeople > 0
        ? settings.defaultPeople
        : current.defaultPeople,
    maxDays:
      typeof settings.maxDays === "number" && settings.maxDays > 0
        ? settings.maxDays
        : current.maxDays,
    priceFreshnessDays:
      typeof settings.priceFreshnessDays === "number" && settings.priceFreshnessDays > 0
        ? settings.priceFreshnessDays
        : current.priceFreshnessDays,
    weights: {
      cost: typeof settings.weights?.cost === "number" ? settings.weights.cost : current.weights.cost,
      food: typeof settings.weights?.food === "number" ? settings.weights.food : current.weights.food,
      shopping: typeof settings.weights?.shopping === "number" ? settings.weights.shopping : current.weights.shopping,
      entertainment: typeof settings.weights?.entertainment === "number" ? settings.weights.entertainment : current.weights.entertainment,
    },
    budgetSplit: {
      hotel: typeof settings.budgetSplit?.hotel === "number" ? settings.budgetSplit.hotel : current.budgetSplit.hotel,
      restaurant: typeof settings.budgetSplit?.restaurant === "number" ? settings.budgetSplit.restaurant : current.budgetSplit.restaurant,
      attraction: typeof settings.budgetSplit?.attraction === "number" ? settings.budgetSplit.attraction : current.budgetSplit.attraction,
      activity: typeof settings.budgetSplit?.activity === "number" ? settings.budgetSplit.activity : current.budgetSplit.activity,
    },
  };

  await prisma.systemSetting.upsert({
    where: { key: SETTINGS_KEY },
    create: {
      key: SETTINGS_KEY,
      value: merged as any,
    },
    update: {
      value: merged as any,
    },
  });

  return merged;
}
