/**
 * Upload Controller — POST /api/upload/image
 *
 * Nhận file ảnh từ multipart/form-data, lưu vào thư mục public/uploads,
 * trả về URL công khai để frontend dùng cho bài viết cộng đồng.
 *
 * Giới hạn: tối đa 5MB/file, chỉ chấp nhận image/*.
 */

import { Request, Response, NextFunction } from "express";
// @ts-ignore
import multer from "multer";
import path from "path";
import fs from "fs";
// @ts-ignore
import { v4 as uuidv4 } from "uuid";

// Thư mục lưu ảnh upload — tạo nếu chưa tồn tại
const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req: any, _file: any, cb: any) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req: any, file: any, cb: any) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    const safeName = `${uuidv4()}${ext}`;
    cb(null, safeName);
  },
});

function fileFilter(
  _req: any,
  file: any,
  cb: any
) {
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new Error("Chỉ chấp nhận file hình ảnh (JPEG, PNG, WEBP, GIF...)"));
  }
}

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 8,
  },
});

/** POST /api/upload/image — upload một file ảnh */
export const uploadImage = async (
  req: Request & { file?: any },
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Không có file nào được gửi lên" });
    }

    // Tạo URL công khai trỏ vào /uploads/<filename>
    const protocol = req.protocol;
    const host = req.get("host") ?? "localhost:4000";
    const url = `${protocol}://${host}/uploads/${req.file.filename}`;

    return res.status(201).json({ data: { url, filename: req.file.filename } });
  } catch (err) {
    next(err);
  }
};

/** POST /api/upload/images — upload nhiều file ảnh cùng lúc (tối đa 8) */
export const uploadImages = async (
  req: Request & { files?: any },
  res: Response,
  next: NextFunction
) => {
  try {
    const files = req.files as any[] | undefined;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: "Không có file nào được gửi lên" });
    }

    const protocol = req.protocol;
    const host = req.get("host") ?? "localhost:4000";

    const urls = files.map((f: any) => ({
      url: `${protocol}://${host}/uploads/${f.filename}`,
      filename: f.filename,
    }));

    return res.status(201).json({ data: urls });
  } catch (err) {
    next(err);
  }
};
