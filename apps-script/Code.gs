/**
 * Optima – envoi des fichiers Excel des clôtures.
 * À coller dans un projet Google Apps Script du compte Gmail d'Optima,
 * puis à déployer en « Application Web » (Exécuter en tant que : moi ; Accès : tout le monde).
 * Il ne fait qu'une chose : recevoir le fichier envoyé par la tablette et l'envoyer par mail.
 */
const TOKEN = "__TOKEN__";                       // jeton partagé avec l'application, ne pas modifier
const DOMAINES_AUTORISES = ["net.mcdonalds.fr"];   // domaines destinataires acceptés
const ADRESSES_AUTORISEES = [];                    // adresses en plus, ex. ["prenom.nom@hotmail.com"]
const VERSION = 2;

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) return reponse({ ok: false, err: "jeton refusé" });
    if (d.action === "cfgPut") return cfgPut(d);
    if (d.action === "cfgGet") return cfgGet(d);
    const dest = String(d.to || "").split(/[,;]\s*/).map(a => a.trim().toLowerCase()).filter(Boolean);
    const ok = a => DOMAINES_AUTORISES.some(dom => a.endsWith("@" + dom)) || ADRESSES_AUTORISEES.map(x => x.toLowerCase()).includes(a);
    if (!dest.length || !dest.every(ok)) return reponse({ ok: false, err: "destinataire non autorisé" });
    const cache = CacheService.getScriptCache();
    if (d.id && cache.get(d.id)) return reponse({ ok: true, deja: true });
    const fichier = Utilities.newBlob(Utilities.base64Decode(d.b64),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", d.filename || "Pertes.xlsx");
    GmailApp.sendEmail(dest.join(","), String(d.subject || "Optima"), String(d.body || ""), { attachments: [fichier], name: "Optima" });
    if (d.id) cache.put(d.id, "1", 21600);
    return reponse({ ok: true });
  } catch (err) {
    return reponse({ ok: false, err: String(err) });
  }
}

function doGet() { return reponse({ ok: true, app: "Optima", v: VERSION }); }

/** Dépose une configuration chiffrée pendant 15 minutes sous un code court à taper sur la nouvelle tablette. */
function cfgPut(d) {
  const data = String(d.data || "");
  if (!data || data.length > 90000) return reponse({ ok: false, err: "configuration vide" });
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) code += A.charAt(Math.floor(Math.random() * A.length));
  CacheService.getScriptCache().put("cfg:" + code, data, 900);
  return reponse({ ok: true, code: code, ttl: 900 });
}

/** Rend la configuration correspondant au code, une seule fois. */
function cfgGet(d) {
  const code = String(d.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const cache = CacheService.getScriptCache(), v = cache.get("cfg:" + code);
  if (!v) return reponse({ ok: false, err: "code inconnu ou expiré" });
  cache.remove("cfg:" + code);
  return reponse({ ok: true, data: v });
}

function reponse(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** À lancer une fois depuis l'éditeur pour accorder l'autorisation d'envoyer des mails. */
function autoriser() { GmailApp.getInboxUnreadCount(); }
