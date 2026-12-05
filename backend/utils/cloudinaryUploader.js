const fs = require("fs");
const cloudinary = require("../config/cloudinary");

/**
 * Safely delete a local file from disk
 * @param {string} filePath - Absolute or relative path to file
 */
const deleteLocalFile = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      console.error(`Failed to delete temporary file ${filePath}:`, err.message);
    }
  }
};

/**
 * Upload a local file to Cloudinary
 * @param {string} localFilePath - Path to local file
 * @param {object} options - Cloudinary upload options (resource_type, folder, etc.)
 * @returns {Promise<object>} Cloudinary upload response
 */
const uploadToCloudinary = async (localFilePath, options = {}) => {
  if (!localFilePath) {
    throw new Error("No file path provided for upload.");
  }

  try {
    // Ensure Cloudinary is configured with environment variables
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true
    });

    const uploadOptions = {
      resource_type: options.resourceType || "auto",
      folder: options.folder || "youtube_clone",
      ...options
    };

    const response = await cloudinary.uploader.upload(localFilePath, uploadOptions);

    // Remove local temporary file after successful upload
    deleteLocalFile(localFilePath);

    return response;
  } catch (error) {
    // Clean up local temporary file even if upload fails
    deleteLocalFile(localFilePath);
    throw error;
  }
};

/**
 * Safely extract a Cloudinary public_id from a stored URL.
 * Returns null if the URL is not a valid res.cloudinary.com asset belonging to our app folder.
 * @param {string} assetUrl - Cloudinary secure URL
 * @param {string} allowedFolderPrefix - Required folder prefix (e.g. "youtube_clone/")
 * @returns {string|null} Extracted public_id or null
 */
const extractCloudinaryPublicId = (assetUrl, allowedFolderPrefix = "youtube_clone/") => {
  if (!assetUrl || typeof assetUrl !== "string") return null;

  try {
    const parsed = new URL(assetUrl);
    if (!parsed.hostname.endsWith("cloudinary.com")) {
      return null;
    }

    // Standard Cloudinary URL path: /<cloud_name>/<resource_type>/upload/(v12345/)?<public_id>.<ext>
    const uploadMarker = "/upload/";
    const idx = parsed.pathname.indexOf(uploadMarker);
    if (idx === -1) return null;

    let remainder = parsed.pathname.slice(idx + uploadMarker.length);
    // Strip optional transformation/version segments before folder
    remainder = remainder.replace(/^v\d+\//, "");

    // Strip file extension
    const dotIdx = remainder.lastIndexOf(".");
    if (dotIdx !== -1) {
      remainder = remainder.slice(0, dotIdx);
    }

    const decodedId = decodeURIComponent(remainder);
    if (!decodedId.startsWith(allowedFolderPrefix)) {
      return null;
    }

    return decodedId;
  } catch (err) {
    return null;
  }
};

/**
 * Safely delete an asset from Cloudinary by URL without failing if missing or external.
 * Only deletes assets strictly scoped under the "youtube_clone/" Cloudinary folder.
 * @param {string} assetUrl - Stored Cloudinary URL
 * @param {"video"|"image"} resourceType - Cloudinary resource type
 * @returns {Promise<{ deleted: boolean, skipped: boolean, publicId: string|null }>}
 */
const deleteFromCloudinary = async (assetUrl, resourceType = "image") => {
  const publicId = extractCloudinaryPublicId(assetUrl, "youtube_clone/");
  if (!publicId) {
    return { deleted: false, skipped: true, publicId: null };
  }

  const isCloudinaryConfigured =
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET &&
    process.env.CLOUDINARY_CLOUD_NAME !== "your_cloudinary_cloud_name";

  if (!isCloudinaryConfigured) {
    return { deleted: false, skipped: true, publicId };
  }

  try {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true
    });

    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true
    });

    return {
      deleted: result?.result === "ok" || result?.result === "not found",
      skipped: false,
      publicId,
      result: result?.result
    };
  } catch (err) {
    console.warn(`Cloudinary cleanup non-fatal (${publicId}):`, err.message);
    return { deleted: false, skipped: false, publicId };
  }
};

module.exports = {
  uploadToCloudinary,
  deleteFromCloudinary,
  extractCloudinaryPublicId,
  deleteLocalFile
};

