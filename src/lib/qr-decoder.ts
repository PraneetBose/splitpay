import jsQR from 'jsqr';

export interface DecodedUpi {
  upiId: string;
  name?: string;
  rawUrl: string;
  qrDataUrl: string;
}

/**
 * Decodes a UPI QR code image (screenshot or camera photo) and extracts
 * the primary UPI ID (`pa`), verified Payee Name (`pn`), and an optimized
 * data URL for profile storage and display.
 */
export async function decodeUpiQrFromImage(fileOrBlob: File | Blob): Promise<DecodedUpi | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          // 1. Render to canvas for pixel analysis
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);

          ctx.drawImage(img, 0, 0, img.width, img.height);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);

          // 2. Scan with jsQR
          const code =
            jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            }) ||
            jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'attemptBoth',
            });

          // 3. Compress image for profile storage (max 600px dimension)
          const maxDim = 600;
          let thumbWidth = img.width;
          let thumbHeight = img.height;
          if (thumbWidth > maxDim || thumbHeight > maxDim) {
            if (thumbWidth > thumbHeight) {
              thumbHeight = Math.round((thumbHeight * maxDim) / thumbWidth);
              thumbWidth = maxDim;
            } else {
              thumbWidth = Math.round((thumbWidth * maxDim) / thumbHeight);
              thumbHeight = maxDim;
            }
          }

          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = thumbWidth;
          thumbCanvas.height = thumbHeight;
          const thumbCtx = thumbCanvas.getContext('2d');
          let qrDataUrl = '';
          if (thumbCtx) {
            thumbCtx.drawImage(img, 0, 0, thumbWidth, thumbHeight);
            qrDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
          } else {
            qrDataUrl = reader.result as string;
          }

          let upiId = '';
          let name: string | undefined = undefined;

          if (code && code.data) {
            const raw = code.data.trim();

            if (raw.toLowerCase().includes('upi://pay') || raw.toLowerCase().includes('pa=')) {
              // Extract pa
              const paMatch = raw.match(/[?&]pa=([^&]+)/i);
              if (paMatch) {
                upiId = decodeURIComponent(paMatch[1]).trim().toLowerCase();
              }
              // Extract pn
              const pnMatch = raw.match(/[?&]pn=([^&]+)/i);
              if (pnMatch) {
                name = decodeURIComponent(pnMatch[1]).replace(/\+/g, ' ').trim();
              }
            } else {
              // Regex fallback for raw VPA
              const vpaMatch = raw.match(/[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}/);
              if (vpaMatch) {
                upiId = vpaMatch[0].trim().toLowerCase();
              }
            }

            return resolve({
              upiId,
              name,
              rawUrl: raw,
              qrDataUrl,
            });
          }

          // If no QR found in pixels, return the image dataUrl
          return resolve({
            upiId: '',
            rawUrl: '',
            qrDataUrl,
          });
        } catch (e) {
          console.warn('[decodeUpiQrFromImage] Error', e);
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = reader.result as string;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(fileOrBlob);
  });
}

