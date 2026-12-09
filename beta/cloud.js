/* Optima – synchronisation Firebase (Firestore + connexion anonyme par appareil) */
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {getAuth,signInAnonymously,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,doc,collection,getDoc,getDocFromServer,setDoc,updateDoc,onSnapshot,increment,deleteField,FieldPath,arrayUnion,arrayRemove,Timestamp,query,where,orderBy,limit,runTransaction,writeBatch,getDocs} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const CONF={"apiKey":"AIzaSyCh3gQTxVYmXb6K3WR_Y7-zwkuS3T_mVTI","authDomain":"optima-83a11.firebaseapp.com","projectId":"optima-83a11","storageBucket":"optima-83a11.firebasestorage.app","messagingSenderId":"777685900460","appId":"1:777685900460:web:6784bbcf44f2bee6559309"};
const app=initializeApp(CONF);
const auth=getAuth(app);
let db;
try{db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}
catch(e){console.warn("cache local indisponible",e);db=initializeFirestore(app,{})}

let UID=null;
const authReady=new Promise(res=>{const off=onAuthStateChanged(auth,u=>{if(u){UID=u.uid;off();res(u)}})});
async function signIn(){if(auth.currentUser){UID=auth.currentUser.uid;return auth.currentUser}const c=await signInAnonymously(auth);UID=c.user.uid;return c.user}
async function ready(){
  /* hors ligne : la session anonyme déjà enregistrée sur l'appareil suffit */
  const t=new Promise(r=>setTimeout(()=>r(null),4000));
  const u=await Promise.race([authReady,t]);
  if(u)return u;
  return signIn();
}

const A32="ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const rid8=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>A32[b%A32.length]).join("");
const code6=()=>String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
const R=rid=>doc(db,"restos",rid);
const sub=(rid,...p)=>doc(db,"restos",rid,...p);
async function sha(s){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,"0")).join("")}

/* sépare liste produits (sans prix) et prix */
function splitProducts(D){
  const strip=L=>L.map(({p,...x})=>x);
  const px=L=>Object.fromEntries(L.filter(x=>x.p!=null).map(x=>[x.w,x.p]));
  return {prods:{v:strip(D.v),c:strip(D.c),t:Date.now()},prix:{v:px(D.v),c:px(D.c),t:Date.now()}};
}

const api={
  db,UID:()=>UID,FieldPath,increment,deleteField,arrayUnion,arrayRemove,Timestamp,
  ready,
  /* bureau : créer l'espace du restaurant */
  async create(resto,managers,D){
    await signIn();
    const rid=rid8();
    await setDoc(R(rid),{nom:resto.nom||"",num:resto.num||"",to:resto.to||"",managers:managers||[],members:{[UID]:"bureau"},pin:null,created:Date.now()});
    const {prods,prix}=splitProducts(D);
    const b=writeBatch(db);
    b.set(sub(rid,"data","produits"),prods);
    b.set(sub(rid,"prix","liste"),prix);
    b.set(sub(rid,"live","pertes"),{counts:{},log:[]});
    b.set(sub(rid,"live","dlc"),{lots:{},rec:{}});
    await b.commit();
    return rid;
  },
  /* bureau : code de liaison à 6 chiffres (15 minutes) */
  async pairCode(rid,role){
    const exp=Timestamp.fromMillis(Date.now()+15*60000);
    for(let i=0;i<8;i++){
      const c=code6(),L=doc(db,"liaison",c);
      const cur=await getDoc(L).catch(()=>null);
      if(cur&&cur.exists()&&cur.data().exp.toMillis()>Date.now())continue;
      await setDoc(sub(rid,"pair",c),{role,exp});
      await setDoc(L,{rid,exp});
      return c;
    }
    throw new Error("code");
  },
  /* nouvel appareil : rejoindre avec le code à 6 chiffres */
  async join(full,role){
    const c=String(full).replace(/\D/g,"");
    if(c.length!==6)throw new Error("format");
    await signIn();
    let rid=null,L=null;
    try{L=await getDocFromServer(doc(db,"liaison",c))}catch(e){throw Object.assign(new Error("lecture"),{detail:e.code||e.message})}
    if(!L.exists())throw Object.assign(new Error("code"),{detail:"inconnu"});
    if(L.data().exp.toMillis()<=Date.now())throw Object.assign(new Error("code"),{detail:"expiré"});
    rid=L.data().rid;
    /* la règle de sécurité vérifie le code, sa validité et le rôle prévu */
    try{await updateDoc(R(rid),new FieldPath("members",UID),role,"lastCode",c)}catch(e){throw Object.assign(new Error("code"),{detail:"refusé ("+(e.code||e.message)+")"})}
    const snap=await getDocFromServer(R(rid));
    return {rid,role,resto:snap.data()};
  },
  async resto(rid){const s=await getDoc(R(rid));return s.exists()?s.data():null},
  onResto(rid,cb){return onSnapshot(R(rid),s=>cb(s.exists()?s.data():null),()=>{})},
  async updResto(rid,obj){await updateDoc(R(rid),obj)},
  async setPin(rid,pin){await updateDoc(R(rid),{pin:pin?await sha(rid+"|"+pin):null})},
  async checkPin(rid,pin,hash){return !!hash&&(await sha(rid+"|"+pin))===hash},
  members(rid){return getDoc(R(rid)).then(s=>s.exists()?s.data().members||{}:{})},
  async removeMember(rid,uid){await updateDoc(R(rid),new FieldPath("members",uid),deleteField())},

  /* produits et prix */
  onProducts(rid,cb){return onSnapshot(sub(rid,"data","produits"),s=>s.exists()&&cb(s.data()),()=>{})},
  onPrices(rid,cb){return onSnapshot(sub(rid,"prix","liste"),s=>s.exists()&&cb(s.data()),()=>{})},
  async saveProducts(rid,prods){await setDoc(sub(rid,"data","produits"),{...prods,t:Date.now()})},
  async savePrices(rid,prix){await setDoc(sub(rid,"prix","liste"),{...prix,t:Date.now()})},

  /* documents « live » partagés */
  live(rid,name){
    const ref=sub(rid,"live",name);
    return {
      ref,
      listen(cb){return onSnapshot(ref,{includeMetadataChanges:false},s=>cb(s.exists()?s.data():{},s.metadata.hasPendingWrites),()=>{})},
      update(...args){return updateDoc(ref,...args).catch(e=>{if(e&&e.code==="not-found")return setDoc(ref,{},{merge:true}).then(()=>updateDoc(ref,...args));console.warn(e)})},
      set(obj,merge=true){return setDoc(ref,obj,{merge}).catch(e=>console.warn(e))},
      fp:(...p)=>new FieldPath(...p)
    };
  },
  col(rid,name){return collection(db,"restos",rid,name)},
  cdoc(rid,name,id){return doc(db,"restos",rid,name,id)},
  setDoc,updateDoc,getDoc,getDocs,onSnapshot,query,where,orderBy,limit,runTransaction,
  sha
};
window.__cloudRes&&window.__cloudRes(api);
window.CLOUD=api;
