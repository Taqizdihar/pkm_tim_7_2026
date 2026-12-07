export interface ApproximatePosition {
  latitude: number;
  longitude: number;
}

export function getDeviceLocation(): Promise<ApproximatePosition> {
  if (!window.isSecureContext) {
    return Promise.reject(new Error('Lokasi perangkat memerlukan koneksi HTTPS. Anda bisa mencari lokasi kebun.'));
  }
  if (!navigator.geolocation) {
    return Promise.reject(new Error('Peramban ini tidak mendukung lokasi perangkat. Anda bisa mencari lokasi kebun.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude } }) => {
      if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
          !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
        reject(new Error('Koordinat perangkat tidak dapat digunakan. Silakan cari lokasi kebun.'));
        return;
      }
      resolve({ latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)) });
    }, ({ code }) => {
      const message = code === 1 ? 'Akses lokasi perangkat tidak diizinkan.' :
        code === 3 ? 'Waktu pencarian lokasi perangkat habis.' : 'Lokasi perangkat belum dapat ditemukan.';
      reject(new Error(`${message} Anda bisa mencari lokasi kebun.`));
    }, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 });
  });
}
