/* =========================================================
   Barmoq izi / Face ID bilan kirish (WebAuthn) — brauzer tomoni yordamchilari.
   Server JSON ko'rinishida beradigan sozlamalarni brauzer API'si talab qiladigan
   ArrayBuffer'larga o'giradi va natijani yana JSON'ga aylantiradi.
   ========================================================= */
(function () {
  const enc = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const dec = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer; };

  const Passkey = {
    enc, dec,
    // Brauzer va xavfsiz ulanish (https yoki localhost) WebAuthn'ni qo'llaydimi
    supported() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext); },
    // Qurilmada barmoq izi / Face ID / Windows Hello kabi ichki skaner bormi
    async platform() {
      if (!Passkey.supported()) return false;
      try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
    },
    creationOptions(o) {
      return { ...o, challenge: dec(o.challenge), user: { ...o.user, id: dec(o.user.id) },
        excludeCredentials: (o.excludeCredentials || []).map(c => ({ ...c, id: dec(c.id) })) };
    },
    requestOptions(o) {
      return { ...o, challenge: dec(o.challenge), allowCredentials: (o.allowCredentials || []).map(c => ({ ...c, id: dec(c.id) })) };
    },
    toJSON(cred) {
      const r = cred.response; const out = { id: cred.id, rawId: enc(cred.rawId), type: cred.type, response: { clientDataJSON: enc(r.clientDataJSON) },
        clientExtensionResults: cred.getClientExtensionResults?.() || {}, authenticatorAttachment: cred.authenticatorAttachment || undefined };
      if (r.attestationObject) { out.response.attestationObject = enc(r.attestationObject); out.response.transports = r.getTransports?.() || []; }
      if (r.authenticatorData) { out.response.authenticatorData = enc(r.authenticatorData); out.response.signature = enc(r.signature); out.response.userHandle = r.userHandle ? enc(r.userHandle) : null; }
      return out;
    },
    // Qurilma nomi (ro'yxatda ko'rsatish uchun)
    deviceName() {
      const ua = navigator.userAgent;
      const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Qurilma";
      const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /YaBrowser/.test(ua) ? "Yandex" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
      return br ? `${os} · ${br}` : os;
    },
    // Foydalanuvchi bekor qilgan yoki vaqt tugagan holatni tushunarli xatoga aylantirish
    friendly(err) {
      if (err?.name === "NotAllowedError" || err?.name === "AbortError") return new ApiError("Barmoq izi tasdiqlanmadi yoki bekor qilindi");
      if (err?.name === "InvalidStateError") return new ApiError("Bu qurilma allaqachon qo'shilgan", 409);
      if (err?.name === "NotSupportedError" || err?.name === "SecurityError") return new ApiError("Bu brauzer yoki qurilma barmoq izi bilan kirishni qo'llamaydi");
      return err;
    },
    // Shu brauzerda barmoq izi yoqilganini eslab qolish (kirish sahifasida tugmani ko'rsatish uchun)
    remember(email) { try { localStorage.setItem("sporttop_passkey", email || "1"); } catch {} },
    forget() { try { localStorage.removeItem("sporttop_passkey"); } catch {} },
    remembered() { try { return localStorage.getItem("sporttop_passkey"); } catch { return null; } },
  };
  window.Passkey = Passkey;
})();
