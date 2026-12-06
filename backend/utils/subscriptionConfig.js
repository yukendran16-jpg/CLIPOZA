const PLAN_ORDER = ["free", "bronze", "silver", "gold"];
const PLAN_RANK = Object.freeze({
  free: 0,
  bronze: 1,
  silver: 2,
  gold: 3
});

const BILLING_DURATIONS = Object.freeze({
  monthly: Object.freeze({ key: "monthly", label: "Monthly", days: 30 }),
  quarterly: Object.freeze({ key: "quarterly", label: "Quarterly", days: 90 }),
  yearly: Object.freeze({ key: "yearly", label: "Yearly", days: 365 })
});

const parseOptionalPrice = (envKey) => {
  const raw = process.env[envKey];
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/**
 * Centralized Membership Plans & Entitlements Configuration.
 * Monthly prices: Free ₹0, Bronze ₹99, Silver ₹199, Gold ₹299.
 * Quarterly/Yearly prices remain null (unconfirmed / purchase disabled) unless explicitly configured.
 */
const getSubscriptionCatalog = () => {
  return {
    free: {
      plan: "free",
      label: "Free",
      rank: 0,
      recommended: false,
      pricesInr: {
        monthly: 0,
        quarterly: null,
        yearly: null
      },
      entitlements: {
        videoAccess: "Standard videos only (selected premium locked)",
        maxStreamingQuality: "720p",
        dailyWatchMinutesLimit: 60,
        dailyDownloadLimit: 1,
        isDownloadUnlimited: false,
        isWatchUnlimited: false,
        premiumVideosAccess: false,
        premiumCoursesAccess: false,
        adFree: false,
        adsShown: true,
        priorityAccess: false,
        exclusiveGoldContent: false
      }
    },
    bronze: {
      plan: "bronze",
      label: "Bronze",
      rank: 1,
      recommended: false,
      pricesInr: {
        monthly: 99,
        quarterly: parseOptionalPrice("PLAN_BRONZE_QUARTERLY_INR"),
        yearly: parseOptionalPrice("PLAN_BRONZE_YEARLY_INR")
      },
      entitlements: {
        videoAccess: "Standard + selected Bronze+ premium content",
        maxStreamingQuality: "1080p",
        dailyWatchMinutesLimit: 240,
        dailyDownloadLimit: 10,
        isDownloadUnlimited: false,
        isWatchUnlimited: false,
        premiumVideosAccess: true,
        premiumCoursesAccess: false,
        adFree: false,
        adsShown: true,
        priorityAccess: true,
        exclusiveGoldContent: false
      }
    },
    silver: {
      plan: "silver",
      label: "Silver",
      rank: 2,
      recommended: true,
      pricesInr: {
        monthly: 199,
        quarterly: parseOptionalPrice("PLAN_SILVER_QUARTERLY_INR"),
        yearly: parseOptionalPrice("PLAN_SILVER_YEARLY_INR")
      },
      entitlements: {
        videoAccess: "Expanded Silver+ premium videos & courses",
        maxStreamingQuality: "1080p",
        dailyWatchMinutesLimit: 720,
        dailyDownloadLimit: 50,
        isDownloadUnlimited: false,
        isWatchUnlimited: false,
        premiumVideosAccess: true,
        premiumCoursesAccess: true,
        adFree: true,
        adsShown: false,
        priorityAccess: true,
        exclusiveGoldContent: false
      }
    },
    gold: {
      plan: "gold",
      label: "Gold",
      rank: 3,
      recommended: false,
      pricesInr: {
        monthly: 299,
        quarterly: parseOptionalPrice("PLAN_GOLD_QUARTERLY_INR"),
        yearly: parseOptionalPrice("PLAN_GOLD_YEARLY_INR")
      },
      entitlements: {
        videoAccess: "Full premium video library + Exclusive Gold content",
        maxStreamingQuality: "source",
        dailyWatchMinutesLimit: null,
        dailyDownloadLimit: null,
        isDownloadUnlimited: true,
        isWatchUnlimited: true,
        premiumVideosAccess: true,
        premiumCoursesAccess: true,
        adFree: true,
        adsShown: false,
        priorityAccess: true,
        exclusiveGoldContent: true
      }
    }
  };
};

const getPlanConfig = (planKey) => {
  const catalog = getSubscriptionCatalog();
  const key = String(planKey || "free").trim().toLowerCase();
  return catalog[key] || catalog.free;
};

const getPlanDurationPriceInr = (planKey, durationKey) => {
  const cfg = getPlanConfig(planKey);
  const dur = BILLING_DURATIONS[durationKey];
  if (!dur) return null;
  const price = cfg.pricesInr[dur.key];
  return typeof price === "number" && Number.isFinite(price) && price >= 0 ? price : null;
};

const hasPlanAccess = (effectivePlan, requiredPlan = "free") => {
  const effRank = PLAN_RANK[String(effectivePlan || "free").toLowerCase()] ?? 0;
  const reqRank = PLAN_RANK[String(requiredPlan || "free").toLowerCase()] ?? 0;
  return effRank >= reqRank;
};

module.exports = {
  PLAN_ORDER,
  PLAN_RANK,
  BILLING_DURATIONS,
  getSubscriptionCatalog,
  getPlanConfig,
  getPlanDurationPriceInr,
  hasPlanAccess
};

