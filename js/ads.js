// Google AdMob の広告。アプリのときだけ動き、Web 版では何もしない
const UNITS = {
  test: { inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/9214589741' },   // Google 公式のテスト用
  production: { inter: 'ca-app-pub-6411535997477460/1476811031', reward: 'ca-app-pub-6411535997477460/2598321018', banner: 'ca-app-pub-6411535997477460/6876953702' },   // AdMob で作った広告ユニットの ID。空の種類は出さない
};
const cap = window.Capacitor; export const app = !!cap?.isNativePlatform?.(); export const plug = n => app ? cap.Plugins?.[n] : null;
const A = plug('AdMob'), testing = window.AD_MODE !== 'production', ID = UNITS[testing ? 'test' : 'production'], RETRY = 20000;
let ready = false, showing = false, privacy = false, mute = () => {}; const wait = {};
const slot = { inter: { ok: false, p: null, load: () => A.prepareInterstitial({ adId: ID.inter, isTesting: testing }) }, reward: { ok: false, p: null, load: () => A.prepareRewardVideoAd({ adId: ID.reward, isTesting: testing }) } };
function prepare(k) { // 先に読み込んでおき、だめなら少し待って再挑戦
  const s = slot[k]; if (!ready || !ID[k]) return; if (s.ok || s.p) return;
  s.p = s.load().then(() => { s.ok = true; }).catch(() => { setTimeout(() => prepare(k), RETRY); }).finally(() => { s.p = null; });
}
function finish(k, r) { if (!wait[k]) return; const w = wait[k]; wait[k] = null; showing = false; mute(false); prepare(k); banner(); w(r); }
function present(k, f) { showing = true; slot[k].ok = false; banner(); mute(true); return new Promise(r => { wait[k] = r; f().catch(() => finish(k, false)); }); }
export const isShowing = () => showing, needPrivacy = () => privacy, canReward = () => !!A && ready && slot.reward.ok && !showing;
/** 全画面広告。読み込めていなければ、出さずにすぐ先へ進む */
export const inter = () => !A || !ready || !slot.inter.ok || showing ? Promise.resolve() : present('inter', () => A.showInterstitial());
/** 見返りのある広告。最後まで見たときだけ true */
export const reward = () => canReward() ? present('reward', () => A.showRewardVideoAd()) : Promise.resolve(false);
export const privacyForm = () => A ? A.showPrivacyOptionsForm().catch(() => {}) : Promise.resolve();
// 帯の広告。題・遊び方・一時停止・結果の画面だけに出し、その高さぶん画面の下をあける
let want = false, made = false, seen = false, high = 0; const room = () => document.documentElement.style.setProperty('--banner-h', (seen ? high : 0) + 'px');
export function banner(on = want) {
  want = on; if (!A || !ready || !ID.banner) return; const v = want && !showing; if (v === seen) return; seen = v; room();
  if (v && !made) { made = true; A.showBanner({ adId: ID.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing }).catch(() => { made = seen = false; room(); }); } else if (v) A.resumeBanner().catch(() => {}); else if (made) A.hideBanner().catch(() => {});
}
export async function init(m) {
  if (!A) return; mute = m; try { await A.initialize({ initializeForTesting: testing }); } catch { return; }
  try { let c = await A.requestConsentInfo(); if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await A.showConsentForm(); ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED'; } catch { ready = true; }   // 同意の確認に失敗しても、広告は止めない
  let got = false; const on = (e, f) => A.addListener(e, f);
  on('bannerAdSizeChanged', i => { high = i?.height || 0; room(); }); on('bannerAdFailedToLoad', () => { high = 0; room(); });
  on('interstitialAdDismissed', () => finish('inter')); on('interstitialAdFailedToShow', () => finish('inter')); on('onRewardedVideoAdShowed', () => { got = false; }); on('onRewardedVideoAdReward', () => { got = true; }); on('onRewardedVideoAdDismissed', () => finish('reward', got)); on('onRewardedVideoAdFailedToShow', () => finish('reward', false));
  prepare('inter'); prepare('reward'); banner();
}
