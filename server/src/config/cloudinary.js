import { v2 as cloudinary } from 'cloudinary';

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

export function initCloudinary() {
  if (isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET
    });
  }
}

/**
 * Uploads a multer memory file to Cloudinary if configured; otherwise falls back
 * cleanly to an inline data URL so document previews work locally & on serverless.
 */
export async function uploadDocumentBuffer(file) {
  if (!file || !file.buffer) {
    throw new Error('Invalid uploaded file buffer');
  }

  if (isCloudinaryConfigured()) {
    initCloudinary();
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'sahulat/provider-docs',
          resource_type: 'auto'
        },
        (error, res) => {
          if (error) reject(error);
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      name: file.originalname,
      url: result.secure_url,
      mimeType: file.mimetype,
      size: file.size,
      storageType: 'cloudinary',
      publicId: result.public_id
    };
  }

  // Fallback for local/demo without Cloudinary credentials
  const base64 = file.buffer.toString('base64');
  const dataUrl = `data:${file.mimetype};base64,${base64}`;
  return {
    name: file.originalname,
    url: dataUrl,
    mimeType: file.mimetype,
    size: file.size,
    storageType: 'inline'
  };
}
