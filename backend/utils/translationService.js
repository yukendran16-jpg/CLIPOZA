const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" }
];

const SUPPORTED_LANGUAGE_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

/**
 * Deterministic Unicode script + heuristic language detection.
 * Returns ISO 639-1 code (e.g. "ta", "hi", "en") or "unknown".
 */
const detectLanguage = (text) => {
  if (!text || typeof text !== "string") return "unknown";
  const cleaned = text.replace(/@[a-zA-Z0-9._]+/g, "").replace(/https?:\/\/\S+/g, "").trim();
  if (!cleaned) return "unknown";

  if (/[\u0B80-\u0BFF]/.test(cleaned)) return "ta";
  if (/[\u0900-\u097F]/.test(cleaned)) return "hi";
  if (/[\u3040-\u30FF]/.test(cleaned)) return "ja";
  if (/[\uAC00-\uD7AF]/.test(cleaned)) return "ko";
  if (/[\u4E00-\u9FFF]/.test(cleaned)) return "zh";
  if (/[\u0600-\u06FF]/.test(cleaned)) return "ar";
  if (/[\u0400-\u04FF]/.test(cleaned)) return "ru";
  if (/[a-zA-Z]/.test(cleaned)) return "en";

  return "unknown";
};

const getGoogleApiKey = () =>
  (process.env.GOOGLE_TRANSLATE_API_KEY || process.env.TRANSLATION_API_KEY || "").trim();

const getTranslationDiagnostics = () => {
  const provider = (process.env.TRANSLATION_PROVIDER || "none").trim().toLowerCase() || "none";
  const timeoutMs = Number(process.env.TRANSLATION_TIMEOUT_MS || 6000) || 6000;
  const tamilApiUrl = (process.env.TRANSLATION_TAMIL_API_URL || "").trim();
  let configured = false;
  if (provider === "google") {
    configured = Boolean(getGoogleApiKey());
  } else if (provider === "libretranslate") {
    configured = Boolean((process.env.TRANSLATION_API_URL || "").trim());
  }
  return {
    provider,
    configured,
    tamilConfigured: Boolean(tamilApiUrl),
    timeoutMs,
    supportedLanguagesCount: SUPPORTED_LANGUAGES.length
  };
};

/**
 * Call configured external translation API with timeout and graceful error handling.
 * Supports Google Cloud Translation API v2 and LibreTranslate-compatible endpoints.
 */
const translateWithProvider = async ({ text, sourceLang, targetLang }) => {
  const provider = (process.env.TRANSLATION_PROVIDER || "").trim().toLowerCase();
  const apiUrl = (process.env.TRANSLATION_API_URL || "").trim();
  const tamilApiUrl = (process.env.TRANSLATION_TAMIL_API_URL || "").trim();
  const googleKey = getGoogleApiKey();
  const useTamilService =
    provider === "libretranslate" &&
    Boolean(tamilApiUrl) &&
    (sourceLang === "ta" || targetLang === "ta");

  if (!provider || provider === "none") {
    return {
      success: false,
      status: 503,
      code: "TRANSLATION_NOT_CONFIGURED",
      message:
        "Translation service is not configured. Set TRANSLATION_PROVIDER and credentials in backend/.env."
    };
  }

  const controller = new AbortController();
  const baseTimeoutMs = Number(process.env.TRANSLATION_TIMEOUT_MS || 6000) || 6000;
  // NLLB-200 CPU inference (especially when cold/paged-in on low-RAM Windows) can exceed 20s; allow 45s for local Tamil routing.
  const timeoutMs = useTamilService ? Math.max(baseTimeoutMs, 45000) : baseTimeoutMs;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === "google") {
      if (!googleKey) {
        return {
          success: false,
          status: 503,
          code: "TRANSLATION_NOT_CONFIGURED",
          message:
            "GOOGLE_TRANSLATE_API_KEY (or TRANSLATION_API_KEY) is required for Google Cloud Translation."
        };
      }

      const baseEndpoint =
        apiUrl || "https://translation.googleapis.com/language/translate/v2";
      const separator = baseEndpoint.includes("?") ? "&" : "?";
      const endpoint = `${baseEndpoint}${separator}key=${encodeURIComponent(googleKey)}`;

      const body = {
        q: text,
        target: targetLang,
        format: "text"
      };
      if (sourceLang && sourceLang !== "unknown") {
        body.source = sourceLang;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const errMsg = String(errJson?.error?.message || "");
        const errReason = String(
          errJson?.error?.errors?.[0]?.reason || errJson?.error?.status || ""
        );

        if (
          res.status === 429 ||
          /quotaExceeded|rateLimitExceeded|dailyLimitExceeded|userRateLimitExceeded/i.test(
            `${errReason} ${errMsg}`
          )
        ) {
          return {
            success: false,
            status: 429,
            code: "TRANSLATION_QUOTA_EXCEEDED",
            message: "Translation quota exceeded. Please try again later."
          };
        }

        if (
          res.status === 401 ||
          res.status === 403 ||
          /API key not valid|keyInvalid|PERMISSION_DENIED/i.test(`${errReason} ${errMsg}`)
        ) {
          return {
            success: false,
            status: 503,
            code: "TRANSLATION_AUTH_ERROR",
            message: "Translation service credentials are invalid or unauthorized."
          };
        }

        if (res.status === 400 && /language|Bad language pair|Invalid Value/i.test(errMsg)) {
          return {
            success: false,
            status: 400,
            code: "UNSUPPORTED_LANGUAGE",
            message: `Language '${targetLang}' is not supported by Google Cloud Translation.`
          };
        }

        return {
          success: false,
          status: 502,
          code: "TRANSLATION_PROVIDER_ERROR",
          message: "Google Cloud Translation service could not translate this comment right now."
        };
      }

      const data = await res.json();
      const firstTranslation = data?.data?.translations?.[0];
      const translatedText =
        typeof firstTranslation?.translatedText === "string"
          ? firstTranslation.translatedText.trim()
          : "";

      if (!translatedText) {
        return {
          success: false,
          status: 502,
          code: "EMPTY_TRANSLATION",
          message: "Translation service returned an empty response."
        };
      }

      return {
        success: true,
        translatedText,
        detectedSourceLanguage: firstTranslation?.detectedSourceLanguage || sourceLang,
        provider: "google"
      };
    }

    if (provider === "libretranslate") {
      const selectedUrl = useTamilService ? tamilApiUrl : apiUrl;
      if (!selectedUrl) {
        return {
          success: false,
          status: 503,
          code: "TRANSLATION_NOT_CONFIGURED",
          message: "TRANSLATION_API_URL is required for libretranslate provider."
        };
      }

      const endpoint = selectedUrl.endsWith("/translate")
        ? selectedUrl
        : `${selectedUrl.replace(/\/+$/, "")}/translate`;

      const apiKey = (process.env.TRANSLATION_API_KEY || "").trim();
      const payload = {
        q: text,
        source: sourceLang && sourceLang !== "unknown" ? sourceLang : "auto",
        target: targetLang,
        format: "text"
      };
      if (!useTamilService && apiKey) payload.api_key = apiKey;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        if (res.status === 429 || /rate\s*limit|too many requests/i.test(errBody)) {
          return {
            success: false,
            status: 429,
            code: "TRANSLATION_RATE_LIMITED",
            message: "Translation server rate limit reached. Please try again shortly."
          };
        }
        const unsupported =
          res.status === 400 && /language|unsupported|not supported/i.test(errBody);
        return {
          success: false,
          status: unsupported ? 400 : 502,
          code: unsupported ? "UNSUPPORTED_LANGUAGE" : "TRANSLATION_PROVIDER_ERROR",
          message: unsupported
            ? `Language '${targetLang}' is not supported by the LibreTranslate server.`
            : "LibreTranslate service returned an error. Please try again later."
        };
      }

      const data = await res.json();
      const translatedText =
        typeof data?.translatedText === "string" ? data.translatedText.trim() : "";

      if (!translatedText) {
        return {
          success: false,
          status: 502,
          code: "EMPTY_TRANSLATION",
          message: "Translation service returned an empty response."
        };
      }

      return {
        success: true,
        translatedText,
        provider: "libretranslate"
      };
    }

    return {
      success: false,
      status: 503,
      code: "TRANSLATION_NOT_CONFIGURED",
      message: `Unsupported TRANSLATION_PROVIDER '${provider}'.`
    };
  } catch (err) {
    const isAbort = err && (err.name === "AbortError" || /abort/i.test(err.message));
    return {
      success: false,
      status: 504,
      code: isAbort ? "TRANSLATION_TIMEOUT" : "TRANSLATION_FAILED",
      message: isAbort
        ? "Translation request timed out. Please try again."
        : "Translation service is temporarily unavailable."
    };
  } finally {
    clearTimeout(timer);
  }
};

const service = {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  detectLanguage,
  getTranslationDiagnostics,
  translateWithProvider
};

module.exports = service;
