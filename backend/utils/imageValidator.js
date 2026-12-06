const fs = require("fs");

const MAX_THUMBNAIL_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Inspect actual file header magic bytes on disk so spoofed MIME types or extensions are rejected.
 * Supports JPEG, PNG, and WebP.
 * @param {string} filePath
 * @returns {{ valid: boolean, detectedFormat?: string, sizeBytes?: number, message?: string }}
 */
const validateThumbnailFile = (filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { valid: false, message: "Thumbnail file is missing." };
  }

  const stat = fs.statSync(filePath);
  if (!stat || stat.size <= 0) {
    return { valid: false, message: "Thumbnail file is empty." };
  }
  if (stat.size > MAX_THUMBNAIL_SIZE_BYTES) {
    return {
      valid: false,
      message: `Thumbnail image exceeds 10MB limit (${(stat.size / (1024 * 1024)).toFixed(1)}MB).`
    };
  }

  const fd = fs.openSync(filePath, "r");
  const buf = Buffer.alloc(12);
  try {
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 3) {
      return { valid: false, message: "Invalid or corrupted image file." };
    }

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { valid: true, detectedFormat: "jpeg", sizeBytes: stat.size };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return { valid: true, detectedFormat: "png", sizeBytes: stat.size };
    }

    // WebP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
      return { valid: true, detectedFormat: "webp", sizeBytes: stat.size };
    }

    return {
      valid: false,
      message: "Invalid thumbnail image signature. Only valid JPG, JPEG, PNG, and WebP images are supported."
    };
  } finally {
    fs.closeSync(fd);
  }
};

module.exports = {
  MAX_THUMBNAIL_SIZE_BYTES,
  validateThumbnailFile
};

