/**
 * Tiện ích nén & tối ưu kích thước ảnh client-side bằng HTML5 Canvas.
 * - Giảm dung lượng từ 5-20MB xuống còn ~150-300KB (định dạng image/jpeg 0.82)
 * - Tối đa chiều rộng/chiều cao 1600px, bảo toàn độ sắc nét và màu sắc
 * - Tránh lỗi PayloadTooLargeError (HTTP 413) khi gửi request lên backend
 */

export async function compressImageFile(
  file: File,
  maxWidth = 1600,
  maxHeight = 1600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve) => {
    // Nếu tệp SVG hoặc nhỏ hơn 120KB, giữ nguyên đọc Data URL trực tiếp
    if (file.type.includes("svg") || file.size < 120 * 1024) {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve((event.target?.result as string) || "");
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", quality);
        resolve(compressed);
      };
      img.onerror = () => resolve((event.target?.result as string) || "");
      img.src = event.target?.result as string;
    };
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}
