import { Request, Response, NextFunction } from "express";
import { getSystemSettings, saveSystemSettings } from "../services/settingsService";

/**
 * GET /api/admin/settings — Lấy cấu hình hệ thống hiện tại
 */
export const getSettings = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await getSystemSettings();
    res.json({ data: settings });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/settings — Cập nhật cấu hình hệ thống (requireAdmin)
 */
export const updateSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { defaultBudgetVnd, defaultDays, defaultPeople, maxDays, priceFreshnessDays, weights, budgetSplit } = req.body;

    if (defaultBudgetVnd !== undefined && (typeof defaultBudgetVnd !== "number" || defaultBudgetVnd <= 0)) {
      return res.status(400).json({ error: "defaultBudgetVnd phải là số nguyên dương" });
    }

    if (defaultDays !== undefined && (typeof defaultDays !== "number" || defaultDays < 1)) {
      return res.status(400).json({ error: "defaultDays phải tối thiểu là 1" });
    }

    if (defaultPeople !== undefined && (typeof defaultPeople !== "number" || defaultPeople < 1)) {
      return res.status(400).json({ error: "defaultPeople phải tối thiểu là 1" });
    }

    if (maxDays !== undefined && (typeof maxDays !== "number" || maxDays < 1)) {
      return res.status(400).json({ error: "maxDays phải tối thiểu là 1" });
    }

    if (budgetSplit && typeof budgetSplit === "object") {
      const sum = (Number(budgetSplit.hotel) || 0) +
                  (Number(budgetSplit.restaurant) || 0) +
                  (Number(budgetSplit.attraction) || 0) +
                  (Number(budgetSplit.activity) || 0);
      if (Math.abs(sum - 100) > 0.01) {
        return res.status(400).json({ error: "Tổng phân bổ ngân sách (budgetSplit) phải bằng đúng 100%" });
      }
    }

    const updated = await saveSystemSettings({
      defaultBudgetVnd,
      defaultDays,
      defaultPeople,
      maxDays,
      priceFreshnessDays,
      weights,
      budgetSplit,
    });

    res.json({
      data: updated,
      message: "Cập nhật cấu hình hệ thống thành công",
    });
  } catch (error) {
    next(error);
  }
};
