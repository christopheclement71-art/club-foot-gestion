const URL_DB='https://evtmvmevlsatzmxtvail.supabase.co';
const KEY='sb_publishable_Ylg6xjGKjCsgXRhYsrBdqg_9wW6vK7r';
module.exports=async function(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST')return res.status(405).json({error:'Méthode interdite'});
const auth=req.headers.authorization;
if(!auth||!/^Bearer [^ ]+$/.test(auth))return res.status(401).json({error:'Connexion requise'});
const headers={apikey:KEY,Authorization:auth};
async function get(table,params){const r=await fetch(URL_DB+'/rest/v1/'+table+'?'+new URLSearchParams(params),{headers});if(!r.ok)throw Error('Accès aux données refusé');return r.json()}
try{
const u=await fetch(URL_DB+'/auth/v1/user',{headers});
if(!u.ok)return res.status(401).json({error:'Session invalide'});
const user=await u.json();
const profiles=await get('utilisateurs',{id:'eq.'+user.id,select:'role'});
if(!['administrateur','educateur'].includes(profiles[0]?.role))return res.status(403).json({error:'Accès réservé aux éducateurs et administrateurs'});
const id=req.body?.convocation_id;
if(typeof id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return res.status(400).json({error:'Convocation invalide'});
const [c]=await get('convocations',{id:'eq.'+id,select:'id,joueur_id,evenement_id'});
if(!c)return res.status(404).json({error:'Convocation inaccessible'});
const [j]=await get('joueurs',{id:'eq.'+c.joueur_id,select:'telephone,equipe_id,actif'});
const [e]=await get('evenements',{id:'eq.'+c.evenement_id,select:'titre,date_evenement,heure,lieu,equipe_id'});
if(!j||!e||!j.actif||j.equipe_id!==e.equipe_id)return res.status(403).json({error:'Joueur ou événement non autorisé'});
let to=(j.telephone||'').replace(/[\s().-]/g,'').replace(/^0033/,'+33').replace(/^\+330/,'+33').replace(/^0([67])/,'+33$1');
if(!/^\+33[67]\d{8}$/.test(to))return res.status(400).json({error:'Renseignez un numéro mobile français valide dans Effectifs.'});
const {TWILIO_ACCOUNT_SID:sid,TWILIO_AUTH_TOKEN:token,TWILIO_FROM_NUMBER:from}=process.env;
if(!sid||!token||!from)return res.status(503).json({error:'Variables Twilio absentes sur Vercel.'});
const date=e.date_evenement.split('-').reverse().join('/');
const body='US Charolles - '+(req.body.reminder===true?'Rappel : ':'Convocation : ')+e.titre.slice(0,70)+' le '+date+' a '+e.heure.slice(0,5)+(e.lieu?' - '+e.lieu.slice(0,60):'')+'. Reponse : https://club-foot-gestion.vercel.app';
const r=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+encodeURIComponent(sid)+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:to,From:from,Body:body})});
const data=await r.json();if(!r.ok)return res.status(502).json({error:'Twilio a refusé le SMS'+(data.code?' (code '+Number(data.code)+')':'')+'. Vérifiez les restrictions du compte et de l’expéditeur.'});
return res.status(200).json({ok:true,status:data.status});
}catch(e){return res.status(500).json({error:'Erreur serveur ou accès aux données impossible.'})}
};