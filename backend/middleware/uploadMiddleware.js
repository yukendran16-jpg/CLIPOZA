const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Ensure temporary upload directory exists
const tempDir = path.join(__dirname, "../temp");
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

// Storage engine: store files on disk temporarily before Cloudinary upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const sanitizedOriginalName = file.originalname.replace(/[^a-zA-Z0-9.]/g, "_");
    cb(null, `${file.fieldname}-${uniqueSuffix}-${sanitizedOriginalName}`);
  }
});

// File filter for video and thumbnail formats
const fileFilter = (req, file, cb) => {
  if (file.fieldname === "video" || file.fieldname === "videoFile") {
    const allowedVideoTypes = /mp4|mkv|mov|avi|webm|m4v/i;
    const isExtAllowed = allowedVideoTypes.test(path.extname(file.originalname).toLowerCase());
    const isMimeAllowed = file.mimetype.startsWith("video/") || file.mimetype === "application/octet-stream";

    if (isExtAllowed && isMimeAllowed) {
      cb(null, true);
    } else {
      cb(new Error("Invalid video format. Supported formats: MP4, MKV, MOV, AVI, WEBM."));
    }
  } else if (file.fieldname === "thumbnail" || file.fieldname === "thumbnailFile") {
    const allowedImageTypes = /^\.(jpeg|jpg|png|webp)$/i;
    const isExtAllowed = allowedImageTypes.test(path.extname(file.originalname).toLowerCase());
    const allowedImageMimes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    const isMimeAllowed = allowedImageMimes.includes(String(file.mimetype || "").toLowerCase());

    if (isExtAllowed && isMimeAllowed) {
      cb(null, true);
    } else {
      cb(new Error("Invalid thumbnail format. Supported formats: JPG, JPEG, PNG, WEBP."));
    }
  } else {
    cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  }
};

// 100MB limit for videos
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB
  }
});

// Shared error handler for Multer upload middlewares
const handleUploadResult = (req, res, next, err) => {
  if (!err) {
    return next();
  }

  // Clean up any files that were partially saved to disk before the error occurred
  if (req.files) {
    Object.values(req.files).forEach((fileArray) => {
      fileArray.forEach((f) => {
        if (f.path && fs.existsSync(f.path)) {
          try {
            fs.unlinkSync(f.path);
          } catch (cleanErr) {
            console.error("Error cleaning up partial upload:", cleanErr.message);
          }
        }
      });
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "File is too large. Maximum allowed size is 100MB."
      });
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({
        success: false,
        message: `Upload error: Unexpected field '${err.field}'.`
      });
    }
    return res.status(400).json({
      success: false,
      message: `Upload error: ${err.message}`
    });
  }

  return res.status(400).json({
    success: false,
    message: err.message
  });
};

// Middleware supporting video upload with optional custom thumbnail
// Accepts both 'video' / 'videoFile' and 'thumbnail' / 'thumbnailFile'
const uploadVideoAndThumbnail = (req, res, next) => {
  const uploadFields = upload.fields([
    { name: "video", maxCount: 1 },
    { name: "videoFile", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
    { name: "thumbnailFile", maxCount: 1 }
  ]);

  uploadFields(req, res, (err) => handleUploadResult(req, res, next, err));
};

// Strict file filter for vertical Shorts (MP4, MOV, WEBM) + custom thumbnail
const shortFileFilter = (req, file, cb) => {
  if (file.fieldname === "video" || file.fieldname === "videoFile") {
    const allowedShortTypes = /\.(mp4|mov|webm)$/i;
    const isExtAllowed = allowedShortTypes.test(path.extname(file.originalname).toLowerCase());
    const allowedMimes = ["video/mp4", "video/quicktime", "video/webm", "application/octet-stream"];
    const isMimeAllowed = allowedMimes.includes(file.mimetype);

    if (isExtAllowed && isMimeAllowed) {
      cb(null, true);
    } else {
      cb(new Error("Invalid Shorts format. Supported formats: MP4, MOV, WEBM."));
    }
  } else {
    return fileFilter(req, file, cb);
  }
};

const shortUpload = multer({
  storage,
  fileFilter: shortFileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB
  }
});

const uploadShortAndThumbnail = (req, res, next) => {
  const uploadFields = shortUpload.fields([
    { name: "video", maxCount: 1 },
    { name: "videoFile", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
    { name: "thumbnailFile", maxCount: 1 }
  ]);

  uploadFields(req, res, (err) => handleUploadResult(req, res, next, err));
};

// Middleware supporting optional thumbnail replacement for video updates (10MB max)
const thumbnailUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

const uploadThumbnailOnly = (req, res, next) => {
  const uploadFields = thumbnailUpload.fields([
    { name: "thumbnail", maxCount: 1 },
    { name: "thumbnailFile", maxCount: 1 }
  ]);

  uploadFields(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "Thumbnail image is too large. Maximum allowed size is 10MB."
      });
    }
    return handleUploadResult(req, res, next, err);
  });
};

module.exports = {
  uploadVideoAndThumbnail,
  uploadShortAndThumbnail,
  uploadThumbnailOnly
};
