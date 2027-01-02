// Declinação magnética pelo World Magnetic Model (WMM2025): o ângulo entre o norte magnético, que a bússola do
// aparelho mede, e o norte verdadeiro, que é a referência do azimute dos astros. Cálculo puro, sem tela.
// Método: síntese de harmônicos esféricos do relatório técnico do WMM (NOAA NCEI / BGS), com as funções associadas
// de Legendre na semi-normalização de Schmidt e a Terra como elipsoide WGS 84.
import { WMM } from '../vendor/wmm/wmm-2025.js';

const RAD = Math.PI / 180;
/** Elipsoide WGS 84 (km) e raio de referência geomagnética do modelo (km). */
const TERRA = { a: 6378.137, b: 6356.7523142, raioRef: 6371.2 };

/** Ano com fração (2026,5 = meio de 2026), como o modelo pede. */
function anoDecimal(ms) {
  const ano = new Date(ms).getUTCFullYear(), ini = Date.UTC(ano, 0, 1), fim = Date.UTC(ano + 1, 0, 1);
  return ano + (ms - ini) / (fim - ini);
}

/**
 * Funções associadas de Legendre semi-normalizadas de Schmidt e suas derivadas em relação à latitude,
 * no índice n(n+1)/2 + m.
 * @param {number} x seno da latitude geocêntrica
 * @param {number} grau grau máximo
 * @returns {{p:number[], dp:number[]}}
 */
function legendre(x, grau) {
  const z = Math.sqrt((1 - x) * (1 + x)), p = [1], dp = [0], norma = [1];
  for (let n = 1; n <= grau; n++) {
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m, i1 = (n - 2) * (n - 1) / 2 + m, i2 = (n - 1) * n / 2 + m;
      if (n === m) { p[i] = z * p[i2 - 1]; dp[i] = z * dp[i2 - 1] + x * p[i2 - 1]; }
      else if (m > n - 2) { p[i] = x * p[i2]; dp[i] = x * dp[i2] - z * p[i2]; }
      else {
        const k = ((n - 1) * (n - 1) - m * m) / ((2 * n - 1) * (2 * n - 3));
        p[i] = x * p[i2] - k * p[i1]; dp[i] = x * dp[i2] - z * p[i2] - k * dp[i1];
      }
    }
  }
  for (let n = 1; n <= grau; n++) {
    const i0 = n * (n + 1) / 2;
    norma[i0] = norma[(n - 1) * n / 2] * (2 * n - 1) / n;
    for (let m = 1; m <= n; m++) norma[i0 + m] = norma[i0 + m - 1] * Math.sqrt((n - m + 1) * (m === 1 ? 2 : 1) / (n + m));
  }
  for (let i = 1; i < p.length; i++) { p[i] *= norma[i]; dp[i] *= -norma[i]; }
  return { p, dp };
}

/**
 * Campo magnético principal da Terra num ponto e instante.
 * @param {number} lat latitude geodésica em graus
 * @param {number} lon longitude em graus (leste positivo)
 * @param {number} ms instante (ms desde 1970)
 * @param {number} [altitudeKm] altura acima do elipsoide em km
 * @returns {{declinacao:number, inclinacao:number, horizontal:number, total:number, valido:boolean}} ângulos em graus
 *   (declinação positiva para leste), intensidades em nT; `valido` diz se o instante cai no período do modelo
 */
export function campoMagnetico(lat, lon, ms, altitudeKm = 0) {
  const dt = anoDecimal(ms) - WMM.epoca, N = WMM.grau;
  // geodésica para geocêntrica
  const e2 = 1 - (TERRA.b * TERRA.b) / (TERRA.a * TERRA.a), sinLat = Math.sin(lat * RAD), cosLat = Math.cos(lat * RAD);
  const rc = TERRA.a / Math.sqrt(1 - e2 * sinLat * sinLat);
  const xp = (rc + altitudeKm) * cosLat, zp = (rc * (1 - e2) + altitudeKm) * sinLat, r = Math.hypot(xp, zp);
  const latG = Math.asin(zp / r);
  const { p, dp } = legendre(Math.sin(latG), N);
  const cosM = [1, Math.cos(lon * RAD)], sinM = [0, Math.sin(lon * RAD)];
  for (let m = 2; m <= N; m++) { cosM[m] = cosM[m - 1] * cosM[1] - sinM[m - 1] * sinM[1]; sinM[m] = cosM[m - 1] * sinM[1] + sinM[m - 1] * cosM[1]; }
  let bx = 0, by = 0, bz = 0, razao = (TERRA.raioRef / r) ** 2;
  for (let n = 1; n <= N; n++) {
    razao *= TERRA.raioRef / r;
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m, g = WMM.g[i] + dt * WMM.dg[i], h = WMM.h[i] + dt * WMM.dh[i];
      const soma = g * cosM[m] + h * sinM[m];
      bz -= razao * soma * (n + 1) * p[i];
      by += razao * (g * sinM[m] - h * cosM[m]) * m * p[i];
      bx -= razao * soma * dp[i];
    }
  }
  by /= Math.max(1e-10, Math.cos(latG)); // nos polos geográficos a declinação não tem sentido
  // gira do referencial geocêntrico para o geodésico (norte, leste, para baixo)
  const psi = latG - lat * RAD, norte = bx * Math.cos(psi) - bz * Math.sin(psi), baixo = bx * Math.sin(psi) + bz * Math.cos(psi);
  const horizontal = Math.hypot(norte, by);
  return {
    declinacao: Math.atan2(by, norte) / RAD, inclinacao: Math.atan2(baixo, horizontal) / RAD, horizontal, total: Math.hypot(horizontal, baixo),
    valido: ms >= Date.parse(WMM.inicio) && ms <= Date.parse(WMM.fim),
  };
}

/** Declinação magnética em graus (positiva para leste): some-a ao rumo magnético para obter o rumo verdadeiro. */
export const declinacaoMagnetica = (lat, lon, ms, altitudeKm = 0) => campoMagnetico(lat, lon, ms, altitudeKm).declinacao;

/** Nome do modelo, para a nota de fonte. */
export const MODELO_MAGNETICO = WMM.nome;
